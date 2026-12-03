from datetime import datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class OrderStatus(str, Enum):
    """All possible statuses of an order."""

    pending = "pending"
    confirmed = "confirmed"
    preparing = "preparing"
    delivering = "delivering"
    delivered = "delivered"
    cancelled = "cancelled"


class OrderItemCreate(BaseModel):
    """One line of a new order: which menu item and how many."""

    menu_item_id: int = Field(examples=[1])
    quantity: int = Field(ge=1, le=100, examples=[2])  # at least 1


class OrderCreate(BaseModel):
    """Data the client sends to create an order.

    total_price and status are NOT accepted from the client:
    the server calculates the total and always starts with "pending".
    extra="forbid" returns 422 if the client sends unknown fields like total_price.
    """

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    # Customers can leave it out (their own id is used). Admins must send it.
    customer_id: Optional[int] = Field(default=None, examples=[1])
    restaurant_id: int = Field(examples=[1])
    items: List[OrderItemCreate] = Field(min_length=1)  # an order cannot be empty
    delivery_address: Optional[str] = Field(default=None, min_length=1, max_length=200)


class OrderStatusUpdate(BaseModel):
    """Body for PATCH /orders/{order_id}/status."""

    status: OrderStatus


class CourierAssignment(BaseModel):
    """Body for PUT /orders/{order_id}/courier.

    Admin: courier_id is required. Courier: leave it empty to take the order yourself.
    """

    courier_id: Optional[int] = Field(default=None, examples=[1])


class OrderStatusHistoryResponse(BaseModel):
    """One status change of an order."""

    model_config = ConfigDict(from_attributes=True)

    old_status: Optional[OrderStatus]  # None for the first record (order created)
    new_status: OrderStatus
    changed_at: datetime
    changed_by_username: Optional[str]
    changed_by_role: Optional[str]


class OrderItemResponse(BaseModel):
    """One line of an order, with the price saved at the moment of ordering."""

    model_config = ConfigDict(from_attributes=True)

    # None if the menu item was deleted later (the name and price are still kept)
    menu_item_id: Optional[int]
    name: str
    quantity: int
    unit_price: float
    subtotal: float


class OrderResponse(BaseModel):
    """Data the API returns for an order."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    customer_id: int
    customer_name: str
    restaurant_id: int
    restaurant_name: str
    courier_id: Optional[int]  # None until a courier is assigned
    courier_name: Optional[str]
    items: List[OrderItemResponse]
    items_total: float         # price of the food
    delivery_fee: float
    total_price: float         # items_total + delivery_fee
    delivery_address: str
    status: OrderStatus
    has_review: bool
    created_at: datetime
