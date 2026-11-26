"""Registration, login, and JWT token checks."""

from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.database import SessionLocal
from app.models import User
from app.security import ALGORITHM, SECRET_KEY, verify_password
from tests.conftest import bearer, login, register


# ---------- registration ----------

def test_register_success(client):
    response = register(client, "maria@test.com", "+1-555-0001")
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "maria@test.com"
    assert data["role"] == "customer"
    assert data["customer_id"] is not None
    assert "password" not in data and "password_hash" not in data


def test_register_creates_customer_profile(client, admin_headers):
    user = register(client, "maria@test.com", "+1-555-0001", name="Maria Lopez").json()
    customer = client.get(f"/customers/{user['customer_id']}", headers=admin_headers).json()
    assert customer["name"] == "Maria Lopez"


def test_password_is_stored_as_hash(client):
    register(client, "maria@test.com", "+1-555-0001", password="secret-pass-1")
    db = SessionLocal()
    user = db.query(User).filter(User.email == "maria@test.com").one()
    db.close()
    assert user.password_hash != "secret-pass-1"
    assert user.password_hash.startswith("$2b$")  # bcrypt
    assert verify_password("secret-pass-1", user.password_hash)


def test_register_duplicate_email(client):
    register(client, "maria@test.com", "+1-555-0001")
    response = register(client, "maria@test.com", "+1-555-0099")
    assert response.status_code == 409


def test_register_duplicate_email_other_case(client):
    register(client, "maria@test.com", "+1-555-0001")
    response = register(client, "  MARIA@Test.com ", "+1-555-0099")
    assert response.status_code == 409


def test_register_duplicate_phone(client):
    register(client, "maria@test.com", "+1-555-0001")
    response = register(client, "other@test.com", "+1-555-0001")
    assert response.status_code == 409


@pytest.mark.parametrize(
    "changes",
    [
        {"email": "not-an-email"},
        {"password": "short"},
        {"password": "ы" * 40},  # 80 bytes: too long for bcrypt
        {"name": "   "},
        {"phone": ""},
    ],
)
def test_register_invalid_data(client, changes):
    body = {"email": "a@test.com", "password": "password123", "name": "A", "phone": "1", "address": "x"}
    body.update(changes)
    assert client.post("/auth/register", json=body).status_code == 422


def test_register_cannot_choose_admin_role(client):
    body = {"email": "a@test.com", "password": "password123", "name": "A", "phone": "1", "address": "x",
            "role": "admin"}
    response = client.post("/auth/register", json=body)
    assert response.status_code == 201
    assert response.json()["role"] == "customer"


# ---------- login ----------

def test_login_success(client):
    register(client, "maria@test.com", "+1-555-0001", password="password123")
    response = login(client, "maria@test.com", "password123")
    assert response.status_code == 200
    data = response.json()
    assert data["token_type"] == "bearer"
    payload = jwt.decode(data["access_token"], SECRET_KEY, algorithms=[ALGORITHM])
    assert payload["role"] == "customer"
    assert "exp" in payload


def test_login_wrong_password(client):
    register(client, "maria@test.com", "+1-555-0001", password="password123")
    response = login(client, "maria@test.com", "wrong-password")
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"


def test_login_unknown_email(client):
    response = login(client, "nobody@test.com", "password123")
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"


def test_login_missing_fields(client):
    assert client.post("/auth/login", data={"username": "maria@test.com"}).status_code == 422


# ---------- token checks on a protected endpoint ----------

def test_me_with_valid_token(client, maria):
    headers, customer_id = maria
    response = client.get("/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["customer_id"] == customer_id


def test_me_without_token(client):
    response = client.get("/auth/me")
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_me_with_garbage_token(client):
    assert client.get("/auth/me", headers=bearer("not.a.token")).status_code == 401


def test_me_with_token_signed_by_another_key(client, maria):
    fake = jwt.encode({"sub": "1", "role": "admin"}, "another-secret-key-that-is-long-enough-for-hs256", algorithm=ALGORITHM)
    assert client.get("/auth/me", headers=bearer(fake)).status_code == 401


def test_me_with_expired_token(client, maria):
    expired = jwt.encode(
        {"sub": "1", "role": "customer", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    response = client.get("/auth/me", headers=bearer(expired))
    assert response.status_code == 401
    assert response.json()["detail"] == "Token has expired"


def test_token_of_deleted_user_stops_working(client, admin_headers, maria):
    headers, customer_id = maria
    assert client.delete(f"/customers/{customer_id}", headers=admin_headers).status_code == 204
    assert client.get("/auth/me", headers=headers).status_code == 401
