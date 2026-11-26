from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models import User
from app.schemas.customer import CustomerCreate, CustomerResponse, CustomerUpdate
from app.services import customer_service

# Customers normally sign up with POST /auth/register.
# Admins manage all customers; a customer can only see and change their own profile.
router = APIRouter(prefix="/customers", tags=["Customers"])


@router.post("", response_model=CustomerResponse, status_code=201, dependencies=[Depends(require_admin)])
def create_customer(customer_data: CustomerCreate, db: Session = Depends(get_db)):
    return customer_service.create_customer(db, customer_data)


@router.get("", response_model=List[CustomerResponse], dependencies=[Depends(require_admin)])
def list_customers(db: Session = Depends(get_db)):
    return customer_service.list_customers(db)


@router.get("/{customer_id}", response_model=CustomerResponse)
def get_customer(customer_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    customer_service.check_customer_access(current_user, customer_id)
    return customer_service.get_customer(db, customer_id)


@router.patch("/{customer_id}", response_model=CustomerResponse)
def update_customer(
    customer_id: int,
    customer_data: CustomerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer_service.check_customer_access(current_user, customer_id)
    return customer_service.update_customer(db, customer_id, customer_data)


@router.delete("/{customer_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_customer(customer_id: int, db: Session = Depends(get_db)):
    customer_service.delete_customer(db, customer_id)
