"""The grandparent's call (R18 to R21): the card, the call inside the app, and the phone."""

from fastapi import APIRouter

from koodu.features.elder import phone, routes
from koodu.features.elder.phone import jobs

router = APIRouter()
router.include_router(routes.router)
router.include_router(phone.router)

__all__ = ["jobs", "router"]
