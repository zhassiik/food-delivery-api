# Food Delivery Service API

A REST API for a food delivery service, built with **FastAPI**, **PostgreSQL** and **SQLAlchemy**.
Restaurants publish menus, customers place orders, and orders move through a
delivery process (`pending → confirmed → preparing → delivering → delivered`).

- **Assignment 5:** REST API with in-memory storage.
- **Assignment 6 (this version):** the in-memory dictionaries are replaced by a **PostgreSQL** database.
  Tables and relationships are defined with **SQLAlchemy** models, and the schema is created by **Alembic** migrations.
  Data now stays saved after the server restarts.
- **Extension:** couriers (assigned to orders), reviews (one per delivered order, with restaurant ratings)
  and an order status history. Added with a second Alembic migration, without losing existing data.
- **Assignment 7:** authentication and authorization with **JWT**. Users register and log in,
  passwords are stored as **bcrypt** hashes, and every endpoint checks the user's **role** (admin / customer)
  and **ownership** (a customer works only with their own profile and orders). Covered by **pytest** tests.

## Team members

| Name | Student ID | Role |
|------|-----------|------|
| Zhassulan Talipbay | 250107072 | Restaurants, menu items, database setup |
| Alibek Yesay | 250107048 | Customers, orders, order service, migrations |

## Technologies

- Python 3.9+
- FastAPI: web framework and Swagger UI
- Pydantic v2: request and response validation
- PostgreSQL: database
- SQLAlchemy 2.0: ORM (Python classes ↔ database tables)
- Alembic: database migrations
- psycopg2: PostgreSQL driver
- python-dotenv: reads settings from the `.env` file
- PyJWT: creates and checks JWT access tokens
- bcrypt: password hashing
- pytest + httpx: automated tests
- Uvicorn: development server

## Project structure

```
food-delivery-api/
├── app/
│   ├── main.py                 # creates the FastAPI app and connects routers
│   ├── database.py             # engine, session, Base, get_db() dependency
│   ├── seed.py                 # optional sample data and accounts (python -m app.seed)
│   ├── security.py             # password hashing, create/check JWT tokens
│   ├── dependencies.py         # get_current_user, require_admin
│   ├── models/                 # SQLAlchemy models = database tables
│   │   ├── restaurant.py
│   │   ├── menu_item.py
│   │   ├── customer.py
│   │   ├── courier.py
│   │   ├── order.py            # Order and OrderItem
│   │   ├── order_status_history.py
│   │   ├── review.py
│   │   └── user.py
│   ├── schemas/                # Pydantic models (Create / Update / Response)
│   │   ├── restaurant.py
│   │   ├── menu_item.py
│   │   ├── customer.py
│   │   ├── courier.py
│   │   ├── order.py
│   │   ├── review.py
│   │   └── user.py
│   ├── routers/                # HTTP endpoints (only receive requests, call services)
│   │   ├── auth.py
│   │   ├── restaurants.py
│   │   ├── menu_items.py
│   │   ├── customers.py
│   │   ├── couriers.py
│   │   ├── orders.py
│   │   └── reviews.py
│   └── services/               # business logic + database operations
│       ├── auth_service.py
│       ├── restaurant_service.py
│       ├── menu_item_service.py
│       ├── customer_service.py
│       ├── courier_service.py
│       ├── order_service.py
│       └── review_service.py
├── alembic/
│   ├── env.py                  # reads DATABASE_URL, uses our models
│   └── versions/               # migration files
├── tests/                      # pytest tests (use a separate test database)
│   ├── conftest.py
│   ├── test_auth.py
│   └── test_permissions.py
├── alembic.ini
├── .env.example                # example database settings
├── requirements.txt
└── README.md
```

**Layers:** `routers` (HTTP) → `schemas` (validation) → `services` (business rules) → `models` (database tables).

## Database design

```
restaurants 1 ──< menu_items          (menu_items.restaurant_id)
restaurants 1 ──< orders              (orders.restaurant_id)
customers   1 ──< orders              (orders.customer_id)
orders      1 ──< order_items         (order_items.order_id)
menu_items  1 ──< order_items         (order_items.menu_item_id)
couriers    1 ──< orders              (orders.courier_id, empty until a courier is assigned)
orders      1 ──< order_status_history (order_status_history.order_id)
orders      1 ─── 1 reviews           (reviews.order_id is UNIQUE → one-to-one)
customers   1 ─── 1 users             (users.customer_id is UNIQUE → one-to-one, NULL for admins)
```

Seven relationships are **one-to-many**; `orders ↔ reviews` and `customers ↔ users` are **one-to-one**.

| Table | Columns | Constraints |
|-------|---------|-------------|
| `restaurants` | id, name, cuisine_type, address, is_open | PK id, all NOT NULL |
| `menu_items` | id, restaurant_id, name, description, price `NUMERIC(10,2)`, is_available | FK → restaurants (ON DELETE CASCADE), `CHECK price > 0` |
| `customers` | id, name, phone, address | `UNIQUE phone` |
| `orders` | id, customer_id, restaurant_id, total_price `NUMERIC(10,2)`, delivery_address, status, created_at | FK → customers, FK → restaurants (ON DELETE RESTRICT), `CHECK status IN (...)`, `CHECK total_price >= 0` |
| `order_items` | id, order_id, menu_item_id, name, quantity, unit_price, subtotal | FK → orders (ON DELETE CASCADE), FK → menu_items (ON DELETE SET NULL), `CHECK quantity >= 1`, `UNIQUE (order_id, menu_item_id)` |
| `couriers` | id, name, phone, is_available | `UNIQUE phone` |
| `orders.courier_id` | new nullable column | FK → couriers (ON DELETE RESTRICT) |
| `order_status_history` | id, order_id, old_status, new_status, changed_at | FK → orders (ON DELETE CASCADE) |
| `reviews` | id, order_id, rating, comment, created_at | FK → orders (ON DELETE CASCADE), `UNIQUE order_id`, `CHECK rating BETWEEN 1 AND 5` |
| `users` | id, email, password_hash, role, customer_id, created_at | `UNIQUE email`, `UNIQUE customer_id`, FK → customers (ON DELETE CASCADE), `CHECK role IN ('customer', 'admin')` |

Design decisions:
- **`NUMERIC(10,2)` for money:** stores prices exactly (a `float` can give 8.4999…).
- **`order_items` stores name and price:** an old order does not change if the menu changes later.
- **ON DELETE rules:**
  - deleting a restaurant deletes its menu items (`CASCADE`);
  - deleting an order deletes its items (`CASCADE`);
  - a customer or restaurant that still has orders cannot be deleted (`RESTRICT`);
  - deleting a menu item keeps old orders but sets their `menu_item_id` to `NULL` (`SET NULL`).
- Rules are checked twice: first in the service (clear error message for the client), then by the database itself (protection against bad data).

## Setup and run

### 1. Install PostgreSQL
- **macOS:** install [Postgres.app](https://postgresapp.com/) and click **Initialize**. User = your Mac username, no password, port 5432.
- **Windows:** install PostgreSQL from [postgresql.org/download](https://www.postgresql.org/download/). User `postgres`, with the password you choose in the installer.

### 2. Create the database
In `psql` (or pgAdmin):
```sql
CREATE DATABASE food_delivery;
```

### 3. Install Python packages
```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 4. Configure the connection
```bash
cp .env.example .env            # Windows: copy .env.example .env
```
Edit `.env`:
```
DATABASE_URL=postgresql+psycopg2://USER:PASSWORD@localhost:5432/food_delivery
SECRET_KEY=<a long random string>
ACCESS_TOKEN_EXPIRE_MINUTES=60
TEST_DATABASE_URL=postgresql+psycopg2://USER:PASSWORD@localhost:5432/food_delivery_test
```
Generate a secret key with `python -c "import secrets; print(secrets.token_hex(32))"`.
Examples: `postgresql+psycopg2://postgres:mypassword@localhost:5432/food_delivery` (Windows),
or `postgresql+psycopg2://yourmacname@localhost:5432/food_delivery` (Postgres.app, no password).
The `.env` file is in `.gitignore`, so passwords and the secret key are never pushed to GitHub.

### 5. Create the tables with Alembic
```bash
alembic upgrade head
```

### 6. (Optional) Add sample data and accounts
```bash
python -m app.seed
```
It creates two accounts for local testing: **admin** `admin@fooddelivery.com` / `admin12345`
and **customer** `alex@example.com` / `alex12345`.

### 7. Start the server
```bash
uvicorn app.main:app --reload
```
Open **http://127.0.0.1:8000/docs**.

### 8. Run the tests
Create the test database once (`CREATE DATABASE food_delivery_test;`), then:
```bash
pytest -v
```
The tests delete all data in `TEST_DATABASE_URL` before every test, so it must be a separate database.

## Migrations (Alembic)

| Command | What it does |
|---------|--------------|
| `alembic upgrade head` | Apply all migrations (create/update tables) |
| `alembic downgrade base` | Undo all migrations (drop tables) |
| `alembic current` | Show which migration the database is on |
| `alembic history` | List all migrations |
| `alembic revision --autogenerate -m "message"` | Create a new migration after changing a model |

There are two migrations:

1. `f99239699c96_create_tables.py`: creates restaurants, menu_items, customers, orders and order_items.
2. `654adad25f14_add_couriers_reviews_and_order_status_.py`: adds couriers, reviews, order_status_history
   and the `orders.courier_id` column. Existing data is kept.
3. `c39156fdc671_add_users_table.py`: adds the `users` table for authentication.

Running `alembic downgrade base` and then `alembic upgrade head` recreates the whole schema from zero.

## Endpoint summary

Access: **public** = no token, **user** = any logged-in user (customers only their own data), **admin** = admins only.

| Method | Path | Description | Success | Access |
|--------|------|-------------|---------|--------|
| POST | `/auth/register` | Create a customer account | 201 | public |
| POST | `/auth/login` | Log in (form: `username` = email, `password`), get a JWT | 200 | public |
| GET | `/auth/me` | The logged-in user | 200 | user |
| POST | `/restaurants` | Create a restaurant | 201 | admin |
| GET | `/restaurants` | List restaurants (`?cuisine_type=`, `?is_open=`) | 200 | public |
| GET | `/restaurants/{restaurant_id}` | Get one restaurant | 200 | public |
| PATCH | `/restaurants/{restaurant_id}` | Update a restaurant | 200 | admin |
| DELETE | `/restaurants/{restaurant_id}` | Delete a restaurant (and its menu) | 204 | admin |
| POST | `/restaurants/{restaurant_id}/menu-items` | Add a menu item to a restaurant | 201 | admin |
| GET | `/restaurants/{restaurant_id}/menu-items` | List a restaurant's menu (`?is_available=`) | 200 | public |
| GET | `/menu-items/{menu_item_id}` | Get one menu item | 200 | public |
| PATCH | `/menu-items/{menu_item_id}` | Update a menu item | 200 | admin |
| DELETE | `/menu-items/{menu_item_id}` | Delete a menu item | 204 | admin |
| POST | `/customers` | Create a customer | 201 | admin |
| GET | `/customers` | List customers | 200 | admin |
| GET | `/customers/{customer_id}` | Get one customer | 200 | admin or self |
| PATCH | `/customers/{customer_id}` | Update a customer | 200 | admin or self |
| DELETE | `/customers/{customer_id}` | Delete a customer | 204 | admin |
| POST | `/orders` | Create an order | 201 | user |
| GET | `/orders` | List orders (`?status=`, `?customer_id=`, `?restaurant_id=`, `?courier_id=`) | 200 | user (customers: own) |
| GET | `/orders/{order_id}` | Get one order | 200 | admin or owner |
| PATCH | `/orders/{order_id}/status` | Change the order status | 200 | admin; owner can only cancel |
| DELETE | `/orders/{order_id}` | Delete a finished order | 204 | admin |
| PATCH | `/orders/{order_id}/assign-courier` | Assign a courier to an order | 200 | admin |
| GET | `/orders/{order_id}/history` | Status history of an order | 200 | admin or owner |
| POST | `/couriers` | Create a courier | 201 | admin |
| GET | `/couriers` | List couriers (`?is_available=`) | 200 | admin |
| GET | `/couriers/{courier_id}` | Get one courier | 200 | admin |
| PATCH | `/couriers/{courier_id}` | Update a courier | 200 | admin |
| DELETE | `/couriers/{courier_id}` | Delete a courier | 204 | admin |
| POST | `/orders/{order_id}/review` | Review a delivered order | 201 | owner |
| GET | `/orders/{order_id}/review` | Get the review of an order | 200 | public |
| GET | `/restaurants/{restaurant_id}/reviews` | All reviews of a restaurant | 200 | public |
| GET | `/restaurants/{restaurant_id}/rating` | Average rating and number of reviews | 200 | public |

## Authentication and authorization

**How it works**
1. `POST /auth/register` creates a **customer** profile and a **user** account in one transaction.
   The password is hashed with **bcrypt** (`$2b$12$...`); the plain password is never saved or returned.
2. `POST /auth/login` checks the email and password and returns a **JWT access token**
   (signed with `SECRET_KEY`, algorithm HS256, valid for `ACCESS_TOKEN_EXPIRE_MINUTES`).
   The token contains the user id (`sub`), the role and the expiry time (`exp`).
3. The client sends the token in every request: `Authorization: Bearer <token>`.
4. The dependency `get_current_user` (in `app/dependencies.py`) checks the token and loads the user.
   `require_admin` additionally allows only admins.

**Roles**
- **admin**: manages restaurants, menus, couriers and customers, and handles all orders.
  Admins cannot register through the API; the first admin is created by `python -m app.seed`.
- **customer**: everyone who registers. Can order, see and cancel **their own** orders,
  see and change **their own** profile, and review **their own** delivered orders.
- **public** (no token): can read restaurants, menus and reviews, register and log in.

**Status codes**
- `401 Unauthorized`: no token, an invalid or expired token, a deleted user, or a wrong email/password at login.
- `403 Forbidden`: logged in, but not allowed (customer on an admin endpoint, or someone else's data).

## Business rules

**Status codes**
- `404 Not Found`: the resource does not exist.
- `400 Bad Request`: invalid business operation (item from another restaurant, duplicate item in one order).
- `409 Conflict`: conflicts with the current state (closed restaurant, unavailable item, invalid status transition, deleting something that still has orders, duplicate phone number).
- `422 Unprocessable Entity`: Pydantic validation error (empty name, price ≤ 0, quantity < 1, unknown status, etc.).

**Restaurants and menu items**
- Name, cuisine type and address cannot be empty. Price must be greater than 0.
- A menu item can only be added to an existing restaurant.
- A restaurant with orders cannot be deleted. Close it instead with `PATCH {"is_open": false}`. Deleting a restaurant without orders also deletes its menu items.
- A menu item used in an active order cannot be deleted.

**Customers**
- Name, phone and address cannot be empty. The phone number must be unique.
- A customer with orders cannot be deleted. Delete their finished orders first.

**Orders**
- A customer user always orders for themselves (`customer_id` can be left out). An admin must send `customer_id`.
- The customer must exist. The restaurant must exist and be open.
- At least one item. Quantity at least 1. The same item cannot appear twice.
- Every menu item must exist, be available and belong to the order's restaurant.
- `total_price` is calculated by the server. The client cannot send it (422).
- If `delivery_address` is not given, the customer's address is used.
- New orders start as `pending`. The order and its items are saved in **one transaction**.
- Only `delivered` or `cancelled` orders can be deleted.

**Allowed status transitions**
```
pending    → confirmed | cancelled
confirmed  → preparing | cancelled
preparing  → delivering
delivering → delivered
delivered, cancelled → (final)
```

**Couriers**
- Name and phone cannot be empty. The phone number must be unique.
- A courier can be assigned only when the order is `confirmed` or `preparing`, and only once.
- The courier must be working (`is_available = true`) and not busy with another active order.
- An order cannot move to `delivering` without a courier (409).
- A courier with an active order or with delivery history cannot be deleted. Set `is_available` to false instead.

**Status history**
- Every new order gets a first record (`null → pending`).
- Every status change adds a record (`old_status → new_status`, with time), saved in the same commit as the status.

**Reviews**
- Only a `delivered` order can be reviewed, and only once (one-to-one).
- Rating is from 1 to 5 (422 otherwise; the database also has a CHECK).
- The restaurant rating (`AVG` and `COUNT`) is calculated by PostgreSQL.

## Swagger testing scenario

Start with an empty database: `alembic upgrade head`, then `python -m app.seed`.
The sample data contains restaurant 1 (Pizza Palace, open), restaurant 2 (Sushi Corner, closed),
menu items 1–4 (item 3 is unavailable), customer 1 (Alex Johnson), courier 1 (working), courier 2 (off today),
and the accounts `admin@fooddelivery.com` / `admin12345` and `alex@example.com` / `alex12345`.

**How to log in in Swagger:** click **Authorize** (top right), type the email in `username`, the password in
`password`, click **Authorize**, then **Close**. Endpoints with a closed lock now send the token.
To switch users, click **Authorize → Logout** and log in again.

**Part 1: authentication**

| # | Request | Body / user | Expected |
|---|---------|-------------|----------|
| 1 | `POST /auth/register` | `{"email": "maria@example.com", "password": "maria12345", "name": "Maria Lopez", "phone": "+1-555-0199", "address": "7 River Street"}` | 201, role `customer`, customer_id 2 |
| 2 | `POST /auth/register` | the same body again | 409, email already registered |
| 3 | `POST /auth/register` | `{"email": "bad", "password": "123", ...}` | 422 |
| 4 | `POST /auth/login` | username `maria@example.com`, password `wrong` | 401 |
| 5 | `GET /orders` | not logged in | 401 |
| 6 | **Authorize** as `maria@example.com` / `maria12345`, then `GET /auth/me` | | 200, Maria's account |

**Part 2: customer permissions (logged in as Maria)**

| # | Request | Body | Expected |
|---|---------|------|----------|
| 7 | `POST /restaurants` | `{"name": "X", "cuisine_type": "Y", "address": "Z"}` | 403, admins only |
| 8 | `GET /customers/1` | none (Alex's profile) | 403 |
| 9 | `POST /orders` | `{"restaurant_id": 1, "items": [{"menu_item_id": 1, "quantity": 2}, {"menu_item_id": 2, "quantity": 1}]}` | 201, customer_id 2, total 27.0 |
| 10 | `POST /orders` | `{"customer_id": 1, "restaurant_id": 1, "items": [{"menu_item_id": 1, "quantity": 1}]}` | 403, not for yourself |
| 11 | `PATCH /orders/1/status` | `{"status": "confirmed"}` | 403, customers can only cancel |

**Part 3: admin (Logout, Authorize as `admin@fooddelivery.com` / `admin12345`)**

| # | Request | Body | Expected |
|---|---------|------|----------|
| 12 | `GET /orders` | none | 200, all orders |
| 13 | `PATCH /orders/1/status` | `{"status": "confirmed"}`, then `{"status": "preparing"}` | 200 each |
| 14 | `PATCH /orders/1/status` | `{"status": "delivering"}` | 409, no courier |
| 15 | `PATCH /orders/1/assign-courier` | `{"courier_id": 2}` | 409, courier is off |
| 16 | `PATCH /orders/1/assign-courier` | `{"courier_id": 1}` | 200 |
| 17 | `PATCH /orders/1/status` | `{"status": "delivering"}`, then `{"status": "delivered"}` | 200 each |
| 18 | `GET /orders/1/history` | none | 200, 5 records |
| 19 | `POST /orders/1/review` | `{"rating": 5}` | 403, only the customer who ordered |

**Part 4: back to Maria (Logout, Authorize as Maria)**

| # | Request | Body | Expected |
|---|---------|------|----------|
| 20 | `POST /orders/1/review` | `{"rating": 5, "comment": "Hot and fast"}` | 201 |
| 21 | `POST /orders/1/review` | `{"rating": 4}` | 409, already reviewed |
| 22 | `GET /restaurants/1/rating` | none (works without login too) | 200, average 5.0 |
| 23 | `DELETE /orders/1` | none | 403, admins only |

**Persistence check:** stop the server (Ctrl+C), start it again, and call `GET /orders`.
The orders are still there, because they are stored in PostgreSQL.

## Automated tests

`pytest -v` runs 35 tests in `tests/`:

- `test_auth.py`: registration (success, hashed password, duplicate email/phone, invalid data, cannot choose
  the admin role), login (success, wrong password, unknown email), tokens (missing, invalid, signed with another
  key, expired, user deleted).
- `test_permissions.py`: public endpoints without a token, admin-only endpoints (401 without a token, 403 for
  customers), own profile only, own orders only, customers can only cancel, only admins assign couriers and
  delete orders, only the order owner can write a review.
