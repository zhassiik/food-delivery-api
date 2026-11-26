from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_admin
from app.schemas.courier import CourierCreate, CourierResponse, CourierUpdate
from app.services import courier_service

# Every courier endpoint is for administrators only
router = APIRouter(prefix="/couriers", tags=["Couriers"], dependencies=[Depends(require_admin)])


@router.post("", response_model=CourierResponse, status_code=201)
def create_courier(courier_data: CourierCreate, db: Session = Depends(get_db)):
    return courier_service.create_courier(db, courier_data)


@router.get("", response_model=List[CourierResponse])
def list_couriers(is_available: Optional[bool] = None, db: Session = Depends(get_db)):
    """List couriers. Optional filter: ?is_available=true"""
    return courier_service.list_couriers(db, is_available)


@router.get("/{courier_id}", response_model=CourierResponse)
def get_courier(courier_id: int, db: Session = Depends(get_db)):
    return courier_service.get_courier(db, courier_id)


@router.patch("/{courier_id}", response_model=CourierResponse)
def update_courier(courier_id: int, courier_data: CourierUpdate, db: Session = Depends(get_db)):
    return courier_service.update_courier(db, courier_id, courier_data)


@router.delete("/{courier_id}", status_code=204)
def delete_courier(courier_id: int, db: Session = Depends(get_db)):
    courier_service.delete_courier(db, courier_id)
