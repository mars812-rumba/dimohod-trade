from fastapi import APIRouter, Depends

from app.modules.admin.auth_router import router as admin_auth_router
from app.modules.admin.router import router as admin_router
from app.modules.boms.dependencies import require_bom_admin
from app.modules.boms.router import router as boms_router
from app.modules.catalog.router import router as catalog_router
from app.modules.compatibility.router import router as compatibility_router
from app.modules.leads.customer_router import router as customers_router
from app.modules.leads.router import router as leads_router
from app.modules.leads.quick_price_offers import router as quick_price_offers_router
from app.modules.products.router import router as products_router
from app.modules.ready_kits.router import admin_router as admin_ready_kits_router
from app.modules.ready_kits.router import router as ready_kits_router
from app.modules.seo.router import router as yandex_seo_router

api_router = APIRouter()


@api_router.get("/health", tags=["system"])
async def health() -> dict[str, str]:
    return {"status": "ok"}


api_router.include_router(admin_auth_router, prefix="/admin/auth", tags=["admin-auth"])
api_router.include_router(
    admin_router,
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_bom_admin)],
)
api_router.include_router(
    yandex_seo_router,
    prefix="/admin/seo/yandex",
    tags=["admin-seo"],
    dependencies=[Depends(require_bom_admin)],
)
api_router.include_router(boms_router, prefix="/admin/boms", tags=["admin-boms"])
api_router.include_router(catalog_router, prefix="/catalog", tags=["catalog"])
api_router.include_router(compatibility_router, prefix="/compatibility", tags=["compatibility"])
api_router.include_router(leads_router, prefix="/leads", tags=["leads"])
api_router.include_router(quick_price_offers_router, prefix="/quick-estimate-offers", tags=["leads"])
api_router.include_router(customers_router, prefix="/admin/customers", tags=["admin-customers"])
api_router.include_router(products_router, prefix="/products", tags=["products"])
api_router.include_router(ready_kits_router, prefix="/ready-kits", tags=["ready-kits"])
api_router.include_router(admin_ready_kits_router, prefix="/admin/ready-kits", tags=["admin-ready-kits"])
