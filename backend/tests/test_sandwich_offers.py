from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.db.session import get_db
from app.modules.products.router import router
from app.modules.products.service import list_products


def variant(diameter=115, price="1500.25", **overrides):
    values = {
        "id": uuid4(), "article": str(uuid4()), "is_active": True,
        "diameter_mm": diameter, "outer_diameter_mm": diameter + 100,
        "length_mm": 1000, "material": "нержавеющая сталь", "steel_grade": "AISI 430",
        "wall_thickness_mm": Decimal("0.50"), "contour": "двухконтурный",
        "insulation_mm": 50, "angle_deg": None, "stock_status": "unknown",
        "price_rub": Decimal(price) if price is not None else None,
        "attributes": {"outer_material": "оцинкованная сталь"},
    }
    return SimpleNamespace(**(values | overrides))


def family(skus):
    return SimpleNamespace(
        id=uuid4(), name="Сэндвич-труба", slug="sandwich-test", is_active=True,
        category=SimpleNamespace(id=uuid4(), name="Сэндвич-трубы", slug="sendvich-truby"),
        product_kind="труба", material=None, steel_grade=None, wall_thickness_mm=None,
        diameter_mm=None, contour=None, insulation_mm=None, short_description=None,
        description=None, extra_attributes={}, skus=skus,
    )


@pytest.fixture
def offers_client(monkeypatch):
    families = [family([
        variant(115, "1800.50"), variant(115), variant(150, "2400.10"),
        variant(115, "1", is_active=False), variant(150, "2", length_mm=500),
        variant(120, None),
    ])]
    calls, cache = [], {}

    async def session():
        yield object()

    async def products(session, **filters):
        calls.append(filters)
        return families, len(families)

    async def get_cache(key):
        return cache.get(key)

    async def set_cache(key, value):
        cache[key] = value

    monkeypatch.setattr("app.modules.products.router.list_products", products)
    monkeypatch.setattr("app.modules.products.router.get_catalog_cache", get_cache)
    monkeypatch.setattr("app.modules.products.router.set_catalog_cache", set_cache)
    app = FastAPI()
    app.include_router(router, prefix="/products")
    app.dependency_overrides[get_db] = session
    with TestClient(app) as client:
        yield client, families, calls, cache


def test_batch_loads_once_and_matches_individual_variant_selection(offers_client):
    client, families, calls, _ = offers_client
    diameters = ["115:215", "150:250", "120:220"]
    response = client.get("/products/sandwich-offers", params={
        "diameter": diameters, "length_mm": 1000,
    })
    assert response.status_code == 200
    assert len(calls) == 1
    assert calls[0]["category_slug"] == "sendvich-truby"
    assert calls[0]["limit"] is None
    items = response.json()["items"]
    assert [item["price_rub"] for item in items] == ["1500.25", "2400.10", None]
    assert items[0]["selected_sku_id"] == str(families[0].skus[1].id)
    for diameter, item in zip(diameters, items, strict=True):
        single = client.get("/products", params={
            "category": "sendvich-truby", "diameter": diameter, "length_mm": 1000, "limit": 1,
        })
        assert single.status_code == 200
        assert single.json()["items"][0] == item


def test_missing_diameters_are_skipped_duplicates_deduplicated_in_order(offers_client):
    client, _, calls, _ = offers_client
    response = client.get("/products/sandwich-offers", params={
        "diameter": ["150:250", "115:215", "150:250", "999:1099"], "length_mm": 1000,
    })
    assert response.status_code == 200
    assert [item["diameter_mm"] for item in response.json()["items"]] == [150, 115]
    assert response.json()["total"] == 2
    assert len(calls) == 1


@pytest.mark.parametrize("params", [
    {}, {"diameter": "garbage"}, {"diameter": "115:"},
    {"diameter": ["115:215"] * 7}, {"diameter": "115:215", "length_mm": -1},
    {"diameter": "115:215", "outer_wall_thickness_mm": "-0.5"},
    {"diameter": "115:215", "outer_wall_thickness_mm": "101"},
    {"diameter": "115:215", "outer_wall_thickness_mm": "invalid"},
])
def test_invalid_requests_never_load_catalog(offers_client, params):
    client, _, calls, _ = offers_client
    assert client.get("/products/sandwich-offers", params=params).status_code == 422
    assert not calls


def test_batch_cache_keeps_selection_and_refreshes_prices_after_invalidation(offers_client):
    client, families, calls, cache = offers_client
    params = {"diameter": ["115:215", "150:250"], "length_mm": 1000}
    first = client.get("/products/sandwich-offers", params=params)
    second = client.get("/products/sandwich-offers", params=params)
    assert first.headers["X-Catalog-Cache"] == "MISS"
    assert second.headers["X-Catalog-Cache"] == "HIT"
    assert second.json() == first.json()
    assert len(calls) == 1
    families[0].skus[1].price_rub = Decimal("1600.75")
    cache.clear()
    updated = client.get("/products/sandwich-offers", params=params)
    assert updated.json()["items"][0]["price_rub"] == "1600.75"
    reversed_order = client.get("/products/sandwich-offers", params={
        **params, "diameter": ["150:250", "115:215"],
    })
    assert reversed_order.headers["X-Catalog-Cache"] == "MISS"
    assert reversed_order.json()["items"][0]["diameter_mm"] == 150
    for selection in (
        {"length_mm": 500}, {"material": "galvanized"}, {"steel_grade": "AISI 304"},
        {"outer_material": "stainless"}, {"outer_steel_grade": "AISI 304"},
    ):
        response = client.get("/products/sandwich-offers", params=params | selection)
        assert response.headers["X-Catalog-Cache"] == "MISS"
    assert len(calls) == 8


async def test_internal_unpaginated_load_keeps_all_published_families():
    families = [family([variant()]) for _ in range(100)]
    hidden = family([variant()])
    hidden.is_active = False

    class Session:
        async def execute(self, statement):
            return SimpleNamespace(scalars=lambda: [*families, hidden])

    products, total = await list_products(Session(), limit=None, category_slug="sendvich-truby")
    assert products == families
    assert total == 100
    page, total = await list_products(Session(), limit=2, offset=3)
    assert page == families[3:5]
    assert total == 100


def test_standard_outer_contour_does_not_restrict_inner_thickness_or_relabel_other_skus(
    offers_client,
):
    client, families, calls, cache = offers_client
    outer = {
        "outer_material": "нержавеющая сталь",
        "outer_steel_grade": "AISI 430",
        "outer_wall_thickness_mm": "0.5",
    }
    thin = variant(steel_grade="AISI 304", attributes=outer)
    thick = variant(
        price="2000.80", steel_grade="AISI 304", wall_thickness_mm=Decimal("0.80"),
        attributes=outer,
    )
    wrong_steel = variant(
        price="1", steel_grade="AISI 304",
        attributes=outer | {"outer_steel_grade": "AISI 304"},
    )
    wrong_thickness = variant(
        price="2", steel_grade="AISI 304",
        attributes=outer | {"outer_wall_thickness_mm": "0.8"},
    )
    families[0].skus = [wrong_steel, wrong_thickness, thin, thick]
    params = {
        "diameter": "115:215", "steel_grade": "AISI 304", "material": "stainless",
        "outer_steel_grade": "AISI 430", "outer_material": "stainless",
        "outer_wall_thickness_mm": "0.50", "length_mm": 1000,
    }
    response = client.get("/products/sandwich-offers", params=params)
    assert response.status_code == 200
    item = response.json()["items"][0]
    assert item["selected_sku_id"] == str(thin.id)
    assert item["price_rub"] == "1500.25"
    assert item["wall_thickness_mm"] == "0.50"
    assert format(calls[0]["outer_wall_thickness_mm"], "f") == "0.5"
    assert "wall_thickness_mm" not in calls[0]
    same = client.get("/products/sandwich-offers", params=params | {
        "outer_wall_thickness_mm": "0.5",
    })
    assert same.headers["X-Catalog-Cache"] == "HIT"
    assert same.json() == response.json()

    thin.is_active = False
    cache.clear()
    item = client.get("/products/sandwich-offers", params=params).json()["items"][0]
    assert item["selected_sku_id"] == str(thick.id)
    assert item["wall_thickness_mm"] == "0.80"
    assert item["price_rub"] == "2000.80"
    assert item["attributes"]["outer_steel_grade"] == "AISI 430"
    assert item["attributes"]["outer_wall_thickness_mm"] == "0.5"

    alternative = client.get("/products/sandwich-offers", params=params | {
        "outer_wall_thickness_mm": "0.8",
    })
    assert alternative.headers["X-Catalog-Cache"] == "MISS"
    assert alternative.json()["items"][0]["selected_sku_id"] == str(wrong_thickness.id)
    thick.is_active = False
    cache.clear()
    assert client.get("/products/sandwich-offers", params=params).json()["items"] == []
