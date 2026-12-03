from decimal import Decimal
from typing import Optional

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Restaurant(Base):
    __tablename__ = "restaurants"
    __table_args__ = (
        CheckConstraint("delivery_fee >= 0", name="ck_restaurants_delivery_fee_not_negative"),
        CheckConstraint("min_order_amount >= 0", name="ck_restaurants_min_order_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    cuisine_type: Mapped[str] = mapped_column(String(50))
    address: Mapped[str] = mapped_column(String(200))
    is_open: Mapped[bool] = mapped_column(default=True)

    # Added to every order of this restaurant
    delivery_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0, server_default="0")
    # The food in one order must cost at least this much
    min_order_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0, server_default="0")

    # The "owner" user who manages this restaurant. SET NULL: the restaurant stays if the user is deleted.
    owner_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL", name="fk_restaurants_owner_id_users"), index=True
    )

    owner: Mapped[Optional["User"]] = relationship(back_populates="restaurants")

    # One restaurant has many menu items. Deleting a restaurant also deletes its menu items.
    menu_items: Mapped[list["MenuItem"]] = relationship(back_populates="restaurant", cascade="all, delete-orphan")

    # One restaurant has many orders (one-to-many)
    orders: Mapped[list["Order"]] = relationship(back_populates="restaurant")
