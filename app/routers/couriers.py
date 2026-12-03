from typing import Optional

from fastapi import APIRouter, Depends

from app.database import SessionDep
from app.dependencies import CourierUser, require_admin
from app.schemas.courier import CourierCreate, CourierResponse, CourierShiftUpdate, CourierUpdate
from app.services import courier_service

router = APIRouter(prefix="/couriers", tags=["Couriers"])

admin_only = [Depends(require_admin)]


# ---------- the logged-in courier ----------
# Declared before "/{courier_id}", otherwise FastAPI would try to read "me" as an id

@router.get("/me", response_model=CourierResponse)
def read_my_profile(current_user: CourierUser):
    return courier_service.get_my_courier(current_user)


@router.patch("/me", response_model=CourierResponse)
def update_my_shift(data: CourierShiftUpdate, current_user: CourierUser, db: SessionDep):
    """Start (true) or end (false) the shift. Only couriers on shift can take orders."""
    return courier_service.set_my_shift(db, current_user, data.is_available)


# ---------- administrators ----------

@router.post("", response_model=CourierResponse, status_code=201, dependencies=admin_only)
def create_courier(data: CourierCreate, db: SessionDep):
    return courier_service.create_courier(db, data)


@router.get("", response_model=list[CourierResponse], dependencies=admin_only)
def list_couriers(db: SessionDep, is_available: Optional[bool] = None):
    """List couriers. Optional filter: ?is_available=true"""
    return courier_service.list_couriers(db, is_available)


@router.get("/{courier_id}", response_model=CourierResponse, dependencies=admin_only)
def get_courier(courier_id: int, db: SessionDep):
    return courier_service.get_courier(db, courier_id)


@router.patch("/{courier_id}", response_model=CourierResponse, dependencies=admin_only)
def update_courier(courier_id: int, data: CourierUpdate, db: SessionDep):
    return courier_service.update_courier(db, courier_id, data)


@router.delete("/{courier_id}", status_code=204, dependencies=admin_only)
def delete_courier(courier_id: int, db: SessionDep):
    courier_service.delete_courier(db, courier_id)
