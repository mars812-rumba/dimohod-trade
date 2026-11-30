import json
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.db.session import get_db
from app.modules.leads import quick_price_offers as offers
from app.modules.leads.customers import list_customers
from app.modules.leads.router import router as lead_router

SKU_ID = "12121212-1212-4212-8212-121212121212"
OFFER_ID = "ab" * 16


@pytest.fixture
def offer_client(tmp_path, monkeypatch):
    now = [datetime(2026, 11, 30, 10, 0, tzinfo=UTC)]
    monkeypatch.setattr(offers, "utcnow", lambda: now[0])
    monkeypatch.setattr(offers.settings, "media_storage_dir", str(tmp_path))
    monkeypatch.setattr(offers.settings, "bom_admin_token", "admin-test")
    sku = SimpleNamespace(
        id=UUID(SKU_ID), price_rub=Decimal(25000), article="PIPE-TEST", name="Труба"
    )
    lookups = []

    async def catalog(session, ids):
        lookups.append(ids)
        return {SKU_ID: sku} if sku is not None else {}

    monkeypatch.setattr(offers, "offer_catalog_skus", catalog)
    delivered = []
    monkeypatch.setattr(offers, "send_lead_email", lambda *args: delivered.append(args) or False)
    app = FastAPI()
    app.include_router(offers.router, prefix="/api/v1/quick-estimate-offers")
    app.include_router(lead_router, prefix="/api/v1/leads")

    async def db():
        yield None

    app.dependency_overrides[get_db] = db
    return TestClient(app), tmp_path, now, sku, delivered, lookups


def request():
    return {
        "offerId": OFFER_ID,
        "estimate": {
            "schemaVersion": 1,
            "profileName": "Быстрый расчёт",
            "generatedAt": "2026-11-30T10:00:00Z",
            "sourceUrl": "https://dimohod-trade.pro/bystryy-raschet",
            "measurements": [{"label": "Маршрут", "value": "Через стену"}],
            "lines": [
                {
                    "key": "pipe",
                    "skuId": SKU_ID,
                    "label": "Труба",
                    "quantity": 2,
                    "unitPriceRub": 1,
                    "lineTotalRub": 2,
                    "matchStatus": "exact",
                }
            ],
            "knownSubtotalRub": 2,
            "pricedLineCount": 1,
            "unpricedLineCount": 0,
            "totalUnits": 2,
        },
    }


def contact(**changes):
    return {
        "contact": "+7 999 123-45-67",
        "contact_method": "phone",
        "personal_data_consent": "true",
        "consent_version": "2026-08-11",
        **changes,
    }


def prepare(client, payload=None):
    return client.post("/api/v1/quick-estimate-offers", json=payload or request())


def reserve(client, **changes):
    return client.post(f"/api/v1/quick-estimate-offers/{OFFER_ID}/reserve", data=contact(**changes))


def test_anonymous_result_uses_catalog_prices_and_has_no_lead_or_email(offer_client):
    client, root, now, _sku, delivered, _ = offer_client
    response = prepare(client)
    assert response.status_code == 200
    value = response.json()
    assert response.headers["cache-control"] == "no-store"
    assert value["subtotal_rub"] == 50000 and value["discount_rub"] == 1500
    assert value["total_rub"] == 48500
    assert value["estimate"]["lines"][0]["unit_price_rub"] == 25000
    assert value["expires_at"] == (now[0] + timedelta(minutes=10)).isoformat()
    assert not list((root / "leads").glob("*/lead.json")) and not delivered
    assert not (root / "customers").exists()


def test_reload_and_changed_catalog_prices_do_not_restart_offer(offer_client):
    client, _, now, sku, _, lookups = offer_client
    original = prepare(client).json()
    now[0] += timedelta(minutes=5)
    sku.price_rub = Decimal(99999)
    reloaded = prepare(client).json()
    assert reloaded["expires_at"] == original["expires_at"]
    assert reloaded["total_rub"] == original["total_rub"]
    assert len(lookups) == 1
    changed = request()
    changed["estimate"]["lines"][0]["quantity"] = 3
    assert prepare(client, changed).status_code == 409


@pytest.mark.parametrize("seconds", [600, 601, 86400])
def test_expired_offer_cannot_reserve_or_be_restarted(offer_client, seconds):
    client, root, now, _, delivered, _ = offer_client
    original = prepare(client).json()
    now[0] += timedelta(seconds=seconds)
    assert reserve(client).status_code == 410
    again = prepare(client).json()
    assert again["state"] == "expired" and again["expires_at"] == original["expires_at"]
    assert not list((root / "leads").glob("*/lead.json")) and not delivered


@pytest.mark.parametrize("method", ["phone", "max", "whatsapp"])
def test_reservation_persists_discount_original_composition_24h_and_crm(offer_client, method):
    client, root, now, _, delivered, _ = offer_client
    prepare(client)
    now[0] += timedelta(minutes=9, seconds=59)
    result = reserve(client, contact_method=method)
    assert result.status_code == 201
    receipt = result.json()
    lock = receipt["price_lock"]
    assert lock["valid_until"] == (now[0] + timedelta(hours=24)).isoformat()
    lead_dir = root / "leads" / receipt["id"]
    record = json.loads((lead_dir / "lead.json").read_text())
    envelope = json.loads((lead_dir / "estimate.json").read_text())
    assert record["intent"] == "quick_price_lock" and record["callback_requested_at"]
    assert record["contact_method"] == method and record["personal_data_consent"]
    assert envelope["price_lock"] == record["price_lock"] == lock
    assert envelope["estimate"]["discount_enabled"] is True
    assert envelope["estimate"]["discount_percent"] == 3
    assert envelope["estimate"]["discount_amount_rub"] == 1500
    assert envelope["estimate"]["total_after_discount_rub"] == 48500
    assert envelope["estimate"]["known_subtotal_rub"] == 50000
    customer = list_customers(root)[0]
    assert customer["estimates"][0]["known_total_rub"] == 48500
    assert customer["estimates"][0]["status"] == "callback_requested"
    assert len(delivered) == 1 and delivered[0][0]["_estimate"]["total_after_discount_rub"] == 48500
    assert delivered[0][0]["price_lock"] == lock
    assert (
        client.get(
            f"/api/v1/leads/{receipt['id']}/manager",
            headers={
                "X-Lead-Callback-Token": receipt["callback_token"],
            },
        ).status_code
        == 404
    )
    manager = client.get(
        f"/api/v1/leads/{receipt['id']}/manager", headers={"X-BOM-Admin-Token": "admin-test"}
    )
    assert manager.status_code == 200 and manager.json()["price_lock"] == lock
    # Reloading returns the held snapshot, even after the acquisition window.
    now[0] += timedelta(hours=1)
    assert prepare(client).json()["state"] == "locked"
    now[0] += timedelta(hours=24)
    assert prepare(client).json()["state"] == "hold_expired"


def test_parallel_clicks_and_smtp_failure_preserve_one_reservation(offer_client, monkeypatch):
    client, root, _, _, delivered, _ = offer_client
    prepare(client)

    def fail(*args):
        delivered.append(args)
        raise RuntimeError("SMTP down")

    monkeypatch.setattr(offers, "send_lead_email", fail)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: reserve(client), range(2)))
    assert all(r.status_code == 201 for r in responses)
    assert responses[0].json()["id"] == responses[1].json()["id"]
    assert len(list((root / "leads").glob("*/lead.json"))) == 1
    assert len(list_customers(root)[0]["estimates"]) == 1
    assert len(delivered) == 1
    assert reserve(client).json()["id"] == responses[0].json()["id"]
    lead = json.loads(next((root / "leads").glob("*/lead.json")).read_text())
    assert lead["email_status"] == "failed"


@pytest.mark.parametrize(
    "changes",
    [
        {"contact": "@username"},
        {"contact_method": "telegram"},
        {"personal_data_consent": "false"},
        {"consent_version": "old"},
    ],
)
def test_invalid_contact_or_consent_cannot_reserve(offer_client, changes):
    client, root, *_ = offer_client
    prepare(client)
    assert reserve(client, **changes).status_code == 422
    assert not list((root / "leads").glob("*/lead.json"))


def test_missing_price_sku_errors_and_forged_discount_rejected(offer_client):
    client, _, _, sku, *_ = offer_client
    for field, value in [("skuId", None), ("unitPriceRub", None), ("matchStatus", "missing")]:
        payload = request()
        payload["estimate"]["lines"][0][field] = value
        assert prepare(client, payload).status_code == 422
    for value in [None, Decimal(0), Decimal(-1)]:
        sku.price_rub = value
        assert prepare(client).status_code == 422
    payload = request()
    payload["estimate"]["calculationErrors"] = ["Нет размеров"]
    assert prepare(client, payload).status_code == 422
    payload = request()
    payload["discountPercent"] = 99
    assert prepare(client, payload).status_code == 422


def test_kopeck_rounding_uses_decimal_and_not_client_totals(offer_client):
    client, _, _, sku, *_ = offer_client
    sku.price_rub = Decimal("1234.56")
    result = prepare(client).json()
    assert result["subtotal_rub"] == 2469.12
    assert result["discount_rub"] == 74.07
    assert result["total_rub"] == 2395.05


def test_a_reserved_offer_does_not_create_or_overwrite_a_different_customer(offer_client):
    client, root, *_ = offer_client
    prepare(client)
    original = reserve(client).json()
    assert reserve(client, contact="+79990000001").status_code == 409
    assert len(list_customers(root)) == 1
    assert reserve(client).json()["id"] == original["id"]


def test_discount_email_keeps_kopecks_and_both_totals():
    from app.modules.leads.email import estimate_html, estimate_text

    estimate = {
        "lines": [],
        "known_subtotal_rub": 2469.12,
        "total_units": 2,
        "discount_enabled": True,
        "discount_percent": 3,
        "discount_amount_rub": 74.07,
        "total_after_discount_rub": 2395.05,
    }
    for body in [estimate_text(estimate), estimate_html(estimate)]:
        assert "2\u00a0469,12 ₽" in body
        assert "74,07 ₽" in body
        assert "2\u00a0395,05 ₽" in body


@pytest.mark.asyncio
async def test_catalog_lookup_excludes_inactive_skus_and_inactive_families():
    from sqlalchemy import create_engine

    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        # Only the queried columns are needed: this verifies the actual SQL
        # without creating a production database or loading unrelated variants.
        connection.exec_driver_sql(
            "CREATE TABLE products (id CHAR(32) PRIMARY KEY, is_active BOOLEAN)"
        )
        connection.exec_driver_sql(
            "CREATE TABLE skus (id CHAR(32) PRIMARY KEY, product_id CHAR(32), article TEXT, name TEXT, price_rub NUMERIC, is_active BOOLEAN)"
        )
        active, inactive = "a" * 32, "b" * 32
        connection.exec_driver_sql(
            "INSERT INTO products VALUES (?, ?), (?, ?)", (active, True, inactive, False)
        )
        ids = [UUID(int=i) for i in range(1, 4)]
        for sku_id, family, enabled in zip(
            ids, [active, active, inactive], [True, False, True], strict=True
        ):
            connection.exec_driver_sql(
                "INSERT INTO skus VALUES (?, ?, ?, ?, ?, ?)",
                (sku_id.hex, family, str(sku_id), "Труба", 25000, enabled),
            )

        async def execute(statement):
            return connection.execute(statement)

        result = await offers.offer_catalog_skus(SimpleNamespace(execute=execute), ids)
        assert list(result) == [str(ids[0])]
        assert result[str(ids[0])].price_rub == Decimal(25000)
    engine.dispose()
