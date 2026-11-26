from sqlalchemy import Boolean, Column, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base


class Courier(Base):
    __tablename__ = "couriers"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)

    # Two couriers cannot have the same phone number
    phone = Column(String(20), nullable=False, unique=True)

    # Is the courier working today? (A busy courier is one with an active order.)
    is_available = Column(Boolean, nullable=False, default=True)

    # One courier delivers many orders over time (one-to-many)
    orders = relationship("Order", back_populates="courier")
