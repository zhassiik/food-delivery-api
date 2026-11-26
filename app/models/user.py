from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import relationship

from app.database import Base


class User(Base):
    """An account that can log in. A "customer" user is linked to one customer profile."""

    __tablename__ = "users"

    __table_args__ = (
        # Only two roles exist in this project
        CheckConstraint("role IN ('customer', 'admin')", name="ck_users_role_valid"),
    )

    id = Column(Integer, primary_key=True)

    # Login name. unique=True: two accounts cannot have the same email
    email = Column(String(255), nullable=False, unique=True)

    # A bcrypt hash like "$2b$12$...". The plain password is NEVER stored.
    password_hash = Column(String(255), nullable=False)

    role = Column(String(20), nullable=False, default="customer")

    # One-to-one with customers (unique). Empty (NULL) for admins.
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=True, unique=True)

    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    customer = relationship("Customer", back_populates="user")
