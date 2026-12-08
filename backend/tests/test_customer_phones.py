import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.modules.leads.customer_router import router
from app.modules.leads.customers import (
    CustomerPhoneConflictError,
    index_customer_inquiry,
    list_customers,
    sync_customer_estimate,
    update_customer_name,
    update_customer_phone,
    upsert_customer,
)

HEADERS = {"X-BOM-Admin-Token": "phone-test-admin"}
ORIGINAL_PHONE = "8 (999) 123-45-67"
ENVELOPE = {"revision": 4, "status": "submitted", "estimate": {
    "profile_name": "Дом", "known_subtotal_rub": 12345,
    "lines": [{"id": "pipe", "quantity": 3, "line_total_rub": 12345}],
}}


def add_customer(root, lead_id="a" * 32, contact=ORIGINAL_PHONE, method="phone"):
    return upsert_customer(
        root, lead_id=lead_id, name="Клиент", contact_method=method, contact=contact,
        created_at="2026-12-08T00:00:00Z", envelope=ENVELOPE,
    )


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr("app.modules.leads.customer_router.settings.media_storage_dir", str(tmp_path))
    monkeypatch.setattr("app.modules.boms.dependencies.settings.bom_admin_token", "phone-test-admin")
    app = FastAPI()
    app.include_router(router, prefix="/api/v1/admin/customers")
    with TestClient(app) as test_client:
        yield test_client


def test_phone_edit_replaces_aliases_and_preserves_customer_and_estimate_files(tmp_path, client):
    customer_id = add_customer(tmp_path)
    assert add_customer(tmp_path, "b" * 32, "+79991234567") == customer_id
    assert add_customer(tmp_path, "c" * 32, "+79991234567", "whatsapp") == customer_id
    path = tmp_path / "customers" / f"{customer_id}.json"
    before = json.loads(path.read_text())
    directory = tmp_path / "leads" / ("a" * 32)
    directory.mkdir(parents=True)
    files = {"lead.json": b'{"name":"original"}', "estimate.json": json.dumps(ENVELOPE).encode(),
             "quotation.pdf": b"historical-pdf", "notes.txt": b"private notes"}
    for name, content in files.items():
        (directory / name).write_bytes(content)
    response = client.patch(f"/api/v1/admin/customers/{customer_id}/phone", headers=HEADERS,
                            json={"phone": "8 (921) 222-33-44", "expected_phone": ORIGINAL_PHONE})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["contacts"] == [{"method": "phone", "value": "+79212223344"},
                                            {"method": "whatsapp", "value": "+79991234567"}]
    after = json.loads(path.read_text())
    for key in ("id", "name", "estimates", "created_at"):
        assert after[key] == before[key]
    assert client.get("/api/v1/admin/customers?q=79212223344", headers=HEADERS).json()["total"] == 1
    for name, content in files.items():
        assert (directory / name).read_bytes() == content


def test_clear_and_add_phone_do_not_remove_other_contacts(tmp_path, client):
    customer_id = add_customer(tmp_path)
    add_customer(tmp_path, "b" * 32, "+79991234567", "max")
    url = f"/api/v1/admin/customers/{customer_id}/phone"
    cleared = client.patch(url, headers=HEADERS, json={"phone": "  ", "expected_phone": ORIGINAL_PHONE})
    assert cleared.status_code == 200
    assert cleared.json()["contacts"] == [{"method": "max", "value": "+79991234567"}]
    added = client.patch(url, headers=HEADERS, json={"phone": "9212223344", "expected_phone": ""})
    assert added.status_code == 200
    assert added.json()["contacts"][-1] == {"method": "phone", "value": "+79212223344"}


def test_edit_is_admin_only_and_rejects_stale_value(tmp_path, client):
    customer_id = add_customer(tmp_path)
    url = f"/api/v1/admin/customers/{customer_id}/phone"
    payload = {"phone": "+79212223344", "expected_phone": ORIGINAL_PHONE}
    assert client.patch(url, json=payload).status_code == 401
    assert client.patch(url, headers={"X-BOM-Admin-Token": "wrong"}, json=payload).status_code == 401
    assert client.patch(url, headers=HEADERS, json=payload).status_code == 200
    assert client.patch(url, headers=HEADERS, json=payload).status_code == 409
    assert client.patch(url, headers=HEADERS, json={"phone": "", "expected_phone": ""}).status_code == 409


@pytest.mark.parametrize("phone", ["123", "@someone", "<script>alert(1)</script>", "+7 999 ext 123", "0" * 11, "1" * 41, None])
def test_invalid_phone_does_not_change_storage(tmp_path, client, phone):
    customer_id = add_customer(tmp_path)
    path = tmp_path / "customers" / f"{customer_id}.json"
    before = path.read_bytes()
    response = client.patch(f"/api/v1/admin/customers/{customer_id}/phone", headers=HEADERS,
                            json={"phone": phone, "expected_phone": ORIGINAL_PHONE})
    assert response.status_code == 422
    assert path.read_bytes() == before


@pytest.mark.parametrize("payload", [
    {"phone": "+79212223344"}, {"phone": "", "expected_phone": ORIGINAL_PHONE, "name": "changed"},
    {"phone": "", "expected_phone": ORIGINAL_PHONE, "contacts": []},
])
def test_phone_endpoint_does_not_allow_other_fields(tmp_path, client, payload):
    customer_id = add_customer(tmp_path)
    assert client.patch(f"/api/v1/admin/customers/{customer_id}/phone", headers=HEADERS, json=payload).status_code == 422
    assert list_customers(tmp_path)[0]["contacts"] == [{"method": "phone", "value": ORIGINAL_PHONE}]


@pytest.mark.parametrize("customer_id", ["invalid", "b" * 32, "a" * 33])
def test_missing_phone_customer_returns_404(client, customer_id):
    assert client.patch(f"/api/v1/admin/customers/{customer_id}/phone", headers=HEADERS,
                        json={"phone": "", "expected_phone": ""}).status_code == 404


@pytest.mark.parametrize("replacement", ["+79212223344", ""])
def test_corrected_phone_survives_new_leads_name_edit_and_estimate_sync(tmp_path, replacement):
    customer_id = add_customer(tmp_path)
    update_customer_phone(tmp_path, customer_id, "+79211112233", ORIGINAL_PHONE)
    update_customer_phone(tmp_path, customer_id, replacement, "+79211112233")
    assert add_customer(tmp_path, "b" * 32) == customer_id
    assert add_customer(tmp_path, "c" * 32, "+79991234567") == customer_id
    update_customer_name(tmp_path, customer_id, "Новое имя", "Клиент")
    sync_customer_estimate(tmp_path, {"id": "a" * 32, "customer_id": customer_id,
                                    "created_at": "2026-12-08T00:00:00Z"}, ENVELOPE)
    customer = list_customers(tmp_path)[0]
    assert customer["name"] == "Новое имя"
    assert len(customer["estimates"]) == 3
    assert customer["contacts"] == ([{"method": "phone", "value": replacement}] if replacement else [])


def test_plain_lead_reindex_does_not_restore_old_phone(tmp_path):
    lead_id = "d" * 32
    directory = tmp_path / "leads" / lead_id
    directory.mkdir(parents=True)
    (directory / "lead.json").write_text(json.dumps({
        "id": lead_id, "contact_method": "phone", "contact": ORIGINAL_PHONE,
        "created_at": "2026-12-08T00:00:00Z", "name": "Заявка",
    }))
    customer_id = index_customer_inquiry(tmp_path, lead_id)
    update_customer_phone(tmp_path, customer_id, "+79212223344", ORIGINAL_PHONE)
    assert list_customers(tmp_path)[0]["contacts"] == [{"method": "phone", "value": "+79212223344"}]
    assert list_customers(tmp_path)[0]["contacts"] == [{"method": "phone", "value": "+79212223344"}]


def test_concurrent_phone_edits_have_one_winner(tmp_path):
    customer_id = add_customer(tmp_path)

    def save(phone):
        try:
            update_customer_phone(tmp_path, customer_id, phone, ORIGINAL_PHONE)
            return "saved"
        except CustomerPhoneConflictError:
            return "conflict"

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(save, ["+79211112233", "+79212223344"])) == ["conflict", "saved"]
