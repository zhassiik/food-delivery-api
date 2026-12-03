"""Registration, login, Argon2 passwords and JWT token checks."""

from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
import pytest
from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import User
from tests.conftest import bearer, login, register

ALGORITHM = settings.jwt_algorithm
SECRET_KEY = settings.secret_key


def get_user(email):
    db = SessionLocal()
    user = db.scalar(select(User).where(User.email == email))
    db.close()
    return user


# ---------- registration ----------

def test_register_success(client):
    response = register(client, "maria@test.com", "+1-555-0001")
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "maria@test.com"
    assert data["username"] == "maria"
    assert data["role"] == "customer"
    assert data["is_active"] is True
    assert data["customer_id"] is not None
    assert "password" not in data and "password_hash" not in data


def test_register_creates_customer_profile(client, admin_headers):
    user = register(client, "maria@test.com", "+1-555-0001", name="Maria Lopez").json()
    customer = client.get(f"/customers/{user['customer_id']}", headers=admin_headers).json()
    assert customer["name"] == "Maria Lopez"


def test_password_is_stored_as_argon2_hash(client):
    register(client, "maria@test.com", "+1-555-0001", password="secret-pass-1")
    user = get_user("maria@test.com")
    assert user.password_hash != "secret-pass-1"
    assert user.password_hash.startswith("$argon2id$")


def test_register_duplicate_email(client):
    register(client, "maria@test.com", "+1-555-0001")
    response = register(client, "maria@test.com", "+1-555-0099", username="other")
    assert response.status_code == 409


def test_register_duplicate_email_other_case(client):
    register(client, "maria@test.com", "+1-555-0001")
    response = register(client, "MARIA@Test.com", "+1-555-0099", username="other")
    assert response.status_code == 409


def test_register_duplicate_username(client):
    register(client, "maria@test.com", "+1-555-0001", username="maria")
    response = register(client, "maria2@test.com", "+1-555-0002", username="Maria")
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
        {"username": "ab"},          # too short
        {"username": "bad name!"},   # only letters, digits and _
        {"name": "   "},
        {"phone": ""},
    ],
)
def test_register_invalid_data(client, changes):
    body = {"email": "a@test.com", "username": "user_a", "password": "password123", "name": "A",
            "phone": "123", "address": "x"}
    body.update(changes)
    assert client.post("/auth/register", json=body).status_code == 422


def test_register_cannot_choose_role(client):
    body = {"email": "a@test.com", "username": "user_a", "password": "password123", "name": "A",
            "phone": "123", "address": "x", "role": "admin"}
    response = client.post("/auth/register", json=body)
    assert response.status_code == 201
    assert response.json()["role"] == "customer"


# ---------- login ----------

def test_login_with_email(client):
    register(client, "maria@test.com", "+1-555-0001", password="password123")
    response = login(client, "maria@test.com", "password123")
    assert response.status_code == 200
    data = response.json()
    assert data["token_type"] == "bearer"
    payload = jwt.decode(data["access_token"], SECRET_KEY, algorithms=[ALGORITHM])
    assert set(payload) == {"sub", "iat", "exp"}  # no role and no personal data in the token


def test_login_with_username(client):
    register(client, "maria@test.com", "+1-555-0001", password="password123")
    assert login(client, "maria", "password123").status_code == 200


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


def test_old_bcrypt_hash_still_works_and_is_upgraded(client, maria):
    # Simulate an account created by the previous version (bcrypt)
    db = SessionLocal()
    user = db.scalar(select(User).where(User.email == "maria@test.com"))
    user.password_hash = bcrypt.hashpw(b"old-password-1", bcrypt.gensalt()).decode()
    db.commit()
    db.close()

    assert login(client, "maria@test.com", "old-password-1").status_code == 200
    assert get_user("maria@test.com").password_hash.startswith("$argon2id$")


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
    fake = jwt.encode({"sub": "1"}, "another-secret-key-that-is-long-enough-for-hs256", algorithm=ALGORITHM)
    assert client.get("/auth/me", headers=bearer(fake)).status_code == 401


def test_me_with_expired_token(client, maria):
    expired = jwt.encode(
        {"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)}, SECRET_KEY, algorithm=ALGORITHM
    )
    response = client.get("/auth/me", headers=bearer(expired))
    assert response.status_code == 401
    assert response.json()["detail"] == "Token has expired"


def test_token_of_deleted_user_stops_working(client, admin_headers, maria):
    headers, customer_id = maria
    assert client.delete(f"/customers/{customer_id}", headers=admin_headers).status_code == 204
    assert client.get("/auth/me", headers=headers).status_code == 401


# ---------- disabled accounts and password change ----------

def test_disabled_account_is_blocked(client, admin_headers, maria):
    headers, _ = maria
    user_id = client.get("/auth/me", headers=headers).json()["id"]
    assert client.patch(f"/users/{user_id}", json={"is_active": False}, headers=admin_headers).status_code == 200

    # the old token stops working, and a new login is refused
    assert client.get("/auth/me", headers=headers).status_code == 403
    assert login(client, "maria@test.com", "password123").status_code == 403

    client.patch(f"/users/{user_id}", json={"is_active": True}, headers=admin_headers)
    assert client.get("/auth/me", headers=headers).status_code == 200


def test_admin_cannot_disable_themselves(client, admin_headers):
    admin_id = client.get("/auth/me", headers=admin_headers).json()["id"]
    assert client.patch(f"/users/{admin_id}", json={"is_active": False}, headers=admin_headers).status_code == 409


def test_change_password(client, maria):
    headers, _ = maria
    url = "/auth/me/password"
    wrong = {"current_password": "nope-nope", "new_password": "new-password-1"}
    assert client.patch(url, json=wrong, headers=headers).status_code == 400
    good = {"current_password": "password123", "new_password": "new-password-1"}
    assert client.patch(url, json=good, headers=headers).status_code == 204
    assert login(client, "maria@test.com", "password123").status_code == 401
    assert login(client, "maria@test.com", "new-password-1").status_code == 200
