"""Business logic for couriers."""

from fastapi import HTTPException
from sqlalchemy import select

from app.models import Courier
from app.services import order_service


def get_courier(db, courier_id):
    """Return the courier or raise 404 if it does not exist."""
    courier = db.get(Courier, courier_id)
    if courier is None:
        raise HTTPException(status_code=404, detail=f"Courier with id {courier_id} not found")
    return courier


def get_my_courier(current_user):
    """The courier profile of the logged-in courier user."""
    if current_user.courier is None:
        raise HTTPException(status_code=404, detail="This account has no courier profile")
    return current_user.courier


def check_phone_is_free(db, phone, current_courier_id=None):
    """Two couriers cannot have the same phone number (409 Conflict)."""
    other = db.scalar(select(Courier).where(Courier.phone == phone))
    if other is not None and other.id != current_courier_id:
        raise HTTPException(status_code=409, detail=f"Phone number {phone} is already used by another courier")


def list_couriers(db, is_available=None):
    query = select(Courier)
    if is_available is not None:
        query = query.where(Courier.is_available == is_available)
    return db.scalars(query.order_by(Courier.id)).all()


def create_courier(db, data):
    check_phone_is_free(db, data.phone)

    courier = Courier(**data.model_dump())
    db.add(courier)
    db.commit()
    db.refresh(courier)
    return courier


def update_courier(db, courier_id, data):
    courier = get_courier(db, courier_id)
    changes = data.model_dump(exclude_none=True)

    if "phone" in changes:
        check_phone_is_free(db, changes["phone"], current_courier_id=courier_id)

    for field, value in changes.items():
        setattr(courier, field, value)
    db.commit()
    db.refresh(courier)
    return courier


def set_my_shift(db, current_user, is_available):
    courier = get_my_courier(current_user)
    if not is_available and order_service.courier_has_active_order(db, courier.id):
        raise HTTPException(status_code=409, detail="Finish your current delivery before ending the shift")
    courier.is_available = is_available
    db.commit()
    db.refresh(courier)
    return courier


def delete_courier(db, courier_id):
    courier = get_courier(db, courier_id)

    if order_service.courier_has_active_order(db, courier_id):
        raise HTTPException(status_code=409, detail="Cannot delete courier: they are delivering an active order")

    if courier.orders:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete courier: they have delivery history. Set is_available to false instead",
        )

    db.delete(courier)
    db.commit()
