from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        # Only these six values are allowed in the status column
        CheckConstraint(
            "status IN ('pending', 'confirmed', 'preparing', 'delivering', 'delivered', 'cancelled')",
            name="ck_orders_status_valid",
        ),
        CheckConstraint("total_price >= 0", name="ck_orders_total_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # RESTRICT: the database refuses to delete a customer/restaurant/courier that still has orders
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id", ondelete="RESTRICT"), index=True)
    restaurant_id: Mapped[int] = mapped_column(ForeignKey("restaurants.id", ondelete="RESTRICT"), index=True)
    # Empty (NULL) until a courier takes the order
    courier_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("couriers.id", ondelete="RESTRICT", name="fk_orders_courier_id_couriers"), index=True
    )
    # total_price = price of the food + delivery_fee
    total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    # The restaurant's delivery fee at the moment of ordering
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0, server_default="0")
    delivery_address: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default="pending")
    # Filled in automatically by PostgreSQL when the order is inserted
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    customer: Mapped["Customer"] = relationship(back_populates="orders")
    restaurant: Mapped["Restaurant"] = relationship(back_populates="orders")
    courier: Mapped[Optional["Courier"]] = relationship(back_populates="orders")

    # One order has many order items (one-to-many). lazy="selectin" loads them together with the order.
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin"
    )
    # One order has many status changes (one-to-many), oldest first
    status_history: Mapped[list["OrderStatusHistory"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderStatusHistory.id"
    )
    # One order has at most one review (one-to-one)
    review: Mapped[Optional["Review"]] = relationship(back_populates="order", cascade="all, delete-orphan")

    # Read-only values for the API response, so the frontend does not need extra requests
    @property
    def items_total(self):
        return self.total_price - self.delivery_fee

    @property
    def restaurant_name(self):
        return self.restaurant.name

    @property
    def customer_name(self):
        return self.customer.name

    @property
    def courier_name(self):
        return self.courier.name if self.courier else None

    @property
    def has_review(self):
        return self.review is not None


class OrderItem(Base):
    """One line of an order: which menu item, how many, and the price at the moment of ordering."""

    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("quantity >= 1", name="ck_order_items_quantity_min_1"),
        CheckConstraint("unit_price > 0", name="ck_order_items_unit_price_positive"),
        # The same menu item cannot appear twice in one order
        UniqueConstraint("order_id", "menu_item_id", name="uq_order_items_order_menu_item"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    # SET NULL: if the menu item is deleted later, the old order keeps its name and price
    menu_item_id: Mapped[Optional[int]] = mapped_column(ForeignKey("menu_items.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(100))
    quantity: Mapped[int]
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    subtotal: Mapped[Decimal] = mapped_column(Numeric(10, 2))

    order: Mapped["Order"] = relationship(back_populates="items")
