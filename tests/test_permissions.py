"""Who can do what: public, customer (own data only) and admin."""

from tests.conftest import deliver, place_order, set_status


# ---------- public endpoints (no token) ----------

def test_public_can_read_restaurants_and_menu(client, menu):
    restaurant_id, item_ids = menu
    assert client.get("/restaurants").status_code == 200
    assert client.get("/restaurants/cuisines").json() == ["American"]
    assert client.get(f"/restaurants/{restaurant_id}/menu-items").status_code == 200
    assert client.get(f"/menu-items/{item_ids[0]}").status_code == 200
    assert client.get(f"/restaurants/{restaurant_id}/rating").status_code == 200


# ---------- admin-only endpoints ----------

def test_create_restaurant_needs_admin(client, maria, owner, admin_headers):
    customer_headers, _ = maria
    owner_headers, _ = owner
    body = {"name": "Pizza", "cuisine_type": "Italian", "address": "1 Main"}
    assert client.post("/restaurants", json=body).status_code == 401
    assert client.post("/restaurants", json=body, headers=customer_headers).status_code == 403
    assert client.post("/restaurants", json=body, headers=owner_headers).status_code == 403
    assert client.post("/restaurants", json=body, headers=admin_headers).status_code == 201


def test_customer_cannot_change_or_delete_menu(client, maria, menu):
    customer_headers, _ = maria
    restaurant_id, item_ids = menu
    assert client.patch(f"/menu-items/{item_ids[0]}", json={"price": 0.5}, headers=customer_headers).status_code == 403
    assert client.delete(f"/menu-items/{item_ids[0]}", headers=customer_headers).status_code == 403
    assert client.delete(f"/restaurants/{restaurant_id}", headers=customer_headers).status_code == 403
    assert client.get(f"/menu-items/{item_ids[0]}").json()["price"] == 6.5  # nothing was changed


def test_admin_only_areas(client, maria, admin_headers):
    customer_headers, _ = maria
    for url in ["/couriers", "/users", "/stats/overview", "/customers"]:
        assert client.get(url).status_code == 401
        assert client.get(url, headers=customer_headers).status_code == 403
        assert client.get(url, headers=admin_headers).status_code == 200


def test_only_admin_creates_staff_accounts(client, maria, admin_headers):
    customer_headers, _ = maria
    body = {"email": "boss@test.com", "username": "boss", "password": "password123", "role": "admin"}
    assert client.post("/users", json=body, headers=customer_headers).status_code == 403
    assert client.post("/users", json=body, headers=admin_headers).status_code == 201
    # a courier account needs name and phone
    courier = {"email": "c@test.com", "username": "c_1", "password": "password123", "role": "courier"}
    assert client.post("/users", json=courier, headers=admin_headers).status_code == 422


# ---------- customer profiles: own only ----------

def test_customer_profile_access(client, maria, john, admin_headers):
    maria_headers, maria_id = maria
    _, john_id = john
    assert client.get(f"/customers/{maria_id}", headers=maria_headers).status_code == 200
    assert client.get(f"/customers/{john_id}", headers=maria_headers).status_code == 403

    assert client.patch(f"/customers/{maria_id}", json={"address": "New"}, headers=maria_headers).status_code == 200
    assert client.patch(f"/customers/{john_id}", json={"address": "Hacked"}, headers=maria_headers).status_code == 403
    assert client.delete(f"/customers/{john_id}", headers=maria_headers).status_code == 403
    assert client.get(f"/customers/{john_id}", headers=admin_headers).json()["address"] != "Hacked"


# ---------- orders: own only ----------

def test_order_needs_login(client, menu):
    assert place_order(client, {}, menu).status_code == 401


def test_customer_orders_for_themselves(client, maria, menu):
    headers, maria_id = maria
    response = place_order(client, headers, menu)
    assert response.status_code == 201
    order = response.json()
    assert order["customer_id"] == maria_id
    # 2 x 6.50 + delivery fee 1.00, calculated by the server
    assert order["items_total"] == 13.0
    assert order["delivery_fee"] == 1.0
    assert order["total_price"] == 14.0
    assert order["restaurant_name"] == "Burger House"


def test_customer_cannot_order_for_someone_else(client, maria, john, menu):
    maria_headers, _ = maria
    _, john_id = john
    assert place_order(client, maria_headers, menu, customer_id=john_id).status_code == 403


def test_admin_must_name_the_customer(client, admin_headers, maria, menu):
    _, maria_id = maria
    assert place_order(client, admin_headers, menu).status_code == 400
    assert place_order(client, admin_headers, menu, customer_id=maria_id).status_code == 201


def test_customer_sees_only_own_orders(client, maria, john, admin_headers, menu):
    maria_headers, _ = maria
    john_headers, john_id = john
    maria_order = place_order(client, maria_headers, menu).json()
    john_order = place_order(client, john_headers, menu).json()

    # even with ?customer_id=john, Maria gets only her own orders
    orders = client.get(f"/orders?customer_id={john_id}", headers=maria_headers).json()
    assert orders == []
    assert [o["id"] for o in client.get("/orders", headers=maria_headers).json()] == [maria_order["id"]]
    assert len(client.get("/orders", headers=admin_headers).json()) == 2

    assert client.get(f"/orders/{maria_order['id']}", headers=maria_headers).status_code == 200
    assert client.get(f"/orders/{john_order['id']}", headers=maria_headers).status_code == 403
    assert client.get(f"/orders/{john_order['id']}/history", headers=maria_headers).status_code == 403


def test_customer_can_only_cancel_own_order(client, maria, john, admin_headers, menu):
    maria_headers, _ = maria
    john_headers, _ = john
    maria_order = place_order(client, maria_headers, menu).json()
    john_order = place_order(client, john_headers, menu).json()

    assert set_status(client, maria_order["id"], "confirmed", maria_headers).status_code == 403
    assert set_status(client, john_order["id"], "cancelled", maria_headers).status_code == 403
    assert set_status(client, maria_order["id"], "cancelled", maria_headers).status_code == 200
    # John's order was not touched
    assert client.get(f"/orders/{john_order['id']}", headers=admin_headers).json()["status"] == "pending"


def test_only_admin_deletes_orders(client, maria, admin_headers, menu):
    maria_headers, _ = maria
    order = place_order(client, maria_headers, menu).json()
    set_status(client, order["id"], "cancelled", maria_headers)
    assert client.delete(f"/orders/{order['id']}", headers=maria_headers).status_code == 403
    assert client.delete(f"/orders/{order['id']}", headers=admin_headers).status_code == 204


# ---------- reviews: only the order owner ----------

def test_only_order_owner_can_review(client, maria, john, admin_headers, owner, courier, menu):
    maria_headers, _ = maria
    john_headers, _ = john
    order = place_order(client, maria_headers, menu).json()
    deliver(client, order["id"], owner[0], courier[0])

    url = f"/orders/{order['id']}/review"
    assert client.post(url, json={"rating": 5}).status_code == 401
    assert client.post(url, json={"rating": 1}, headers=john_headers).status_code == 403
    assert client.post(url, json={"rating": 1}, headers=admin_headers).status_code == 403
    assert client.post(url, json={"rating": 1}, headers=owner[0]).status_code == 403
    assert client.post(url, json={"rating": 5, "comment": "Great"}, headers=maria_headers).status_code == 201
    assert client.post(url, json={"rating": 4}, headers=maria_headers).status_code == 409  # only one review

    # reading reviews is public
    review = client.get(url).json()
    assert review["rating"] == 5
    assert review["customer_name"] == "Test User"
