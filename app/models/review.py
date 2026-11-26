from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import relationship

from app.database import Base


class Review(Base):
    """A customer's review of one delivered order."""

    __tablename__ = "reviews"

    __table_args__ = (
        # Rating must be from 1 to 5 stars
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_reviews_rating_1_to_5"),
    )

    id = Column(Integer, primary_key=True)

    # unique=True makes this a ONE-TO-ONE relationship: one order has at most one review
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, unique=True)

    rating = Column(Integer, nullable=False)
    comment = Column(String(500), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    order = relationship("Order", back_populates="review")
