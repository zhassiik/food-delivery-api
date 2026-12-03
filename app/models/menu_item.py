from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class MenuItem(Base):
    __tablename__ = "menu_items"
    __table_args__ = (
        # The database itself also refuses a price of 0 or less
        CheckConstraint("price > 0", name="ck_menu_items_price_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Foreign key: every menu item belongs to one restaurant
    restaurant_id: Mapped[int] = mapped_column(ForeignKey("restaurants.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(String(300), default="")
    # Menu section, e.g. "Pizza", "Drinks", "Desserts"
    category: Mapped[str] = mapped_column(String(50), default="Main", server_default="Main")
    # Numeric(10, 2) stores money exactly, e.g. 8.50 (float could give 8.4999...)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    is_available: Mapped[bool] = mapped_column(default=True)

    restaurant: Mapped["Restaurant"] = relationship(back_populates="menu_items")
