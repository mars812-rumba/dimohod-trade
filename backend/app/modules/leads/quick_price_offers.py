"""Catalog-backed, private snapshots for the quick calculator's 3% offer."""

import fcntl
import json
import logging
import secrets
import uuid
from asyncio import to_thread
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from hashlib import sha256
from pathlib import Path
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Form, HTTPException, Response
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db
from app.modules.leads.customers import canonical_contact, upsert_customer
from app.modules.leads.email import send_lead_email
from app.modules.leads.router import CURRENT_CONSENT_VERSION, validate_contact
from app.modules.leads.schemas import LeadEstimate, LeadEstimateModel
from app.modules.products.models import SKU, Product

router = APIRouter()
logger = logging.getLogger(__name__)
OFFER_MINUTES = 10
HOLD_HOURS = 24
DISCOUNT_PERCENT = 3
OfferId = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]


class OfferRequest(LeadEstimateModel):
    offer_id: OfferId
    estimate: LeadEstimate


def utcnow() -> datetime:
    return datetime.now(UTC)


def money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def request_fingerprint(estimate: LeadEstimate) -> str:
    # Catalog prices and browser timestamps may change on reload; the composition
    # and answers identify the same calculation and retain its original deadline.
    identity = {
        "profile": estimate.profile_name,
        "measurements": [m.model_dump() for m in estimate.measurements],
        "lines": [(line.key, str(line.sku_id), line.quantity) for line in estimate.lines],
    }
    return sha256(json.dumps(identity, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


@contextmanager
def offer_lock(offer_id: str):
    directory = Path(settings.media_storage_dir) / "leads" / ".quick-price-offers"
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (directory / f"{offer_id}.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        yield directory / f"{offer_id}.json"


def write_json(path: Path, value: dict) -> None:
    temporary = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2))
        temporary.chmod(0o600)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def public_offer(record: dict) -> dict:
    now = utcnow()
    locked = record.get("price_lock")
    state = (
        ("locked" if now < datetime.fromisoformat(locked["valid_until"]) else "hold_expired")
        if locked
        else ("active" if now < datetime.fromisoformat(record["expires_at"]) else "expired")
    )
    return {
        "id": record["id"],
        "state": state,
        "server_now": now.isoformat(),
        "expires_at": record["expires_at"],
        "discount_percent": DISCOUNT_PERCENT,
        "subtotal_rub": record["subtotal_rub"],
        "discount_rub": record["discount_rub"],
        "total_rub": record["total_rub"],
        "estimate": record["estimate"],
        "price_lock": locked,
    }


async def offer_catalog_skus(session: AsyncSession, sku_ids: list[uuid.UUID]) -> dict:
    # A quote needs only prices and identity: avoid loading every variant of
    # every family through the manager editor's relationship-heavy lookup.
    result = await session.execute(
        select(SKU.id, SKU.article, SKU.name, SKU.price_rub)
        .join(SKU.product)
        .where(SKU.id.in_(sku_ids), SKU.is_active.is_(True), Product.is_active.is_(True))
    )
    return {str(row.id): row for row in result.all()}


@router.post("")
async def prepare_offer(
    payload: OfferRequest,
    response: Response,
    session: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    response.headers["Cache-Control"] = "no-store"
    fingerprint = request_fingerprint(payload.estimate)
    with offer_lock(payload.offer_id) as path:
        if path.exists():
            record = json.loads(path.read_text())
            if record["fingerprint"] != fingerprint:
                raise HTTPException(409, "Состав расчёта изменился. Выполните новый расчёт.")
            return public_offer(record)
    estimate = payload.estimate
    if estimate.calculation_errors or any(
        not line.sku_id or line.unit_price_rub is None or line.match_status == "missing"
        for line in estimate.lines
    ):
        raise HTTPException(422, "Для закрепления нужны цены всех позиций комплекта.")
    skus = await offer_catalog_skus(session, [line.sku_id for line in estimate.lines])
    total = Decimal(0)
    canonical = estimate.model_dump(mode="json")
    for line, saved in zip(estimate.lines, canonical["lines"], strict=True):
        sku = skus.get(str(line.sku_id))
        if sku is None or sku.price_rub is None or sku.price_rub <= 0:
            raise HTTPException(422, "Цена одной из позиций уточняется. Обратитесь к менеджеру.")
        unit_price = money(Decimal(str(sku.price_rub)))
        line_total = money(unit_price * line.quantity)
        saved.update(
            unit_price_rub=float(unit_price),
            line_total_rub=float(line_total),
            article=sku.article,
            sku_name=sku.name,
        )
        total += line_total
    total = money(total)
    discount = money(total * Decimal(DISCOUNT_PERCENT) / 100)
    canonical.update(
        known_subtotal_rub=float(total),
        priced_line_count=len(estimate.lines),
        unpriced_line_count=0,
        total_units=sum(line.quantity for line in estimate.lines),
    )
    now = utcnow()
    record = {
        "id": payload.offer_id,
        "fingerprint": fingerprint,
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(minutes=OFFER_MINUTES)).isoformat(),
        "subtotal_rub": float(total),
        "discount_rub": float(discount),
        "total_rub": float(total - discount),
        "estimate": canonical,
    }
    with offer_lock(payload.offer_id) as path:
        # A retry or another tab can finish the same catalog lookup first.
        if path.exists():
            existing = json.loads(path.read_text())
            if existing["fingerprint"] != fingerprint:
                raise HTTPException(409, "Состав расчёта изменился. Выполните новый расчёт.")
            return public_offer(existing)
        write_json(path, record)
    return public_offer(record)


def persist_reservation(
    offer: dict, contact_method: str, contact: str, source: str
) -> tuple[dict, str]:
    lead_id = uuid.uuid4().hex
    manager_token = secrets.token_urlsafe(32)
    callback_token = secrets.token_urlsafe(32)
    now = utcnow()
    price_lock = {
        "offer_id": offer["id"],
        "reserved_at": now.isoformat(),
        "valid_until": (now + timedelta(hours=HOLD_HOURS)).isoformat(),
        "discount_percent": DISCOUNT_PERCENT,
        "subtotal_rub": offer["subtotal_rub"],
        "discount_rub": offer["discount_rub"],
        "total_rub": offer["total_rub"],
    }
    estimate = {
        **offer["estimate"],
        "discount_enabled": True,
        "discount_percent": DISCOUNT_PERCENT,
        "discount_amount_rub": offer["discount_rub"],
        "total_after_discount_rub": offer["total_rub"],
    }
    # The immutable agreed snapshot lives in the offer as well as the CRM record.
    # A later manager edit cannot silently change the reserved composition.
    record = {
        "id": lead_id,
        "created_at": now.isoformat(),
        "name": "",
        "phone": contact,
        "contact_method": contact_method,
        "contact": contact,
        "comment": "",
        "source": source,
        "intent": "quick_price_lock",
        "configuration": "",
        "estimate": "estimate.json",
        "attachment": None,
        "personal_data_consent": True,
        "consent_version": CURRENT_CONSENT_VERSION,
        "consented_at": now.isoformat(),
        "callback_requested_at": now.isoformat(),
        "callback_access": {"token_sha256": sha256(callback_token.encode()).hexdigest()},
        "manager_access": {
            "token_sha256": sha256(manager_token.encode()).hexdigest(),
            "created_at": now.isoformat(),
        },
        "price_lock": price_lock,
        "email_status": "pending",
    }
    envelope = {
        "schema_version": 1,
        "lead_id": lead_id,
        "status": "callback_requested",
        "revision": 1,
        "removed_lines": [],
        "callback_requested_at": now.isoformat(),
        "price_lock": price_lock,
        "customer": {"name": "", "contact_method": contact_method, "contact": contact},
        "estimate": estimate,
    }
    for line in envelope["estimate"]["lines"]:
        line["id"] = uuid.uuid4().hex
    lead_dir = Path(settings.media_storage_dir) / "leads" / lead_id
    lead_dir.mkdir(parents=True)
    customer_id = upsert_customer(
        settings.media_storage_dir,
        lead_id=lead_id,
        name="",
        contact_method=contact_method,
        contact=contact,
        created_at=record["created_at"],
        envelope=envelope,
    )
    record["customer_id"] = customer_id
    envelope["customer"]["id"] = customer_id
    write_json(lead_dir / "estimate.json", envelope)
    write_json(lead_dir / "lead.json", record)
    offer["price_lock"] = price_lock
    offer["receipt"] = {
        "id": lead_id,
        "status": "accepted",
        "callback_token": callback_token,
        "price_lock": price_lock,
    }
    manager_url = (
        f"{settings.lead_manager_base_url.rstrip('/')}/{lead_id}#token={quote(manager_token)}"
    )
    return record, manager_url


@router.post("/{offer_id}/reserve", status_code=201)
async def reserve_offer(
    offer_id: OfferId,
    response: Response,
    contact_method: str = Form("phone", max_length=20),
    contact: str = Form(..., max_length=160),
    personal_data_consent: bool = Form(...),
    consent_version: str = Form(..., max_length=20),
    source: str = Form("chimney-quick-estimate", max_length=80),
    website: str = Form("", max_length=200),
) -> dict:
    response.headers["Cache-Control"] = "no-store"
    if website.strip():
        return {"id": "", "status": "accepted", "email_status": "filtered"}
    method = contact_method.strip().lower()
    contact = validate_contact(method, contact)
    if not personal_data_consent or consent_version != CURRENT_CONSENT_VERSION:
        raise HTTPException(
            422, "Подтвердите актуальное согласие на обработку персональных данных."
        )
    # No awaits while holding the lock: parallel tabs cannot create duplicate
    # CRM records and SMTP latency cannot deadlock this process's event loop.
    with offer_lock(offer_id) as path:
        if not path.is_file():
            raise HTTPException(404, "Расчёт не найден. Повторите расчёт.")
        offer = json.loads(path.read_text())
        if offer.get("receipt"):
            lead_path = (
                Path(settings.media_storage_dir) / "leads" / offer["receipt"]["id"] / "lead.json"
            )
            saved = json.loads(lead_path.read_text())
            if canonical_contact(method, contact) != canonical_contact(
                saved["contact_method"], saved["contact"]
            ):
                raise HTTPException(
                    409, "Этот расчёт уже закреплён. Используйте первоначальный номер телефона."
                )
            return offer["receipt"]
        if utcnow() >= datetime.fromisoformat(offer["expires_at"]):
            raise HTTPException(410, "Время предложения истекло. Расчёт доступен по обычной цене.")
        record, manager_url = persist_reservation(offer, method, contact, source)
        write_json(path, offer)
        receipt = offer["receipt"]
    try:
        sent = await to_thread(
            send_lead_email,
            {
                **record,
                "_estimate": {
                    **offer["estimate"],
                    "discount_enabled": True,
                    "discount_percent": DISCOUNT_PERCENT,
                    "discount_amount_rub": offer["discount_rub"],
                    "total_after_discount_rub": offer["total_rub"],
                },
            },
            None,
            manager_url,
        )
        email_status = "sent" if sent else "not_configured"
    except Exception:  # noqa: BLE001 - a saved reservation survives any SMTP failure.
        logger.warning("Price reservation saved; email delivery failed", exc_info=False)
        email_status = "failed"
    # Only update email metadata; preserve any concurrent manager edits.
    lead_path = Path(settings.media_storage_dir) / "leads" / record["id"] / "lead.json"
    latest = json.loads(lead_path.read_text())
    latest.update(email_status=email_status, email_recipient=settings.lead_recipient_email)
    write_json(lead_path, latest)
    return {**receipt, "email_status": email_status}
