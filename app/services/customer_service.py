"""Business logic for customers."""

from fastapi import HTTPException
from sqlalchemy import select

from app.models import Customer
from app.services import order_service


def check_customer_access(current_user, customer_id):
    """An admin can access every customer; a customer user only their own profile (403 otherwise)."""
    if current_user.role != "admin" and current_user.customer_id != customer_id:
        raise HTTPException(status_code=403, detail="You can access only your own customer profile")


def get_customer(db, customer_id):
    """Return the customer or raise 404 if it does not exist."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {customer_id} not found")
    return customer


def check_phone_is_free(db, phone, current_customer_id=None):
    """Two customers cannot have the same phone number (409 Conflict)."""
    other = db.scalar(select(Customer).where(Customer.phone == phone))
    if other is not None and other.id != current_customer_id:
        raise HTTPException(status_code=409, detail=f"Phone number {phone} is already used by another customer")


def list_customers(db):
    return db.scalars(select(Customer).order_by(Customer.id)).all()


def create_customer(db, customer_data):
    check_phone_is_free(db, customer_data.phone)

    customer = Customer(**customer_data.model_dump())
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


def update_customer(db, customer_id, customer_data):
    customer = get_customer(db, customer_id)
    changes = customer_data.model_dump(exclude_none=True)

    if "phone" in changes:
        check_phone_is_free(db, changes["phone"], current_customer_id=customer_id)

    for field, value in changes.items():
        setattr(customer, field, value)
    db.commit()
    db.refresh(customer)
    return customer


def delete_customer(db, customer_id):
    customer = get_customer(db, customer_id)

    if order_service.customer_has_active_orders(db, customer_id):
        raise HTTPException(status_code=409, detail="Cannot delete customer: they have active orders")

    if customer.orders:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete customer: they have order history. Delete their finished orders first",
        )

    db.delete(customer)
    db.commit()
