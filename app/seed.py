"""
Create the first administrator account.

Run after "alembic upgrade head":
    python -m app.seed

Restaurants, menus, couriers and other accounts are NOT created here: they live only in the
database and are added through the site (admin and owner pages) or the API.

Admins cannot register through the API (sign up always creates a customer), so the first
admin has to be created here:
    admin@fooddelivery.com / ADMIN_PASSWORD from .env (default admin12345)

If the account already exists nothing is changed, so running it again is safe.
"""

from sqlalchemy import or_, select

from app.config import settings
from app.database import SessionLocal
from app.models import User
from app.security import hash_password

ADMIN_EMAIL = "admin@fooddelivery.com"
ADMIN_USERNAME = "admin"


def create_admin(db):
    exists = db.scalar(select(User).where(or_(User.email == ADMIN_EMAIL, User.username == ADMIN_USERNAME)))
    if exists is not None:
        print("Admin account already exists, nothing to do")
        return
    db.add(User(email=ADMIN_EMAIL, username=ADMIN_USERNAME,
                password_hash=hash_password(settings.admin_password), role="admin"))
    db.commit()
    print(f"Admin account added: {ADMIN_EMAIL}")


def seed():
    db = SessionLocal()
    try:
        create_admin(db)
    finally:
        db.close()


if __name__ == "__main__":
    seed()
