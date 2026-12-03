from fastapi import APIRouter, Depends

from app.database import SessionDep
from app.dependencies import CurrentUser, require_admin
from app.schemas.customer import CustomerCreate, CustomerResponse, CustomerUpdate
from app.services import customer_service

# Customers normally sign up with POST /auth/register.
# Admins manage all customers; a customer can only see and change their own profile.
router = APIRouter(prefix="/customers", tags=["Customers"])


@router.post("", response_model=CustomerResponse, status_code=201, dependencies=[Depends(require_admin)])
def create_customer(data: CustomerCreate, db: SessionDep):
    return customer_service.create_customer(db, data)


@router.get("", response_model=list[CustomerResponse], dependencies=[Depends(require_admin)])
def list_customers(db: SessionDep):
    return customer_service.list_customers(db)


@router.get("/{customer_id}", response_model=CustomerResponse)
def get_customer(customer_id: int, db: SessionDep, current_user: CurrentUser):
    customer_service.check_customer_access(current_user, customer_id)
    return customer_service.get_customer(db, customer_id)


@router.patch("/{customer_id}", response_model=CustomerResponse)
def update_customer(customer_id: int, data: CustomerUpdate, db: SessionDep, current_user: CurrentUser):
    customer_service.check_customer_access(current_user, customer_id)
    return customer_service.update_customer(db, customer_id, data)


@router.delete("/{customer_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_customer(customer_id: int, db: SessionDep):
    customer_service.delete_customer(db, customer_id)
