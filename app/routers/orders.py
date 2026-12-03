from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Query

from app.database import SessionDep
from app.dependencies import CourierUser, CurrentUser, require_admin
from app.schemas.order import (
    CourierAssignment,
    OrderCreate,
    OrderResponse,
    OrderStatus,
    OrderStatusHistoryResponse,
    OrderStatusUpdate,
)
from app.services import order_service

# Every order endpoint needs a login. What a user can see and do depends on the role
# (customer / owner / courier / admin) and on ownership: see order_service.py.
router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post("", response_model=OrderResponse, status_code=201)
def create_order(data: OrderCreate, db: SessionDep, current_user: CurrentUser):
    """Customers order for themselves. The server calculates the total and the delivery fee."""
    return order_service.create_order(db, data, current_user)


@router.get("", response_model=list[OrderResponse])
def list_orders(
    db: SessionDep,
    current_user: CurrentUser,
    status: Optional[OrderStatus] = None,
    customer_id: Optional[int] = None,
    restaurant_id: Optional[int] = None,
    courier_id: Optional[int] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Orders visible to you, newest first.

    customer: own orders | owner: orders of own restaurants | courier: own deliveries | admin: all
    """
    return order_service.get_orders(db, current_user, status, customer_id, restaurant_id, courier_id, limit, offset)


@router.get("/available", response_model=list[OrderResponse])
def list_available_orders(db: SessionDep, current_user: CourierUser):
    """For couriers: orders that are confirmed or preparing and have no courier yet."""
    return order_service.get_available_orders(db, current_user)


@router.get("/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, db: SessionDep, current_user: CurrentUser):
    order = order_service.get_order(db, order_id)
    order_service.check_order_access(order, current_user)
    return order


@router.patch("/{order_id}/status", response_model=OrderResponse)
def update_order_status(order_id: int, data: OrderStatusUpdate, db: SessionDep, current_user: CurrentUser):
    """customer: cancel | owner: confirm, prepare, cancel | courier: delivering, delivered | admin: any allowed step"""
    return order_service.change_order_status(db, order_id, data.status, current_user)


@router.put("/{order_id}/courier", response_model=OrderResponse)
def assign_courier(order_id: int, data: CourierAssignment, db: SessionDep, current_user: CurrentUser):
    """Admin: assign any courier (courier_id). Courier: take the order yourself (empty body {})."""
    return order_service.assign_courier(db, order_id, data.courier_id, current_user)


@router.get("/{order_id}/history", response_model=list[OrderStatusHistoryResponse])
def get_order_history(order_id: int, db: SessionDep, current_user: CurrentUser):
    """All status changes of the order, oldest first, with who made each change."""
    order = order_service.get_order(db, order_id)
    order_service.check_order_access(order, current_user)
    return order.status_history


@router.delete("/{order_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_order(order_id: int, db: SessionDep):
    order_service.delete_order(db, order_id)
