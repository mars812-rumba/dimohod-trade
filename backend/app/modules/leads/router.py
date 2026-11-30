import fcntl
import json
import logging
import re
import secrets
import shutil
import uuid
from asyncio import to_thread
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from hashlib import sha256
from pathlib import Path
from typing import Literal
from urllib.parse import quote

from fastapi import (
    APIRouter,
    Cookie,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy import select, true
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db.price_section_attributes import outer_pipe_attributes
from app.db.session import get_db
from app.modules.admin.auth import ADMIN_SESSION_COOKIE, valid_admin_session
from app.modules.leads.customers import index_customer_inquiry, sync_customer_estimate, upsert_customer
from app.modules.leads.email import send_customer_confirmation_email, send_lead_email
from app.modules.leads.schemas import (
    LeadEstimate,
    ManagerCatalogMetadataRequest,
    ManagerCatalogSelection,
    ManagerDocumentDetails,
    ManagerLineCreate,
    ManagerLineUpdate,
    ManagerRevision,
)
from app.modules.products.models import SKU, Product
from app.modules.products.router import primary_product_image, primary_visual_sku_image
from app.modules.products.service import contour_group
from app.modules.products.specification import specification_groups

logger = logging.getLogger(__name__)

router = APIRouter()

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_MANAGER_PDF_SIZE = 12 * 1024 * 1024
CURRENT_CONSENT_VERSION = "2026-08-11"
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
}
CONTACT_METHODS = {"phone", "max", "whatsapp"}
LEAD_ID_PATTERN = re.compile(r"^[a-f0-9]{32}$")


def manager_access_error() -> HTTPException:
    return HTTPException(status_code=404, detail="Заявка не найдена или ссылка недействительна")


def read_private_lead(lead_id: str) -> tuple[Path, dict[str, object]]:
    if not LEAD_ID_PATTERN.fullmatch(lead_id):
        raise manager_access_error()
    lead_dir = Path(settings.media_storage_dir) / "leads" / lead_id
    record_path = lead_dir / "lead.json"
    if not record_path.is_file():
        raise manager_access_error()
    try:
        record = json.loads(record_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise manager_access_error() from error
    if not isinstance(record, dict):
        raise manager_access_error()
    return lead_dir, record


def authorized_manager_lead(
    lead_id: str,
    manager_token: str | None,
    admin_token: str | None = None,
    admin_session: str | None = None,
) -> tuple[Path, dict[str, object]]:
    lead_dir, record = read_private_lead(lead_id)
    if valid_admin_session(admin_session):
        return lead_dir, record
    if (
        settings.bom_admin_token
        and admin_token
        and secrets.compare_digest(settings.bom_admin_token, admin_token)
    ):
        return lead_dir, record
    manager_access = record.get("manager_access")
    expected_hash = (
        manager_access.get("token_sha256") if isinstance(manager_access, dict) else None
    )
    supplied_hash = sha256((manager_token or "").encode("utf-8")).hexdigest()
    if not isinstance(expected_hash, str) or not secrets.compare_digest(expected_hash, supplied_hash):
        raise manager_access_error()
    return lead_dir, record


def read_estimate_record(lead_dir: Path, record: dict[str, object]) -> dict[str, object]:
    estimate_path = lead_dir / "estimate.json"
    if record.get("estimate") != "estimate.json" or not estimate_path.is_file():
        raise manager_access_error()
    try:
        estimate = json.loads(estimate_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise manager_access_error() from error
    if not isinstance(estimate, dict) or not isinstance(estimate.get("estimate"), dict):
        raise manager_access_error()
    changed = False
    if "revision" not in estimate:
        estimate["revision"] = 1
        changed = True
    if "removed_lines" not in estimate:
        estimate["removed_lines"] = []
        changed = True
    lines = estimate["estimate"].get("lines")
    if not isinstance(lines, list):
        raise manager_access_error()
    for line in lines:
        if isinstance(line, dict) and "id" not in line:
            line["id"] = uuid.uuid4().hex
            changed = True
    if changed:
        write_estimate_record(lead_dir, estimate)
    return estimate


def recalculate_estimate(estimate_record: dict[str, object]) -> None:
    estimate = estimate_record["estimate"]
    if not isinstance(estimate, dict):
        raise manager_access_error()
    lines = estimate.get("lines")
    if not isinstance(lines, list):
        raise manager_access_error()
    known_total = 0.0
    priced = 0
    units = 0
    for line in lines:
        if not isinstance(line, dict):
            continue
        quantity = int(line.get("quantity", 0))
        unit_price = line.get("unit_price_rub")
        line["line_total_rub"] = None if unit_price is None else float(unit_price) * quantity
        if line["line_total_rub"] is not None:
            known_total += line["line_total_rub"]
            priced += 1
        units += quantity
    estimate["known_subtotal_rub"] = known_total
    estimate["priced_line_count"] = priced
    estimate["unpriced_line_count"] = len(lines) - priced
    estimate["total_units"] = units
    if "discount_enabled" in estimate:
        subtotal = Decimal(str(known_total)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        percent = Decimal(str(estimate.get("discount_percent", 0))) if estimate["discount_enabled"] else Decimal(0)
        discount = (subtotal * percent / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        estimate["discount_amount_rub"] = float(discount)
        estimate["total_after_discount_rub"] = float(subtotal - discount)


def write_estimate_record(lead_dir: Path, estimate: dict[str, object]) -> None:
    estimate_path = lead_dir / "estimate.json"
    original_path = lead_dir / "original.json"
    if not original_path.exists():
        shutil.copyfile(estimate_path, original_path)
    temporary_path = lead_dir / "estimate.json.tmp"
    temporary_path.write_text(
        json.dumps(estimate, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    temporary_path.replace(estimate_path)


def write_lead_record(lead_dir: Path, record: dict[str, object]) -> None:
    temporary_path = lead_dir / "lead.json.tmp"
    temporary_path.write_text(
        json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    temporary_path.replace(lead_dir / "lead.json")


def save_estimate_snapshot(
    lead_dir: Path,
    lead_record: dict[str, object],
    estimate: dict[str, object],
) -> dict[str, object]:
    revision = int(estimate.get("revision", 1))
    saved_at = datetime.now(UTC).isoformat()
    revisions_dir = lead_dir / "estimate-revisions"
    revisions_dir.mkdir(exist_ok=True)
    filename = f"revision-{revision}.json"
    temporary_path = revisions_dir / f"{filename}.tmp"
    temporary_path.write_text(
        json.dumps(estimate, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    temporary_path.replace(revisions_dir / filename)
    metadata = {
        "revision": revision,
        "saved_at": saved_at,
        "filename": f"estimate-revisions/{filename}",
    }
    lead_record["manager_save"] = metadata
    write_lead_record(lead_dir, lead_record)
    return metadata


def save_manager_estimate(
    lead_dir: Path, lead_record: dict[str, object], estimate: dict[str, object]
) -> None:
    write_estimate_record(lead_dir, estimate)
    sync_customer_estimate(settings.media_storage_dir, lead_record, estimate)


def check_revision(estimate: dict[str, object], supplied: int) -> None:
    current = estimate.get("revision", 1)
    if current != supplied:
        raise HTTPException(
            status_code=409,
            detail="Смета уже изменена в другой вкладке. Обновите страницу.",
        )


def find_line(lines: list[object], item_id: str) -> dict[str, object]:
    line = next(
        (candidate for candidate in lines if isinstance(candidate, dict) and candidate.get("id") == item_id),
        None,
    )
    if line is None:
        raise HTTPException(status_code=404, detail="Позиция BOM не найдена")
    return line


async def catalog_skus(session: AsyncSession, sku_ids: list[uuid.UUID], *, include_inactive: bool = False) -> dict[str, SKU]:
    if not sku_ids:
        return {}
    result = await session.execute(
        select(SKU)
        .join(SKU.product)
        .options(
            selectinload(SKU.product).selectinload(Product.category),
            selectinload(SKU.product).selectinload(Product.skus),
        )
        .where(SKU.id.in_(sku_ids), Product.is_active.is_(True),
               true() if include_inactive else SKU.is_active.is_(True))
    )
    return {str(sku.id): sku for sku in result.scalars().unique()}


def catalog_sku_metadata(sku: SKU) -> dict[str, object]:
    product = sku.product
    image = primary_visual_sku_image(sku, product.skus) or primary_product_image(
        product.extra_attributes, sku
    )
    return {
        "sku_id": str(sku.id),
        "product_id": str(product.id),
        "product_slug": product.slug,
        "product_name": product.name,
        "category_id": str(product.category.id),
        "category_slug": product.category.slug,
        "category_name": product.category.name,
        "article": sku.article,
        "sku_name": sku.name,
        **estimate_pipe_names(sku),
        "estimate_characteristics": catalog_characteristics(sku) if has_outer_contour(sku) else None,
        "characteristic_groups": specification_groups(sku),
        "steel_grade": sku.steel_grade,
        "wall_thickness_mm": float(sku.wall_thickness_mm)
        if sku.wall_thickness_mm is not None
        else None,
        "diameter_mm": sku.diameter_mm,
        "outer_diameter_mm": sku.outer_diameter_mm,
        "length_mm": sku.length_mm,
        "unit_price_rub": float(sku.price_rub) if sku.price_rub is not None else None,
        "image": image.model_dump(mode="json") if image is not None else None,
    }


def estimate_pipe_names(sku: SKU) -> dict[str, str]:
    """Display names only; the catalog entity, article and chosen SKU are unchanged."""
    if getattr(sku.product, "product_kind", None) != "труба":
        return {}
    contour = contour_group(sku.contour)
    if contour in {"sandwich", "двустенный", "двухконтурный"}:
        label = "Сэндвич-труба"
    elif contour == "single":
        label = "Труба"
    elif sku.insulation_mm and sku.diameter_mm and sku.outer_diameter_mm and sku.outer_diameter_mm > sku.diameter_mm:
        label = "Сэндвич-труба"
    else:
        return {}
    name, replaced = re.subn(r"^(?:сэндвич[-\s]*)?труба\b", lambda _: label, sku.name, count=1, flags=re.IGNORECASE)
    if not replaced:
        name = f"{label} · {sku.name}"
    return {"estimate_label": label, "estimate_sku_name": name}


def has_outer_contour(sku: SKU) -> bool:
    attributes = outer_pipe_attributes(sku.attributes)
    return any(attributes.get(key) is not None for key in ("outer_steel_grade", "outer_material", "outer_wall_thickness_mm"))


def catalog_characteristics(sku: SKU) -> list[str]:
    def thickness(value: object) -> str | None:
        if value is None or str(value).strip() == "":
            return None
        try:
            parsed = Decimal(str(value).replace(',', '.'))
            if not parsed.is_finite() or parsed <= 0:
                return None
            return f"{format(parsed.normalize(), 'f').replace('.', ',')} мм"
        except (InvalidOperation, ValueError, TypeError):
            return None

    characteristics = []
    if sku.diameter_mm is not None:
        diameter = str(sku.diameter_mm)
        if sku.outer_diameter_mm is not None:
            diameter += f"/{sku.outer_diameter_mm}"
        characteristics.append(f"Ø {diameter} мм")
    if has_outer_contour(sku):
        attributes = outer_pipe_attributes(sku.attributes)
        inner = [sku.steel_grade or sku.material, thickness(sku.wall_thickness_mm)]
        outer = [attributes.get("outer_steel_grade") or attributes.get("outer_material"), thickness(attributes.get("outer_wall_thickness_mm"))]
        for label, parts in (("Внутренняя труба", inner), ("Наружная труба", outer)):
            values = [str(value) for value in parts if value]
            if values:
                characteristics.append(f"{label}: {' · '.join(values)}")
    else:
        if sku.steel_grade:
            characteristics.append(sku.steel_grade)
        if sku.wall_thickness_mm is not None:
            characteristics.append(f"{sku.wall_thickness_mm.normalize()} мм")
    if sku.length_mm is not None:
        characteristics.append(f"L {sku.length_mm} мм")
    if has_outer_contour(sku):
        if sku.angle_deg is not None:
            characteristics.append(f"Угол {sku.angle_deg}°")
        if sku.insulation_mm is not None:
            characteristics.append(f"Изоляция {sku.insulation_mm} мм")
    return characteristics


def catalog_line(sku: SKU, *, quantity: int, note: str, line_id: str | None = None, force_add: bool = False) -> dict[str, object]:
    metadata = catalog_sku_metadata(sku)
    return {
        "id": line_id or uuid.uuid4().hex,
        "key": f"catalog-{sku.id}",
        "sku_id": str(sku.id),
        "label": metadata.get("estimate_label", sku.product.name),
        "article": sku.article,
        "sku_name": metadata.get("estimate_sku_name", sku.name),
        "quantity": quantity,
        "unit_price_rub": metadata["unit_price_rub"],
        "line_total_rub": None,
        "characteristics": catalog_characteristics(sku),
        "note": note,
        "match_status": "candidate" if force_add else "exact",
        "selection_warning": "Требует проверки: товар добавлен принудительно, без совпадения с диаметром сметы." if force_add else None,
        **{key: value for key, value in metadata.items() if key not in {"sku_id", "article", "sku_name", "unit_price_rub", "estimate_characteristics", "characteristic_groups"}},
    }


@router.get("/{lead_id}/manager")
async def read_manager_lead(
    lead_id: str,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)

    response.headers["Cache-Control"] = "no-store"
    return estimate


@router.post("/{lead_id}/manager/save")
async def save_manager_lead_snapshot(
    lead_id: str,
    payload: ManagerRevision,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    metadata = save_estimate_snapshot(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return metadata


@router.patch("/{lead_id}/manager/document")
async def update_manager_document(
    lead_id: str,
    payload: ManagerDocumentDetails,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(lead_id, manager_token, admin_token, admin_session)
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    number = payload.quotation_number.strip()
    details = estimate["estimate"]
    discount_changed = (
        payload.discount_enabled is not None and payload.discount_enabled != details.get("discount_enabled", False)
        or payload.discount_percent is not None and payload.discount_percent != Decimal(str(details.get("discount_percent", 0)))
    )
    if number != estimate.get("quotation_number", "") or discount_changed:
        estimate["quotation_number"] = number
        if payload.discount_enabled is not None:
            details["discount_enabled"] = payload.discount_enabled
        if payload.discount_percent is not None:
            details["discount_percent"] = float(payload.discount_percent)
        if discount_changed:
            recalculate_estimate(estimate)
        estimate["revision"] = payload.revision + 1
        save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


async def read_manager_pdf_upload(upload: UploadFile) -> bytes:
    if upload.content_type != "application/pdf":
        raise HTTPException(status_code=415, detail="Ожидается PDF-файл")
    content = await upload.read(MAX_MANAGER_PDF_SIZE + 1)
    if len(content) > MAX_MANAGER_PDF_SIZE:
        raise HTTPException(status_code=413, detail="PDF должен быть не больше 12 МБ")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(status_code=422, detail="Файл не является корректным PDF")
    return content


@router.post("/{lead_id}/manager/pdf", status_code=status.HTTP_201_CREATED)
async def save_manager_lead_pdf(
    lead_id: str,
    revision: int = Form(..., ge=1),
    pdf_file: UploadFile = File(...),
    specification_file: UploadFile | None = File(None),
    invoice_file: UploadFile | None = File(None),
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, revision)
    content = await read_manager_pdf_upload(pdf_file)
    specification_content = None
    invoice_content = None
    if (specification_file is not None or invoice_file is not None) and not estimate.get("quotation_number"):
        raise HTTPException(status_code=422, detail="Укажите номер КП")
    if specification_file is not None:
        specification_content = await read_manager_pdf_upload(specification_file)
    if invoice_file is not None:
        invoice_content = await read_manager_pdf_upload(invoice_file)

    save_estimate_snapshot(lead_dir, record, estimate)
    versioned_filename = f"estimate-r{revision}.pdf"
    versioned_temporary = lead_dir / f"{versioned_filename}.tmp"
    versioned_temporary.write_bytes(content)
    versioned_path = lead_dir / versioned_filename
    versioned_temporary.replace(versioned_path)
    latest_temporary = lead_dir / "manager-estimate.pdf.tmp"
    shutil.copyfile(versioned_path, latest_temporary)
    latest_temporary.replace(lead_dir / "manager-estimate.pdf")

    specification_filename = None
    if specification_content is not None:
        specification_filename = f"specification-r{revision}.pdf"
        temporary = lead_dir / f"{specification_filename}.tmp"
        temporary.write_bytes(specification_content)
        temporary.replace(lead_dir / specification_filename)

    invoice_filename = None
    if invoice_content is not None:
        invoice_filename = f"invoice-r{revision}.pdf"
        temporary = lead_dir / f"{invoice_filename}.tmp"
        temporary.write_bytes(invoice_content)
        temporary.replace(lead_dir / invoice_filename)

    generated_at = datetime.now(UTC).isoformat()
    metadata = {
        "revision": revision,
        "generated_at": generated_at,
        "filename": versioned_filename,
        "download_url": f"/api/v1/leads/{lead_id}/manager/pdf",
        "quotation_number": estimate.get("quotation_number", ""),
        "specification_filename": specification_filename,
        "specification_download_url": (
            f"/api/v1/leads/{lead_id}/manager/pdf?document=specification"
            if specification_filename else None
        ),
        "invoice_filename": invoice_filename,
        "invoice_download_url": (
            f"/api/v1/leads/{lead_id}/manager/pdf?document=invoice"
            if invoice_filename else None
        ),
    }
    record["manager_pdf"] = metadata
    write_lead_record(lead_dir, record)
    return metadata


@router.get("/{lead_id}/manager/pdf", response_class=FileResponse)
async def download_manager_lead_pdf(
    lead_id: str,
    document: Literal["estimate", "specification", "invoice"] = "estimate",
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> FileResponse:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    pdf_path = lead_dir / "manager-estimate.pdf"
    if document in {"specification", "invoice"}:
        estimate = read_estimate_record(lead_dir, record)
        metadata = record.get("manager_pdf") or {}
        revision = estimate.get("revision", 1)
        expected = f"{document}-r{revision}.pdf"
        if (metadata.get("revision") != revision
            or metadata.get("quotation_number") != estimate.get("quotation_number")
            or metadata.get(f"{document}_filename") != expected):
            label = "товарную накладную" if document == "invoice" else "спецификацию"
            raise HTTPException(status_code=404, detail=f"Сформируйте {label} для текущей редакции сметы")
        pdf_path = lead_dir / expected
    if not pdf_path.is_file():
        raise HTTPException(status_code=404, detail="PDF для этой сметы ещё не сформирован")
    return FileResponse(
        pdf_path,
        media_type="application/pdf",
        filename=f"{document if document != 'estimate' else 'smeta'}-{lead_id[:8].upper()}.pdf",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/{lead_id}/manager/catalog/metadata")
async def read_manager_catalog_metadata(
    lead_id: str,
    payload: ManagerCatalogMetadataRequest,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
    session: AsyncSession = Depends(get_db),  # noqa: B008 - FastAPI dependency declaration.
) -> dict[str, object]:
    authorized_manager_lead(lead_id, manager_token, admin_token, admin_session)
    unique_ids = list(dict.fromkeys(payload.sku_ids))
    found = await catalog_skus(session, unique_ids, include_inactive=True)
    response.headers["Cache-Control"] = "no-store"
    return {"items": [catalog_sku_metadata(found[str(sku_id)]) for sku_id in unique_ids if str(sku_id) in found]}


@router.post(
    "/{lead_id}/manager/catalog/items",
    status_code=status.HTTP_201_CREATED,
)
async def create_manager_catalog_line(
    lead_id: str,
    payload: ManagerCatalogSelection,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
    session: AsyncSession = Depends(get_db),  # noqa: B008 - FastAPI dependency declaration.
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    sku = (await catalog_skus(session, [payload.sku_id])).get(str(payload.sku_id))
    if sku is None:
        raise HTTPException(status_code=404, detail="Активный SKU не найден в каталоге")
    estimate["estimate"]["lines"].append(
        catalog_line(sku, quantity=payload.quantity, note=payload.note, force_add=payload.force_add)
    )
    estimate["revision"] = payload.revision + 1
    recalculate_estimate(estimate)
    save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


@router.patch("/{lead_id}/manager/catalog/items/{item_id}")
async def replace_manager_catalog_line(
    lead_id: str,
    item_id: str,
    payload: ManagerCatalogSelection,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
    session: AsyncSession = Depends(get_db),  # noqa: B008 - FastAPI dependency declaration.
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    lines = estimate["estimate"]["lines"]
    current_line = find_line(lines, item_id)
    current_sku_id = current_line.get("sku_id")
    lookup_ids = [payload.sku_id]
    try:
        if current_sku_id:
            lookup_ids.append(uuid.UUID(str(current_sku_id)))
    except ValueError as error:
        raise HTTPException(status_code=409, detail="Исходный SKU отсутствует в каталоге") from error
    found = await catalog_skus(session, lookup_ids, include_inactive=True)
    replacement = found.get(str(payload.sku_id))
    current = found.get(str(current_sku_id)) if current_sku_id else None
    if replacement is None or not replacement.is_active:
        raise HTTPException(status_code=404, detail="Активный SKU не найден в каталоге")
    if current is None:
        raise HTTPException(status_code=409, detail="Ручную позицию нельзя заменить как каталожную")
    if replacement.product.category_id != current.product.category_id:
        raise HTTPException(status_code=422, detail="Замену можно выбрать только из той же категории")
    index = lines.index(current_line)
    lines[index] = catalog_line(
        replacement,
        quantity=payload.quantity,
        note=payload.note,
        line_id=item_id,
        force_add=payload.force_add,
    )
    estimate["revision"] = payload.revision + 1
    recalculate_estimate(estimate)
    save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


@router.post("/{lead_id}/manager/items", status_code=status.HTTP_201_CREATED)
async def create_manager_line(
    lead_id: str,
    payload: ManagerLineCreate,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    estimate_body = estimate["estimate"]
    lines = estimate_body["lines"]
    line = payload.model_dump(mode="json", exclude={"revision"})
    line.update(
        id=uuid.uuid4().hex,
        key=f"manager-{uuid.uuid4().hex}",
        line_total_rub=None,
    )
    lines.append(line)
    estimate["revision"] = payload.revision + 1
    recalculate_estimate(estimate)
    save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


@router.patch("/{lead_id}/manager/items/{item_id}")
async def update_manager_line(
    lead_id: str,
    item_id: str,
    payload: ManagerLineUpdate,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    lines = estimate["estimate"]["lines"]
    line = find_line(lines, item_id)
    for field, value in payload.model_dump(
        mode="json", exclude={"revision"}, exclude_unset=True
    ).items():
        line[field] = value
    estimate["revision"] = payload.revision + 1
    recalculate_estimate(estimate)
    save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


@router.delete("/{lead_id}/manager/items/{item_id}")
async def delete_manager_line(
    lead_id: str,
    payload: ManagerRevision,
    item_id: str,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    lines = estimate["estimate"]["lines"]
    line = find_line(lines, item_id)
    lines.remove(line)
    line["removed_at"] = datetime.now(UTC).isoformat()
    estimate["removed_lines"].append(line)
    estimate["revision"] = payload.revision + 1
    recalculate_estimate(estimate)
    save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


@router.post("/{lead_id}/manager/items/{item_id}/restore")
async def restore_manager_line(
    lead_id: str,
    item_id: str,
    payload: ManagerRevision,
    response: Response,
    manager_token: str | None = Header(default=None, alias="X-Lead-Manager-Token"),
    admin_token: str | None = Header(default=None, alias="X-BOM-Admin-Token"),
    admin_session: str | None = Cookie(default=None, alias=ADMIN_SESSION_COOKIE),
) -> dict[str, object]:
    lead_dir, record = authorized_manager_lead(
        lead_id, manager_token, admin_token, admin_session
    )
    estimate = read_estimate_record(lead_dir, record)
    check_revision(estimate, payload.revision)
    removed = estimate["removed_lines"]
    line = find_line(removed, item_id)
    removed.remove(line)
    line.pop("removed_at", None)
    estimate["estimate"]["lines"].append(line)
    estimate["revision"] = payload.revision + 1
    recalculate_estimate(estimate)
    save_manager_estimate(lead_dir, record, estimate)
    response.headers["Cache-Control"] = "no-store"
    return estimate


def validate_contact(method: str, contact: str) -> str:
    normalized = contact.strip()
    if method in CONTACT_METHODS:
        if not re.fullmatch(r"[+\d\s()\-]{7,40}", normalized) or not 7 <= len(re.sub(r"\D", "", normalized)) <= 15:
            raise HTTPException(status_code=422, detail="Проверьте номер телефона")
    else:
        raise HTTPException(status_code=422, detail="Выберите телефон, MAX или WhatsApp")
    return normalized


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_lead(
    response: Response,
    name: str = Form("", max_length=100),
    phone: str = Form("", max_length=40),
    contact_method: str = Form("phone", max_length=20),
    contact: str = Form("", max_length=160),
    comment: str = Form("", max_length=2000),
    source: str = Form("homepage", max_length=80),
    configuration: str = Form("", max_length=12000),
    estimate_json: str = Form("", max_length=120000),
    personal_data_consent: bool = Form(...),
    consent_version: str = Form(..., max_length=20),
    website: str = Form("", max_length=200),
    intent: Literal["manager_review", "estimate_access", "ready_kit_order", "ready_kit_consultation", "quick_estimate_review"] = Form("manager_review"),
    attachment: UploadFile | None = File(None),  # noqa: B008 - FastAPI dependency declaration.
) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    if website.strip():
        return {"id": "", "status": "accepted", "email_status": "filtered"}
    normalized_method = contact_method.strip().lower()
    if normalized_method not in CONTACT_METHODS:
        raise HTTPException(status_code=422, detail="Выберите способ связи")
    normalized_contact = validate_contact(normalized_method, contact or phone)
    if not personal_data_consent:
        raise HTTPException(status_code=422, detail="Необходимо согласие на обработку персональных данных")
    if consent_version != CURRENT_CONSENT_VERSION:
        raise HTTPException(status_code=422, detail="Обновите страницу и подтвердите актуальную версию согласия")
    contact_only = intent in {"estimate_access", "ready_kit_order", "ready_kit_consultation", "quick_estimate_review"}
    if not contact_only and len(name.strip()) < 2:
        raise HTTPException(status_code=422, detail="Укажите имя")

    estimate: LeadEstimate | None = None
    if estimate_json:
        try:
            estimate = LeadEstimate.model_validate_json(estimate_json)
        except ValidationError as error:
            logger.warning("Rejected structured lead estimate: %s", error.errors(include_input=False))
            raise HTTPException(status_code=422, detail="Некорректная структура BOM") from error
    if contact_only and estimate is None:
        raise HTTPException(status_code=422, detail="Для получения расчёта необходимо сохранить смету")

    lead_id = uuid.uuid4().hex
    manager_token = secrets.token_urlsafe(32) if estimate else None
    callback_token = secrets.token_urlsafe(32) if intent in {"estimate_access", "quick_estimate_review"} else None
    manager_url = (
        f"{settings.lead_manager_base_url.rstrip('/')}/{lead_id}"
        f"#token={quote(manager_token)}"
        if manager_token
        else None
    )

    lead_dir = Path(settings.media_storage_dir) / "leads" / lead_id
    lead_dir.mkdir(parents=True, exist_ok=False)
    attachment_name = None

    if attachment and attachment.filename:
        if attachment.content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(status_code=415, detail="Поддерживаются PDF, JPG, PNG и WebP")
        content = await attachment.read(MAX_FILE_SIZE + 1)
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(status_code=413, detail="Файл должен быть не больше 10 МБ")
        suffix = Path(attachment.filename).suffix.lower()
        attachment_name = f"attachment{suffix}"
        (lead_dir / attachment_name).write_bytes(content)

    record = {
        "id": lead_id,
        "created_at": datetime.now(UTC).isoformat(),
        "name": name.strip(),
        "phone": normalized_contact,
        "contact_method": normalized_method,
        "contact": normalized_contact,
        "comment": comment.strip(),
        "source": source,
        "intent": intent,
        "callback_access": {"token_sha256": sha256(callback_token.encode()).hexdigest()} if callback_token else None,
        "configuration": configuration,
        "estimate": "estimate.json" if estimate else None,
        "manager_access": {
            "token_sha256": sha256(manager_token.encode("utf-8")).hexdigest(),
            "created_at": datetime.now(UTC).isoformat(),
        }
        if manager_token
        else None,
        "attachment": attachment_name,
        "personal_data_consent": True,
        "consent_version": consent_version,
        "consented_at": datetime.now(UTC).isoformat(),
    }
    if intent == "quick_estimate_review":
        record["callback_requested_at"] = datetime.now(UTC).isoformat()
    record_path = lead_dir / "lead.json"
    record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    if estimate:
        estimate_record = {
            "schema_version": 1,
            "lead_id": lead_id,
            "status": "estimate_received" if intent == "estimate_access" else "submitted",
            "revision": 1,
            "removed_lines": [],
            "customer": {
                "name": record["name"],
                "contact_method": record["contact_method"],
                "contact": record["contact"],
            },
            "estimate": estimate.model_dump(mode="json"),
        }
        if intent == "quick_estimate_review":
            estimate_record.update(status="callback_requested", callback_requested_at=record["callback_requested_at"])
        for line in estimate_record["estimate"]["lines"]:
            line["id"] = uuid.uuid4().hex
        customer_id = upsert_customer(
            settings.media_storage_dir,
            lead_id=lead_id,
            name=record["name"],
            contact_method=record["contact_method"],
            contact=record["contact"],
            created_at=record["created_at"],
            envelope=estimate_record,
        )
        record["customer_id"] = customer_id
        estimate_record["customer"]["id"] = customer_id
        (lead_dir / "estimate.json").write_text(
            json.dumps(estimate_record, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")

    else:
        record["customer_id"] = index_customer_inquiry(settings.media_storage_dir, lead_id)
        record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")

    email_status = "pending"
    try:
        email_record = (
            {**record, "_estimate": estimate.model_dump(mode="json")}
            if estimate
            else record
        )
        sent = await to_thread(
            send_lead_email,
            email_record,
            lead_dir / attachment_name if attachment_name else None,
            manager_url,
        )
        email_status = "sent" if sent else "not_configured"
    except Exception as error:  # noqa: BLE001 - saved lead survives any SMTP failure.
        email_status = "failed"
        record["email_error"] = type(error).__name__

    customer_email_status = "not_requested"
    if normalized_method == "email" and email_status == "sent":
        try:
            confirmed = await to_thread(
                send_customer_confirmation_email,
                record,
                lead_dir / attachment_name if attachment_name else None,
            )
            customer_email_status = "sent" if confirmed else "not_configured"
        except Exception as error:  # noqa: BLE001 - saved lead survives any SMTP failure.
            customer_email_status = "failed"
            record["customer_email_error"] = type(error).__name__

    record["email_recipient"] = settings.lead_recipient_email
    record["email_status"] = email_status
    record["customer_email_status"] = customer_email_status
    record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    return {
        "id": lead_id,
        "status": "accepted",
        "email_status": email_status,
        "customer_email_status": customer_email_status,
        **({"callback_token": callback_token} if callback_token else {}),
    }


@router.post("/{lead_id}/callback")
async def request_lead_callback(
    lead_id: str,
    response: Response,
    callback_token: str | None = Header(None, alias="X-Lead-Callback-Token"),
) -> dict[str, str]:
    """A customer capability can request contact, but never read/edit a manager BOM."""
    lead_dir, _ = read_private_lead(lead_id)
    # Persist the intent before SMTP. Concurrent/retried clicks must not create
    # another lead, duplicate notifications, or change manager BOM revisions.
    with (lead_dir / 'callback.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        _, record = read_private_lead(lead_id)
        access = record.get("callback_access")
        expected = access.get("token_sha256") if isinstance(access, dict) else None
        supplied = sha256((callback_token or "").encode()).hexdigest()
        if not isinstance(expected, str) or not secrets.compare_digest(expected, supplied):
            raise manager_access_error()
        response.headers["Cache-Control"] = "no-store"
        if record.get("callback_requested_at"):
            return {"id": lead_id, "status": "callback_requested", "requested_at": record["callback_requested_at"]}
        requested_at = datetime.now(UTC).isoformat()
        envelope = read_estimate_record(lead_dir, record)
        record["callback_requested_at"] = requested_at
        envelope["callback_requested_at"] = requested_at
        envelope["status"] = "callback_requested"
        write_lead_record(lead_dir, record)
        save_manager_estimate(lead_dir, record, envelope)
    try:
        sent = await to_thread(
            send_lead_email,
            {**record, "_estimate": envelope["estimate"]},
            None,
            f"{settings.lead_manager_base_url.rstrip('/')}/{lead_id}#admin=1",
        )
        email_status = "sent" if sent else "not_configured"
    except Exception:  # noqa: BLE001 - the contact request has already been saved.
        email_status = "failed"
    # Re-read instead of overwriting concurrent changes after asynchronous SMTP.
    with (lead_dir / 'callback.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        _, latest = read_private_lead(lead_id)
        latest["callback_email_status"] = email_status
        write_lead_record(lead_dir, latest)
    return {"id": lead_id, "status": "callback_requested", "requested_at": requested_at}
