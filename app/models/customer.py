from typing import Optional

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Customer(Base):
    """The delivery profile of a customer: name, phone and default address."""

    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20), unique=True)  # two customers cannot share a phone
    address: Mapped[str] = mapped_column(String(200))

    # One customer has many orders (one-to-many)
    orders: Mapped[list["Order"]] = relationship(back_populates="customer")

    # The login account of this customer (one-to-one). Deleting the customer deletes the account too.
    user: Mapped[Optional["User"]] = relationship(back_populates="customer", cascade="all, delete-orphan")
