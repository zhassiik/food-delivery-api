from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, func, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# customer -> orders food; owner -> manages own restaurants; courier -> delivers; admin -> everything
ROLES = ("customer", "owner", "courier", "admin")


class User(Base):
    """An account that can log in."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('customer', 'owner', 'courier', 'admin')", name="ck_users_role_valid"),
    )

    # Mapped[int] is the Python type; mapped_column(...) describes the database column.
    # Mapped[X] means NOT NULL, Mapped[Optional[X]] means the column may be NULL.
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)       # login name
    username: Mapped[str] = mapped_column(String(30), unique=True)     # public name, can also log in
    password_hash: Mapped[str] = mapped_column(String(255))            # Argon2 hash, never the password
    role: Mapped[str] = mapped_column(String(20), default="customer")
    # A disabled account cannot log in, and its old tokens stop working (403)
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())

    # One-to-one with customers (unique). Only "customer" users have a profile.
    customer_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), unique=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    customer: Mapped[Optional["Customer"]] = relationship(back_populates="user")
    # A "courier" user has one courier profile (one-to-one)
    courier: Mapped[Optional["Courier"]] = relationship(back_populates="user")
    # An "owner" user manages many restaurants (one-to-many)
    restaurants: Mapped[list["Restaurant"]] = relationship(back_populates="owner")

    @property
    def courier_id(self):
        return self.courier.id if self.courier else None
