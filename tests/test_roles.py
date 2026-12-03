"""Restaurant owners and couriers: role checks (RBAC) together with ownership checks."""

from tests.conftest import deliver, make_staff, place_order, set_status


def other_restaurant(client, admin_headers):
    """A restaurant that does NOT belong to the "owner" fixture."""
    restaurant = client.post(
        "/restaurants", json={"name": "Sushi Corner", "cuisine_type": "Japanese", "address": "5 Lake Road"},
        headers=admin_headers,
    ).json()
    item = client.post(f"/restaurants/{restaurant['id']}/menu-items", json={"name": "Roll", "price": 7},
                       headers=admin_headers).json()
    return restaurant["id"], [item["id"]]


# ---------- restaurant owner ----------

def test_owner_manages_only_own_restaurant(client, admin_headers, owner, menu):
    owner_headers, _ = owner
    my_id, _ = menu
    other_id, _ = other_restaurant(client, admin_headers)

    assert client.patch(f"/restaurants/{my_id}", json={"is_open": False}, headers=owner_headers).status_code == 200
    assert client.patch(f"/restaurants/{other_id}", json={"is_open": False}, headers=owner_headers).status_code == 403
    # an owner cannot give the restaurant to someone else
    assert client.patch(f"/restaurants/{my_id}", json={"owner_id": None}, headers=owner_headers).status_code == 403

    item = {"name": "Milkshake", "price": 3, "category": "Drinks"}
    assert client.post(f"/restaurants/{my_id}/menu-items", json=item, headers=owner_headers).status_code == 201
    assert client.post(f"/restaurants/{other_id}/menu-items", json=item, headers=owner_headers).status_code == 403


def test_owner_id_must_be_an_owner(client, admin_headers, maria):
    headers, _ = maria
    customer_user_id = client.get("/auth/me", headers=headers).json()["id"]
    body = {"name": "X", "cuisine_type": "Y", "address": "Z", "owner_id": customer_user_id}
    assert client.post("/restaurants", json=body, headers=admin_headers).status_code == 400


def test_owner_sees_and_handles_only_own_restaurant_orders(client, admin_headers, owner, maria, menu):
    owner_headers, _ = owner
    maria_headers, _ = maria
    my_order = place_order(client, maria_headers, menu).json()
    other_order = place_order(client, maria_headers, other_restaurant(client, admin_headers)).json()

    assert [o["id"] for o in client.get("/orders", headers=owner_headers).json()] == [my_order["id"]]
    assert client.get(f"/orders/{other_order['id']}", headers=owner_headers).status_code == 403
    assert set_status(client, other_order["id"], "confirmed", owner_headers).status_code == 403

    assert set_status(client, my_order["id"], "confirmed", owner_headers).status_code == 200
    # the owner does not deliver: "delivering" is the courier's step
    assert set_status(client, my_order["id"], "preparing", owner_headers).status_code == 200
    assert set_status(client, my_order["id"], "delivering", owner_headers).status_code == 403


def test_owner_and_courier_cannot_place_orders(client, owner, courier, menu):
    assert place_order(client, owner[0], menu).status_code == 403
    assert place_order(client, courier[0], menu).status_code == 403


# ---------- courier ----------

def test_courier_takes_and_delivers_an_order(client, owner, courier, maria, menu):
    owner_headers, _ = owner
    courier_headers, _ = courier
    maria_headers, _ = maria
    order = place_order(client, maria_headers, menu).json()

    # a pending order is not available yet: the restaurant has not confirmed it
    assert client.get("/orders/available", headers=courier_headers).json() == []
    assert client.get(f"/orders/{order['id']}", headers=courier_headers).status_code == 403

    set_status(client, order["id"], "confirmed", owner_headers)
    assert [o["id"] for o in client.get("/orders/available", headers=courier_headers).json()] == [order["id"]]

    assert client.put(f"/orders/{order['id']}/courier", json={}, headers=courier_headers).status_code == 200
    assert client.get("/orders/available", headers=courier_headers).json() == []
    assert client.get(f"/orders/{order['id']}", headers=courier_headers).json()["courier_name"] == "Daniyar"

    # the courier cannot confirm or prepare: that is the restaurant's job
    assert set_status(client, order["id"], "preparing", courier_headers).status_code == 403
    set_status(client, order["id"], "preparing", owner_headers)
    assert set_status(client, order["id"], "delivering", courier_headers).status_code == 200
    assert set_status(client, order["id"], "delivered", courier_headers).status_code == 200

    # the history says who made every change
    history = client.get(f"/orders/{order['id']}/history", headers=maria_headers).json()
    assert [(h["new_status"], h["changed_by_role"]) for h in history] == [
        ("pending", "customer"), ("confirmed", "owner"), ("preparing", "owner"),
        ("delivering", "courier"), ("delivered", "courier"),
    ]


def test_courier_rules(client, admin_headers, owner, courier, maria, john, menu):
    owner_headers, _ = owner
    courier_headers, courier_user = courier
    first = place_order(client, maria[0], menu).json()
    second = place_order(client, john[0], menu).json()
    for order in (first, second):
        set_status(client, order["id"], "confirmed", owner_headers)

    # a courier cannot assign an order to another courier
    other_headers, other_user = make_staff(client, admin_headers, "courier", "courier2@test.com", name="Aruzhan", phone="+7-2")
    url = f"/orders/{first['id']}/courier"
    assert client.put(url, json={"courier_id": other_user["courier_id"]}, headers=courier_headers).status_code == 403

    # a courier who is off shift cannot take orders (new courier accounts start off shift)
    assert client.put(url, json={}, headers=other_headers).status_code == 409

    # one order at a time
    assert client.put(url, json={}, headers=courier_headers).status_code == 200
    assert client.put(f"/orders/{second['id']}/courier", json={}, headers=courier_headers).status_code == 409
    # cannot end the shift during a delivery
    assert client.patch("/couriers/me", json={"is_available": False}, headers=courier_headers).status_code == 409

    # customers and owners cannot assign couriers
    assert client.put(f"/orders/{second['id']}/courier", json={}, headers=owner_headers).status_code == 403


def test_courier_endpoints_are_for_couriers(client, maria):
    headers, _ = maria
    assert client.get("/couriers/me", headers=headers).status_code == 403
    assert client.get("/orders/available", headers=headers).status_code == 403


# ---------- money rules ----------

def test_minimum_order_amount(client, admin_headers, maria, menu):
    restaurant_id, _ = menu
    client.patch(f"/restaurants/{restaurant_id}", json={"min_order_amount": 20}, headers=admin_headers)
    response = place_order(client, maria[0], menu)  # 2 x 6.50 = 13.00 < 20.00
    assert response.status_code == 400
    assert "minimum order" in response.json()["detail"]


# ---------- statistics ----------

def test_statistics(client, admin_headers, owner, courier, maria, menu):
    owner_headers, _ = owner
    restaurant_id, _ = menu
    order = place_order(client, maria[0], menu).json()
    deliver(client, order["id"], owner_headers, courier[0])
    place_order(client, maria[0], menu)  # a second, still pending order

    stats = client.get(f"/restaurants/{restaurant_id}/stats", headers=owner_headers).json()
    assert stats["total_orders"] == 2
    assert stats["active_orders"] == 1
    assert stats["revenue"] == 14.0
    assert stats["popular_items"] == [{"name": "Cheeseburger", "quantity": 4}]

    overview = client.get("/stats/overview", headers=admin_headers).json()
    assert overview["delivered_orders"] == 1
    assert overview["top_restaurants"][0]["name"] == "Burger House"

    # an owner cannot see the statistics of another restaurant
    other_id, _ = other_restaurant(client, admin_headers)
    assert client.get(f"/restaurants/{other_id}/stats", headers=owner_headers).status_code == 403


# ---------- search, sorting and pagination ----------

def test_restaurant_search_sort_and_pagination(client, admin_headers, menu):
    other_restaurant(client, admin_headers)
    assert [r["name"] for r in client.get("/restaurants?search=sushi").json()] == ["Sushi Corner"]
    assert [r["name"] for r in client.get("/restaurants?sort=name").json()] == ["Burger House", "Sushi Corner"]
    assert [r["name"] for r in client.get("/restaurants?sort=name&limit=1&offset=1").json()] == ["Sushi Corner"]
    assert client.get("/restaurants?limit=0").status_code == 422
    assert client.get("/restaurants?sort=price").status_code == 422


def test_restaurant_list_shows_ratings(client, owner, courier, maria, menu):
    order = place_order(client, maria[0], menu).json()
    deliver(client, order["id"], owner[0], courier[0])
    client.post(f"/orders/{order['id']}/review", json={"rating": 4}, headers=maria[0])
    restaurant = client.get("/restaurants").json()[0]
    assert (restaurant["average_rating"], restaurant["review_count"]) == (4.0, 1)
