from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models import User
from app.schemas.order import (
    AssignCourier,
    OrderCreate,
    OrderResponse,
    OrderStatus,
    OrderStatusHistoryResponse,
    OrderStatusUpdate,
)
from app.services import order_service

# Every order endpoint needs a login.
# Customers work only with their own orders; admins can work with all orders.
router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post("", response_model=OrderResponse, status_code=201)
def create_order(order_data: OrderCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # All checks and the total price calculation are in order_service
    return order_service.create_order(db, order_data, current_user)


@router.get("", response_model=List[OrderResponse])
def list_orders(
    status: Optional[OrderStatus] = None,
    customer_id: Optional[int] = None,
    restaurant_id: Optional[int] = None,
    courier_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List orders. Optional filters: ?status=pending&customer_id=1&restaurant_id=1&courier_id=1

    A customer always sees only their own orders.
    """
    if current_user.role != "admin":
        customer_id = current_user.customer_id
    return order_service.get_orders(db, status, customer_id, restaurant_id, courier_id)


@router.get("/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    order = order_service.get_order(db, order_id)
    order_service.check_order_access(order, current_user)
    return order


@router.patch("/{order_id}/status", response_model=OrderResponse)
def update_order_status(
    order_id: int,
    status_data: OrderStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Admins can make any allowed change. Customers can only cancel their own order."""
    return order_service.change_order_status(db, order_id, status_data.status, current_user)


@router.patch("/{order_id}/assign-courier", response_model=OrderResponse, dependencies=[Depends(require_admin)])
def assign_courier(order_id: int, courier_data: AssignCourier, db: Session = Depends(get_db)):
    return order_service.assign_courier(db, order_id, courier_data.courier_id)


@router.get("/{order_id}/history", response_model=List[OrderStatusHistoryResponse])
def get_order_history(order_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """All status changes of the order, oldest first."""
    order = order_service.get_order(db, order_id)
    order_service.check_order_access(order, current_user)
    return order.status_history


@router.delete("/{order_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_order(order_id: int, db: Session = Depends(get_db)):
    order_service.delete_order(db, order_id)
