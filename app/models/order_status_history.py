from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class OrderStatusHistory(Base):
    """One status change of an order: from which status, to which status, when, and by whom."""

    __tablename__ = "order_status_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    old_status: Mapped[Optional[str]] = mapped_column(String(20))  # None for the first record
    new_status: Mapped[str] = mapped_column(String(20))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # Who made the change (an audit trail). SET NULL keeps the history if the user is deleted.
    changed_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL", name="fk_order_status_history_changed_by_id_users")
    )

    order: Mapped["Order"] = relationship(back_populates="status_history")
    changed_by: Mapped[Optional["User"]] = relationship()

    @property
    def changed_by_username(self):
        return self.changed_by.username if self.changed_by else None

    @property
    def changed_by_role(self):
        return self.changed_by.role if self.changed_by else None
