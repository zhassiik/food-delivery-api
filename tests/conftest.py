"""
Test setup.

The tests use a SEPARATE database (TEST_DATABASE_URL in .env), because every test
deletes all tables and creates them again. Create it once:  createdb food_delivery_test
"""

import os

from dotenv import load_dotenv

load_dotenv()

TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")
if not TEST_DATABASE_URL:
    raise RuntimeError("TEST_DATABASE_URL is not set in .env")
if TEST_DATABASE_URL == os.getenv("DATABASE_URL"):
    raise RuntimeError("TEST_DATABASE_URL must be different from DATABASE_URL: tests delete all data!")

# Must happen BEFORE the app is imported, so the app connects to the test database
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import hash_password  # noqa: E402

ADMIN_EMAIL = "admin@test.com"
ADMIN_PASSWORD = "admin-password-1"


@pytest.fixture(autouse=True)
def clean_database():
    """Every test starts with empty tables."""
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


@pytest.fixture
def client():
    return TestClient(app)


# ---------- helpers ----------

def register(client, email, phone, password="password123", name="Test User", address="1 Test Street", username=None):
    username = username or email.split("@")[0].replace(".", "_")
    return client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": password, "name": name, "phone": phone,
              "address": address},
    )


def login(client, email, password):
    # /auth/login is an OAuth2 form: the email (or username) goes into the "username" field
    return client.post("/auth/login", data={"username": email, "password": password})


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def make_customer(client, email, phone, password="password123"):
    """Register + log in. Returns (headers, customer_id)."""
    user = register(client, email, phone, password).json()
    token = login(client, email, password).json()["access_token"]
    return bearer(token), user["customer_id"]


def make_staff(client, admin_headers, role, email, **extra):
    """The admin creates an owner / courier / admin account, then it logs in. Returns (headers, user)."""
    body = {"email": email, "username": email.split("@")[0], "password": "password123", "role": role, **extra}
    response = client.post("/users", json=body, headers=admin_headers)
    assert response.status_code == 201, response.text
    token = login(client, email, "password123").json()["access_token"]
    return bearer(token), response.json()


# ---------- fixtures with ready users ----------

@pytest.fixture
def admin_headers(client):
    # Admins cannot register through the API, so the test creates one directly in the database
    db = SessionLocal()
    db.add(User(email=ADMIN_EMAIL, username="admin", password_hash=hash_password(ADMIN_PASSWORD), role="admin"))
    db.commit()
    db.close()
    token = login(client, ADMIN_EMAIL, ADMIN_PASSWORD).json()["access_token"]
    return bearer(token)


@pytest.fixture
def maria(client):
    return make_customer(client, "maria@test.com", "+1-555-0001")


@pytest.fixture
def john(client):
    return make_customer(client, "john@test.com", "+1-555-0002")


@pytest.fixture
def owner(client, admin_headers):
    """A restaurant owner. Returns (headers, user)."""
    return make_staff(client, admin_headers, "owner", "owner@test.com")


@pytest.fixture
def courier(client, admin_headers):
    """A courier with an account, already on shift. Returns (headers, user)."""
    headers, user = make_staff(client, admin_headers, "courier", "courier@test.com", name="Daniyar", phone="+7-701-1")
    assert client.patch("/couriers/me", json={"is_available": True}, headers=headers).status_code == 200
    return headers, user


@pytest.fixture
def menu(client, admin_headers, owner):
    """An open restaurant of the "owner" fixture with two menu items. Returns (restaurant_id, [item ids])."""
    _, owner_user = owner
    restaurant = client.post(
        "/restaurants",
        json={"name": "Burger House", "cuisine_type": "American", "address": "25 Oak Avenue",
              "delivery_fee": 1.0, "owner_id": owner_user["id"]},
        headers=admin_headers,
    ).json()
    item_ids = []
    for name, price in [("Cheeseburger", 6.5), ("French Fries", 2.5)]:
        item = client.post(
            f"/restaurants/{restaurant['id']}/menu-items",
            json={"name": name, "price": price},
            headers=admin_headers,
        ).json()
        item_ids.append(item["id"])
    return restaurant["id"], item_ids


def place_order(client, headers, menu, **extra):
    restaurant_id, item_ids = menu
    body = {"restaurant_id": restaurant_id, "items": [{"menu_item_id": item_ids[0], "quantity": 2}], **extra}
    return client.post("/orders", json=body, headers=headers)


def set_status(client, order_id, status, headers):
    return client.patch(f"/orders/{order_id}/status", json={"status": status}, headers=headers)


def deliver(client, order_id, owner_headers, courier_headers):
    """The full happy path: owner confirms, courier takes the order, owner prepares, courier delivers."""
    assert set_status(client, order_id, "confirmed", owner_headers).status_code == 200
    assert client.put(f"/orders/{order_id}/courier", json={}, headers=courier_headers).status_code == 200
    assert set_status(client, order_id, "preparing", owner_headers).status_code == 200
    assert set_status(client, order_id, "delivering", courier_headers).status_code == 200
    assert set_status(client, order_id, "delivered", courier_headers).status_code == 200
