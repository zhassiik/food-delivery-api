from typing import Optional

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Courier(Base):
    __tablename__ = "couriers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20), unique=True)  # two couriers cannot share a phone

    # Is the courier on shift now? (A busy courier is one with an active order.)
    is_available: Mapped[bool] = mapped_column(default=True)

    # The login account of this courier (one-to-one, unique). Empty for couriers without an account.
    user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL", name="fk_couriers_user_id_users"), unique=True
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="courier")

    # One courier delivers many orders over time (one-to-many)
    orders: Mapped[list["Order"]] = relationship(back_populates="courier")
