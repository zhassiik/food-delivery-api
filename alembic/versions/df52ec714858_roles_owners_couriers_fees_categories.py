"""roles (owner, courier), usernames, active flag, delivery fees, menu categories, status audit

Revision ID: df52ec714858
Revises: c39156fdc671
Create Date: 2026-12-03

Generated with "alembic revision --autogenerate", then reviewed and completed by hand:
- existing users get a username before the column becomes NOT NULL
- unique constraints get names, so downgrade() can drop them
- CHECK constraints are written by hand (autogenerate does not compare them)
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "df52ec714858"
down_revision: Union[str, Sequence[str], None] = "c39156fdc671"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ---------- users: username, is_active, two new roles ----------
    op.add_column("users", sa.Column("username", sa.String(length=30), nullable=True))
    # Existing accounts: the part of the email before "@" + "_" + id, e.g. "alex_2" (always unique)
    op.execute(
        "UPDATE users SET username = "
        "left(regexp_replace(split_part(email, '@', 1), '[^a-zA-Z0-9_]', '_', 'g'), 20) || '_' || id"
    )
    op.alter_column("users", "username", nullable=False)
    op.create_unique_constraint("uq_users_username", "users", ["username"])
    op.add_column("users", sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False))

    op.drop_constraint("ck_users_role_valid", "users", type_="check")
    op.create_check_constraint("ck_users_role_valid", "users", "role IN ('customer', 'owner', 'courier', 'admin')")

    # ---------- restaurants: owner, delivery fee, minimum order ----------
    op.add_column("restaurants", sa.Column("owner_id", sa.Integer(), nullable=True))
    op.create_index("ix_restaurants_owner_id", "restaurants", ["owner_id"], unique=False)
    op.create_foreign_key(
        "fk_restaurants_owner_id_users", "restaurants", "users", ["owner_id"], ["id"], ondelete="SET NULL"
    )
    op.add_column(
        "restaurants",
        sa.Column("delivery_fee", sa.Numeric(precision=10, scale=2), server_default="0", nullable=False),
    )
    op.add_column(
        "restaurants",
        sa.Column("min_order_amount", sa.Numeric(precision=10, scale=2), server_default="0", nullable=False),
    )
    op.create_check_constraint("ck_restaurants_delivery_fee_not_negative", "restaurants", "delivery_fee >= 0")
    op.create_check_constraint("ck_restaurants_min_order_not_negative", "restaurants", "min_order_amount >= 0")

    # ---------- menu items: category ----------
    op.add_column("menu_items", sa.Column("category", sa.String(length=50), server_default="Main", nullable=False))

    # ---------- couriers: login account (one-to-one) ----------
    op.add_column("couriers", sa.Column("user_id", sa.Integer(), nullable=True))
    op.create_unique_constraint("uq_couriers_user_id", "couriers", ["user_id"])
    op.create_foreign_key(
        "fk_couriers_user_id_users", "couriers", "users", ["user_id"], ["id"], ondelete="SET NULL"
    )

    # ---------- orders: delivery fee at the moment of ordering ----------
    op.add_column(
        "orders",
        sa.Column("delivery_fee", sa.Numeric(precision=10, scale=2), server_default="0", nullable=False),
    )

    # ---------- status history: who made the change ----------
    op.add_column("order_status_history", sa.Column("changed_by_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_order_status_history_changed_by_id_users",
        "order_status_history", "users", ["changed_by_id"], ["id"], ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_order_status_history_changed_by_id_users", "order_status_history", type_="foreignkey")
    op.drop_column("order_status_history", "changed_by_id")

    op.drop_column("orders", "delivery_fee")

    op.drop_constraint("fk_couriers_user_id_users", "couriers", type_="foreignkey")
    op.drop_constraint("uq_couriers_user_id", "couriers", type_="unique")
    op.drop_column("couriers", "user_id")

    op.drop_column("menu_items", "category")

    op.drop_constraint("ck_restaurants_min_order_not_negative", "restaurants", type_="check")
    op.drop_constraint("ck_restaurants_delivery_fee_not_negative", "restaurants", type_="check")
    op.drop_column("restaurants", "min_order_amount")
    op.drop_column("restaurants", "delivery_fee")
    op.drop_constraint("fk_restaurants_owner_id_users", "restaurants", type_="foreignkey")
    op.drop_index("ix_restaurants_owner_id", table_name="restaurants")
    op.drop_column("restaurants", "owner_id")

    # Owners and couriers cannot exist in the old schema: turn them into customers without a profile
    op.execute("UPDATE users SET role = 'customer' WHERE role IN ('owner', 'courier')")
    op.drop_constraint("ck_users_role_valid", "users", type_="check")
    op.create_check_constraint("ck_users_role_valid", "users", "role IN ('customer', 'admin')")
    op.drop_column("users", "is_active")
    op.drop_constraint("uq_users_username", "users", type_="unique")
    op.drop_column("users", "username")
