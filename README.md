# Food Delivery Service

> **Live demo**
> - Website (Render): **https://food-delivery-api-1kvq.onrender.com**
> - API docs (Swagger): **https://food-delivery-api-1kvq.onrender.com/docs**
>
> The free Render server sleeps when nobody uses it: the first request can take up to a minute.

A food delivery platform with **four roles**. **Customers** order food, **restaurant owners** run their kitchens,
**couriers** deliver the orders and **administrators** manage everything.

The project has two parts:
- a REST API built with **FastAPI**, **PostgreSQL**, **SQLAlchemy 2.0** and **Alembic**;
- a web site for it in plain **HTML, CSS and JavaScript** (ES modules, DOM, `fetch`), with no framework and no build step.

Every order moves through one shared process, and every step is done by the right role:

```
customer places ─► owner confirms ─► owner prepares ─► courier picks up ─► courier delivers ─► customer reviews
   pending           confirmed          preparing          delivering           delivered
```

## Project history

| Version | What was added |
|---------|----------------|
| Assignment 5 | REST API with in-memory storage |
| Assignment 6 | PostgreSQL + SQLAlchemy models + Alembic migrations; couriers, reviews, order status history |
| Assignment 7 | JWT authentication, bcrypt passwords, roles (admin / customer), ownership checks, pytest |
| Assignment 8 | Web frontend, deployment (Vercel + Render + Neon) |
| **Final upgrade** | See the list below |

**What the final upgrade added:**

- **Roles and permissions**
  - Four roles: `customer`, `owner`, `courier`, `admin`.
  - RBAC combined with ownership checks: an owner manages only their own restaurants, and a courier moves only their own deliveries.
  - Accounts can be disabled.
- **Better security**
  - Passwords are hashed with **Argon2**. Old bcrypt hashes are upgraded automatically at login.
  - JWT tokens carry only `sub`, `iat` and `exp`. The role is always read from the database.
  - Settings are checked when the app starts (`pydantic-settings`).
  - CORS allows only the methods and headers the app uses.
- **New business logic**
  - Delivery fees and minimum order amounts.
  - Menu categories.
  - Courier shifts: couriers take orders themselves.
  - An audit trail that records who changed each status.
  - Statistics with `COUNT`, `SUM`, `AVG` and `GROUP BY`.
  - Search, sorting and pagination.
- **Modern code**
  - SQLAlchemy 2.0 style: `Mapped`, `mapped_column`, `select()`.
  - Reusable FastAPI dependencies with `Annotated`.
- **New frontend** (plain HTML / CSS / JavaScript, one page = one HTML file + one JS module)
  - A persistent cart.
  - Role dashboards: owner order board, courier screen, admin overview with charts.
  - Live order tracking (auto-refresh and a progress bar).
  - Toasts and loading, empty and error states.
- **Tests:** 54 automated tests.

## Team members

| Name | Student ID | Role |
|------|-----------|------|
| Zhassulan Talipbay | 250107072 | Restaurants, menu items, database setup |
| Alibek Yesay | 250107048 | Customers, orders, order service, migrations |

## Technologies

**Backend**
- Python 3.9+
- FastAPI (Swagger UI at `/docs`)
- Pydantic v2 and **pydantic-settings** (configuration from `.env`)
- PostgreSQL
- **SQLAlchemy 2.0** (`Mapped`, `mapped_column`, `select()`)
- Alembic and psycopg2
- PyJWT (access tokens)
- **pwdlib** with **Argon2** (password hashing; bcrypt kept only to read old hashes)
- email-validator
- pytest + httpx
- Uvicorn

**Frontend** (no framework, no npm, no build step)
- HTML5: one file per page, semantic tags, forms with built-in validation
- CSS3: variables, Flexbox, Grid, media queries (responsive)
- JavaScript ES modules (`import` / `export`): DOM, events, event delegation
- `fetch` with `async` / `await` and JSON
- `localStorage` (token and cart), `setInterval` (auto-refresh)

**Hosting:** Render: one web service (FastAPI + the website) and one PostgreSQL database, both from `render.yaml`.

## Roles and permissions

| Action | guest | customer | owner | courier | admin |
|--------|:-----:|:--------:|:-----:|:-------:|:-----:|
| Browse restaurants, menus, reviews | ✓ | ✓ | ✓ | ✓ | ✓ |
| Register (always as customer) | ✓ | | | | |
| Place an order | | ✓ (for self) | | | ✓ (for a customer) |
| See orders | | own | own restaurants' | own deliveries | all |
| Cancel an order (pending / confirmed) | | own | own restaurants' | | ✓ |
| Confirm, start preparing | | | own restaurants' | | ✓ |
| Take an order (on shift, one at a time) | | | | ✓ | assigns any courier |
| Picked up → delivered | | | | own delivery | ✓ |
| Review a delivered order | | own | | | |
| Edit restaurant settings and menu | | | own restaurants | | ✓ |
| Change a restaurant's owner | | | | | ✓ |
| Restaurant statistics | | | own restaurants | | ✓ |
| Create / delete restaurants | | | | | ✓ |
| Create staff accounts, disable users | | | | | ✓ |
| Overview statistics | | | | | ✓ |

How a request is checked (`app/dependencies.py` + services):

```
Authorization: Bearer <JWT>
  → decode the token (signature, expiry, allowed algorithm)          401 if bad
  → load the user from PostgreSQL                                     401 if deleted
  → is the account active?                                            403 if disabled
  → does the role allow this endpoint?    require_roles("owner", ...) 403
  → is it YOUR restaurant / order / delivery?   (ownership, service)  403
  → business rules (status machine, shifts, minimum order ...)        400 / 409
```

**Deny by default:** a role can do only what is explicitly listed for it.

## Project structure

```
food-delivery-api/
├── app/
│   ├── main.py                 # FastAPI app, CORS, IntegrityError → 409, routers
│   ├── config.py               # Settings (pydantic-settings): reads and checks .env at startup
│   ├── database.py             # engine, session, Base, SessionDep
│   ├── security.py             # Argon2 password hashing, JWT create / decode
│   ├── dependencies.py         # CurrentUser, AdminUser, CourierUser, require_roles(...)
│   ├── seed.py                 # creates the first admin account
│   ├── models/                 # SQLAlchemy 2.0 models = tables
│   ├── schemas/                # Pydantic models (Create / Update / Response), stats.py
│   ├── routers/                # HTTP endpoints: auth, users, restaurants, menu_items, customers,
│   │                           #   couriers, orders, reviews, stats
│   └── services/               # business rules + database queries (one file per resource)
├── alembic/versions/           # 4 migrations
├── tests/                      # conftest.py, test_auth.py, test_permissions.py, test_roles.py
├── frontend/                   # plain HTML / CSS / JavaScript site
│   ├── index.html, restaurant.html, login.html, ...   # 15 pages, one HTML file each
│   ├── css/style.css           # all styles (variables, flex, grid, responsive)
│   └── js/
│       ├── config.js           # API address (localhost:8000 or the same address as the site)
│       ├── api.js              # fetch wrapper: base URL, JWT header, error messages, 401 handling
│       ├── auth.js             # login (email or username), register, logout, current user
│       ├── cart.js             # cart saved in localStorage
│       ├── ui.js               # escapeHtml, formatPrice, toasts, loading/error/empty HTML, whileBusy, debounce
│       ├── layout.js           # navbar per role + initPage(): guests to login, wrong role -> message
│       ├── orders.js           # order cards, progress bar, buttons allowed for each role
│       └── pages/              # one module per page: restaurants.js, order.js, owner.js, courier.js, admin*.js ...
├── render.yaml                 # Render deployment of the backend
├── requirements.txt
└── .env.example
```

**Layers:** `routers` (HTTP) → `schemas` (validation) → `services` (business rules) → `models` (tables).

## Database design

```
users       1 ─── 1 customers         (users.customer_id UNIQUE; only for customers)
users       1 ─── 1 couriers          (couriers.user_id UNIQUE; the courier's login)
users       1 ──< restaurants         (restaurants.owner_id; the owner)
users       1 ──< order_status_history (changed_by_id; who changed the status)
restaurants 1 ──< menu_items
restaurants 1 ──< orders
customers   1 ──< orders
couriers    1 ──< orders              (orders.courier_id, empty until a courier takes it)
orders      1 ──< order_items  >── 1 menu_items
orders      1 ──< order_status_history
orders      1 ─── 1 reviews           (reviews.order_id UNIQUE)
```

| Table | Columns | Constraints |
|-------|---------|-------------|
| `users` | id, email, **username**, password_hash, role, **is_active**, customer_id, created_at | `UNIQUE email`, `UNIQUE username`, `CHECK role IN ('customer','owner','courier','admin')` |
| `restaurants` | id, name, cuisine_type, address, is_open, **delivery_fee**, **min_order_amount**, **owner_id** | FK owner → users (SET NULL), `CHECK fee >= 0`, `CHECK min >= 0` |
| `menu_items` | id, restaurant_id, name, description, **category**, price `NUMERIC(10,2)`, is_available | FK → restaurants (CASCADE), `CHECK price > 0` |
| `customers` | id, name, phone, address | `UNIQUE phone` |
| `couriers` | id, name, phone, is_available (= on shift), **user_id** | `UNIQUE phone`, `UNIQUE user_id`, FK → users (SET NULL) |
| `orders` | id, customer_id, restaurant_id, courier_id, total_price, **delivery_fee**, delivery_address, status, created_at | FKs (RESTRICT), `CHECK status IN (...)` |
| `order_items` | id, order_id, menu_item_id, name, quantity, unit_price, subtotal | FK → orders (CASCADE), FK → menu_items (SET NULL), `CHECK quantity >= 1` |
| `order_status_history` | id, order_id, old_status, new_status, changed_at, **changed_by_id** | FK → orders (CASCADE), FK → users (SET NULL) |
| `reviews` | id, order_id, rating, comment, created_at | `UNIQUE order_id`, `CHECK rating BETWEEN 1 AND 5` |

Design decisions:
- **Money is stored as `NUMERIC(10,2)`.** It is exact; a float could give 8.4999….
- **`order_items` keeps the name and price.** An old order does not change when the menu changes.
- **An order saves its own `delivery_fee`.** Changing the fee later does not change old orders.
- **The status history saves who made each change.** This is an audit trail.
- **Rules are checked twice.** The service gives a clear error message, and the database constraints protect the data.
  If two requests pass the service check at the same moment, the UNIQUE constraint still stops the second one.
  Our handler turns that `IntegrityError` into **409** instead of a 500 error.

## Setup and run

### 1. PostgreSQL
- **macOS:** [Postgres.app](https://postgresapp.com/) → **Initialize** (user = your Mac username, no password).
- **Windows:** [postgresql.org/download](https://www.postgresql.org/download/) (user `postgres`).

Create two databases: `CREATE DATABASE food_delivery;` and `CREATE DATABASE food_delivery_test;`

### 2. Backend
```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then edit DATABASE_URL, SECRET_KEY, TEST_DATABASE_URL
alembic upgrade head            # create / update the tables
python -m app.seed              # creates the first admin account (only if it does not exist)
uvicorn app.main:app --reload   # http://127.0.0.1:8000/docs
```
`SECRET_KEY` must be at least 32 characters, otherwise the app refuses to start.
Generate one with `python -c "import secrets; print(secrets.token_hex(32))"`.
The `.env` file is in `.gitignore`.

**Data lives only in the database.** `python -m app.seed` creates just the first admin
(sign up always creates a customer, so an admin cannot be made any other way).
Restaurants, menus, couriers and staff accounts are added through the site: the admin pages and the owner's Manage page.

**Accounts in our database.** You can log in with the email or the username:

| Role | Email | Password |
|------|-------|----------|
| customer | `alex@example.com` | `alex12345` |
| owner `owner` (Bahandi, Doner na Abaya) | `owner@fooddelivery.com` | `owner12345` |
| courier `daniyar` (on shift) | `courier@fooddelivery.com` | `courier12345` |
| admin | `admin@fooddelivery.com` | `admin12345` (or `ADMIN_PASSWORD`) |

**Restaurants in our database** (real places in Almaty; all prices are in tenge, ₸). The menus and addresses are real.
The delivery fees and minimum orders are example values chosen by us.

| id | Restaurant | Cuisine | Address | Delivery fee | Min. order | Menu categories |
|----|-----------|---------|---------|-------------|-----------|-----------------|
| 1 | Bahandi | Burgers | Абай даңғылы 109в, Globus | 500 ₸ | 2 000 ₸ | Бургерлер, Гарнирлер, Сусындар |
| 2 | Doner na Abaya | Doner | Абай даңғылы 15 | 400 ₸ | 2 000 ₸ | Донерлер, Комбо, Сусындар |
| 3 | Okadzaki | Sushi & Pizza | Розыбакиев көшесі 336/5 | 700 ₸ | 4 000 ₸ | Роллдар, Пицца |
| 4 | Popeyes | Fried Chicken | Абай даңғылы 44А, Promenade | 600 ₸ | 3 000 ₸ | Комбо, Тауық тағамдары |

To copy all this data into another database (for example Neon), use PostgreSQL's own tools:

```bash
pg_dump --data-only --no-owner "postgresql://localhost/food_delivery" > data.sql
psql "<the other database's connection string>" -f data.sql    # after alembic upgrade head there
```

### 3. Frontend (second terminal)
```bash
cd frontend
python3 -m http.server 5173     # open http://localhost:5173
```
Nothing to install: the browser loads the HTML, CSS and JS files directly.
A small web server is still needed because browsers do not load ES modules from `file://`.
(The VS Code "Live Server" extension works too.)

**Even simpler:** the FastAPI server also serves the site, so with only the backend running you can open
**http://localhost:8000** and use the website there. This is exactly how it works online.

`js/config.js` chooses the API address: from port 5173 it calls `http://localhost:8000`,
otherwise the same address the page came from. On `localhost` the login page also shows one-click buttons
for the accounts in our local database; online they are hidden.

### 4. Tests
```bash
pytest -v
```
The tests delete all data in `TEST_DATABASE_URL`, so it must be a separate database.

## Frontend

| Page | Who | What it does |
|------|-----|--------------|
| Restaurants `index.html` | everyone | Search (debounced), cuisine chips, "open now", sort by name / rating / fee / newest. Cards show rating, fee and minimum order. |
| Restaurant `restaurant.html?id=1` | everyone | Menu grouped by category. The cart is saved in localStorage and shows the food total, the delivery fee and the minimum order warning. Reviews have a "show more" button. |
| Log in / Sign up `login.html`, `register.html` | guests | Log in with email or username. Sign up with a username and a profile. |
| Order `order.html?id=5` | the order's people | Progress bar and items with the fee. History says who changed each status. Shows only the buttons the role may use. Refreshes every 10 s while the order is active. Review form with a star picker. |
| Orders `orders.html` | all roles | The backend chooses which orders you see. Status filter, pages, refreshes every 15 s. |
| Account `profile.html` | all roles | Account info, delivery profile (customers), change password. |
| Owner dashboard `owner.html` | owner | Own restaurants with quick stats. **Order board**: New → In the kitchen → On the way, with Confirm / Prepare / Cancel buttons. |
| Manage restaurant `manage.html?id=1` | owner (own), admin | Stats (status bars, best sellers), open / closed switch, fees, menu editor with categories. Admins can also change the owner. |
| Courier `courier.html` | courier | Start / end shift, current delivery (Picked up → Delivered), orders waiting for a courier (Take), earnings. |
| Admin `admin*.html` | admin | Overview charts, users (create owner / courier / admin, enable / disable), restaurants, couriers, customers. |

**How every page works:** the HTML file has the static layout; its module in `js/pages/` calls
`initPage({ roles })`, loads data with `fetch` and builds the lists with template strings.

**UI rules used everywhere:**
- Every value from the API goes through `escapeHtml()` before it is put into `innerHTML` (protection against XSS).
- Every page that loads data has a **loading**, **error** and **empty** state.
- Buttons are disabled while a request runs (`whileBusy`), so a double click cannot send the request twice.
- One listener per list handles all its buttons (event delegation with `data-action` attributes).
- Auto-refresh (`every()`) skips the check while the browser tab is hidden.
- A 401 logs the user out and sends them to the login page.
- The pages hide buttons a role cannot use, but the **backend checks every request again**.

## Deployment

Everything is deployed to **Render** together, from one file, `render.yaml` (a Render *Blueprint*):

| Part | What Render creates |
|------|---------------------|
| Database | PostgreSQL `food-delivery-db` (free plan) |
| Web service | `food-delivery-api`: FastAPI backend **and** the website from `frontend/`, at one address |
| Settings | `DATABASE_URL` is taken from the database, `SECRET_KEY` is generated, `ADMIN_PASSWORD` you type yourself |

Steps:
1. render.com → **New → Blueprint** → choose this GitHub repository → enter `ADMIN_PASSWORD` → **Apply**.
2. Render installs `requirements.txt`, then on every start runs
   `alembic upgrade head` (tables) → `python -m app.seed` (first admin) → Uvicorn.
3. Open `https://<service>.onrender.com`: the website; `/docs`: Swagger.
4. The new database is empty (only the admin). To copy our restaurants into it, take the database's
   **External Database URL** from the Render dashboard and load a data-only dump of the local database:
   ```bash
   pg_dump --data-only --no-owner --exclude-table=alembic_version "postgresql://localhost/food_delivery" > data.sql
   psql "<External Database URL>" -f data.sql
   ```

Because the site and the API have the same address, the browser needs no CORS settings online.
Secrets are set only in the Render dashboard, never in git.

## Migrations (Alembic)

1. `f99239699c96_create_tables.py`: restaurants, menu_items, customers, orders, order_items.
2. `654adad25f14_add_couriers_reviews_and_order_status_.py`: couriers, reviews, order_status_history, `orders.courier_id`.
3. `c39156fdc671_add_users_table.py`: users (authentication).
4. `df52ec714858_roles_owners_couriers_fees_categories.py`:
   - adds the four roles, usernames, `is_active`, restaurant owners, courier accounts, delivery fees, minimum orders, menu categories and `changed_by_id`;
   - **keeps existing data**: existing users get a username made from their email, for example `alex_2`;
   - has a full `downgrade`.

| Command | What it does |
|---------|--------------|
| `alembic upgrade head` | apply all migrations |
| `alembic downgrade -1` | undo the last migration |
| `alembic current` / `alembic history` | where the database is / list of migrations |
| `alembic check` | is a model changed without a migration? |

## Endpoint summary

Access legend:
- **public**: no token needed.
- **user**: any logged-in, active user.

| Method | Path | Description | Access |
|--------|------|-------------|--------|
| POST | `/auth/register` | Create a customer account (201) | public |
| POST | `/auth/login` | Form `username` (email **or** username) + `password` → JWT | public |
| GET | `/auth/me` | The logged-in user | user |
| PATCH | `/auth/me/password` | Change your password (204) | user |
| GET | `/users` | List accounts (`?role=`, `?search=`, `?limit=`, `?offset=`) | admin |
| POST | `/users` | Create an owner / courier / admin account | admin |
| PATCH | `/users/{id}` | Enable / disable an account | admin |
| GET | `/restaurants` | `?search=`, `?cuisine_type=`, `?is_open=`, `?owner_id=`, `?sort=name\|rating\|delivery_fee\|newest`, `?limit=`, `?offset=` (includes rating) | public |
| GET | `/restaurants/cuisines` | All cuisine types | public |
| POST | `/restaurants` | Create (201) | admin |
| GET | `/restaurants/{id}` | One restaurant | public |
| PATCH | `/restaurants/{id}` | Update (only admin may change `owner_id`) | owner (own), admin |
| DELETE | `/restaurants/{id}` | Delete (204) | admin |
| GET | `/restaurants/{id}/stats` | Orders, revenue, average order, rating, best sellers | owner (own), admin |
| GET | `/restaurants/{id}/menu-items` | Menu (`?is_available=`, `?category=`) | public |
| POST | `/restaurants/{id}/menu-items` | Add a menu item (201) | owner (own), admin |
| GET | `/menu-items/{id}` | One menu item | public |
| PATCH / DELETE | `/menu-items/{id}` | Update / delete | owner (own), admin |
| GET / POST | `/customers` | List / create customers | admin |
| GET / PATCH | `/customers/{id}` | Read / update a profile | admin or self |
| DELETE | `/customers/{id}` | Delete | admin |
| GET / PATCH | `/couriers/me` | My courier profile / start or end my shift | courier |
| GET / POST | `/couriers` | List (`?is_available=`) / create | admin |
| GET / PATCH / DELETE | `/couriers/{id}` | One courier | admin |
| POST | `/orders` | Place an order (201) | customer, admin |
| GET | `/orders` | Orders you may see (`?status=`, `?restaurant_id=`, `?limit=`, `?offset=` …), newest first | user |
| GET | `/orders/available` | Orders waiting for a courier | courier |
| GET | `/orders/{id}` | One order | the order's customer / owner / courier, admin |
| PATCH | `/orders/{id}/status` | Change the status (role rules below) | user |
| PUT | `/orders/{id}/courier` | Courier: take the order (`{}`); admin: `{"courier_id": 1}` | courier, admin |
| GET | `/orders/{id}/history` | Status history with who changed it | the order's people, admin |
| DELETE | `/orders/{id}` | Delete a finished order (204) | admin |
| POST | `/orders/{id}/review` | Review a delivered order (201) | the customer of the order |
| GET | `/orders/{id}/review` | The review | public |
| GET | `/restaurants/{id}/reviews` | Reviews (`?limit=`, `?offset=`), newest first | public |
| GET | `/restaurants/{id}/rating` | Average rating and count | public |
| GET | `/stats/overview` | Revenue, orders by status, top restaurants … | admin |

## Authentication

1. **Register.** `POST /auth/register` creates a customer profile and a user account in one transaction.
   - The password is hashed with **Argon2id** (`$argon2id$v=19$m=65536,t=3,p=4$...`): one-way, salted, slow and memory-hard.
   - Accounts from older versions have bcrypt hashes. They still work, and they are re-hashed with Argon2 at the next login (`verify_and_update`).
2. **Log in.** `POST /auth/login` accepts the email or the username.
   - A wrong email and a wrong password get the **same** 401 message, so attackers cannot find out which emails exist.
   - A disabled account gets **403**.
3. **The token.** It is signed with `SECRET_KEY` (HS256) and contains only:
   - `sub`: the user id;
   - `iat`: when it was issued;
   - `exp`: when it expires.

   The role is **not** in the token. It is read from the database on every request, so a role change or a disabled account works immediately.
   Decoding allows only the configured algorithm (an explicit allow-list).
4. **Errors.**
   - **401**: no token, a bad or expired token, a deleted user, or a wrong login.
   - **403**: logged in, but the role or ownership does not allow it, or the account is disabled.

## Business rules

**Status codes**

| Code | Meaning |
|------|---------|
| 400 | Invalid operation, e.g. below the minimum order or an item from another restaurant |
| 401 / 403 | Authentication / permission (see above) |
| 404 | Not found |
| 409 | Conflicts with the current state, e.g. restaurant closed, invalid status change, courier busy or off shift, duplicate email / username / phone |
| 422 | Pydantic validation error |

**Orders**
- **Who orders.** Only customers (for themselves) and admins (with `customer_id`) place orders.
- **Restaurant.** It must be open.
- **Items.** Every item must be available and belong to that restaurant, and the same item cannot appear twice.
- **Minimum order.** The food must cost at least the restaurant's `min_order_amount`. Otherwise the answer is 400.
- **Price.** `total_price = items total + delivery_fee`, calculated by the server. The client cannot send it.

**Status transitions and who may make them**

```
pending    → confirmed (owner, admin) | cancelled (customer, owner, admin)
confirmed  → preparing (owner, admin) | cancelled (customer, owner, admin)
preparing  → delivering (the assigned courier, admin)   needs a courier
delivering → delivered  (the assigned courier, admin)
delivered, cancelled → final
```

Checks run in this order:
1. Ownership: is it your order, restaurant or delivery? (403)
2. Role: may your role set this status? (403)
3. Status machine: is this transition allowed? (409)

Every change is saved together with a history record of who made it, in **one commit**.

**Couriers**
- A courier takes an order only while it is `confirmed` or `preparing` and has no courier yet.
- The courier must be **on shift** and must **not be busy** with another active order. Otherwise the answer is 409.
- A courier cannot take an order for another courier (403).
- A courier cannot end the shift during a delivery (409).
- Admin-created courier accounts start **off shift**.

**Reviews**
- Only the customer of a **delivered** order can write one, and only once (409 for a second one).
- Rating is from 1 to 5.

**Statistics**
- They are calculated by PostgreSQL with `COUNT`, `SUM`, `AVG` and `GROUP BY`.
- Revenue counts only delivered orders.
- The restaurant list gets all ratings with **one** grouped query, to avoid one query per restaurant (the N+1 problem).

## Swagger testing scenario

Run `alembic upgrade head` and `python -m app.seed` (first admin), then open `/docs`. The steps below use the restaurants from our database.

**How to log in:**
1. Click **Authorize**.
2. Type the email or username into `username` and the password into `password`.
3. Click **Authorize**, then **Close**.

To switch users, click **Authorize → Logout** and log in again.

| # | User | Request | Expected |
|---|------|---------|----------|
| 1 | — | `POST /auth/register` `{"email": "maria@example.com", "username": "maria", "password": "maria12345", "name": "Maria Lopez", "phone": "+1-555-0199", "address": "7 River Street"}` | 201, role `customer` |
| 2 | — | the same body again | 409 |
| 3 | maria | `POST /orders` `{"restaurant_id": 1, "items": [{"menu_item_id": 1, "quantity": 1}]}` (Bahandi, Бургер говядина 1 650 ₸, min 2 000 ₸) | 400, below the minimum |
| 4 | maria | `POST /orders` `{"restaurant_id": 1, "items": [{"menu_item_id": 1, "quantity": 2}]}` | 201, food 3 300 + delivery 500 = 3 800 ₸ |
| 5 | maria | `PATCH /orders/{id}/status` `{"status": "confirmed"}` | 403, customers can only cancel |
| 6 | owner | `GET /orders` | 200, only Bahandi / Doner na Abaya orders |
| 7 | owner | `PATCH /orders/{id}/status` `confirmed`, then `preparing` | 200 each |
| 8 | owner | `PATCH /orders/{id}/status` `{"status": "delivering"}` | 403, that is the courier's step |
| 9 | owner | `PATCH /restaurants/3` `{"is_open": false}` (Okadzaki, not theirs) | 403 |
| 10 | daniyar | `GET /orders/available` | 200, the order is there |
| 11 | daniyar | `PUT /orders/{id}/courier` `{}` | 200, courier = Daniyar |
| 12 | daniyar | `PATCH /couriers/me` `{"is_available": false}` | 409, delivery in progress |
| 13 | daniyar | `PATCH /orders/{id}/status` `delivering`, then `delivered` | 200 each |
| 14 | maria | `GET /orders/{id}/history` | 5 records, each with `changed_by_username` and role |
| 15 | maria | `POST /orders/{id}/review` `{"rating": 5, "comment": "Hot and fast"}` | 201 |
| 16 | admin | `GET /stats/overview` and `GET /restaurants/1/stats` | 200, revenue includes the order |
| 17 | admin | `POST /users` `{"email": "aruzhan@fooddelivery.com", "username": "aruzhan", "password": "courier12345", "role": "courier", "name": "Aruzhan", "phone": "+7-701-555-0199"}` | 201, courier account (off shift) |
| 18 | admin | `PATCH /users/{maria's id}` `{"is_active": false}`, then Maria calls `GET /auth/me` | 403, account disabled |

**Persistence check.** Restart the server: the data is still there, because it is stored in PostgreSQL.

## Automated tests

`pytest -v` runs **54 tests**:

- **`test_auth.py`**
  - Registration: Argon2 hash; duplicate email, username or phone → 409; 422 cases; cannot choose a role.
  - Login: with email and with username; the token payload is exactly `sub`, `iat`, `exp`.
  - A bcrypt hash is upgraded to Argon2 at login.
  - Bad tokens: missing, garbage, wrong key, expired, deleted user.
  - Disabled accounts, admins cannot disable themselves, password change.
- **`test_permissions.py`**
  - Public endpoints; admin-only areas (401 / 403).
  - Customers see only their own profile and orders.
  - The server calculates totals with the delivery fee.
  - Cancel rules, deleting orders, reviews only by the order's customer.
- **`test_roles.py`**
  - Owners: manage only their own restaurants and menus, cannot change `owner_id`, see and handle only their own restaurants' orders, cannot set "delivering".
  - Couriers: take and deliver an order; off shift / busy → 409; cannot take an order for another courier → 403; cannot confirm.
  - Owners and couriers cannot place orders.
  - The audit history records who made each change.
  - Minimum order → 400.
  - Statistics: owners see only their own restaurants.
  - Search, sorting, pagination and ratings in the restaurant list.

## Lecture topics used

| Topic | Where |
|-------|-------|
| REST resource design (nouns, HTTP methods, status codes) | `PUT /orders/{id}/courier` replaces the old action URL `assign-courier`; 400 / 401 / 403 / 404 / 409 / 422 used consistently |
| Password storage (Argon2, salts, upgrading old hashes) | `app/security.py`, `auth_service.authenticate` |
| JWT claims (`sub`, `iat`, `exp`), algorithm allow-list, no role in the token | `app/security.py`, `app/dependencies.py` |
| RBAC + ownership, deny by default, disabled accounts | `require_roles`, `STATUSES_BY_ROLE`, `check_can_manage`, `check_order_access` |
| Settings and secrets | `app/config.py`: `SECRET_KEY` must be at least 32 characters; `.env` is not in git |
| CORS is not authorization | `app/main.py`: explicit origins, methods and headers |
| SQLAlchemy 2.0, constraints, race conditions | `Mapped` models, named constraints, `IntegrityError` → 409 |
| Aggregation queries | `stats_service.py`, ratings in `restaurant_service.attach_ratings` |
| HTML: pages, semantic tags, forms and validation (lectures 1–2) | `frontend/*.html` |
| CSS: variables, Flexbox, Grid, responsive design (lectures 3–4) | `frontend/css/style.css` |
| JavaScript: arrays (`map`, `filter`, `reduce`, `find`), objects, modules (lectures 5–6) | `frontend/js/*.js`, e.g. `cart.js`, `orders.js` |
| DOM and browser APIs: events, delegation, `localStorage`, `URLSearchParams` (lecture 7) | `frontend/js/pages/*.js`, `cart.js`, `api.js` |
| Async JS: `fetch`, Promises, `async` / `await`, `Promise.all`, JSON (lecture 9) | `frontend/js/api.js`, `owner.js`, `order.js` |
| Full-stack integration: JWT in the `Authorization` header, CORS, UI states (lecture 13) | `api.js`, `auth.js`, `ui.js` |
| Git workflow | feature branch + small commits with clear messages (see below) |

## Git workflow

```bash
git switch -c feature/roles-and-dashboards
git add app alembic tests requirements.txt && git commit -m "Add owner and courier roles, Argon2 and statistics"
git add frontend && git commit -m "Add role dashboards, cart and live order tracking"
git add frontend README.md && git commit -m "Rewrite the frontend in plain HTML, CSS and JavaScript"
git push -u origin feature/roles-and-dashboards     # then open a pull request and merge into main
```
