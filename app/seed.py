"""
Add sample data, so the API can be tried in Swagger right away.

Run once, after "alembic upgrade head":
    python -m app.seed

Sample accounts (for local testing only):
    admin:     admin@fooddelivery.com / admin12345
    customer:  alex@example.com       / alex12345   (linked to customer "Alex Johnson")
"""

from app.database import SessionLocal
from app.models import Courier, Customer, MenuItem, Restaurant, User
from app.security import hash_password


def add_sample_data(db):
    # Do not add the sample data twice
    if db.query(Restaurant).first() is not None:
        print("Restaurants already exist, sample data was not added.")
        return

    pizza_palace = Restaurant(name="Pizza Palace", cuisine_type="Italian", address="12 Main Street", is_open=True)
    sushi_corner = Restaurant(name="Sushi Corner", cuisine_type="Japanese", address="5 Lake Road", is_open=False)

    # Menu items are linked through the relationship, SQLAlchemy fills in restaurant_id
    pizza_palace.menu_items = [
        MenuItem(name="Margherita Pizza", description="Tomato, mozzarella, basil", price=8.5, is_available=True),
        MenuItem(name="Pepperoni Pizza", description="Spicy pepperoni and cheese", price=10.0, is_available=True),
        MenuItem(name="Tiramisu", description="Classic Italian dessert", price=4.5, is_available=False),
    ]
    sushi_corner.menu_items = [
        MenuItem(name="California Roll", description="Crab, avocado, cucumber", price=7.0, is_available=True),
    ]

    customer = Customer(name="Alex Johnson", phone="+1-555-0100", address="100 Elm Street, Apt 4")

    # One courier is working, the other one is off today
    courier_1 = Courier(name="Daniyar Seitkali", phone="+7-701-555-0101", is_available=True)
    courier_2 = Courier(name="Aruzhan Bekova", phone="+7-701-555-0102", is_available=False)

    db.add_all([pizza_palace, sushi_corner, customer, courier_1, courier_2])
    db.commit()
    print("Sample data added: 2 restaurants, 4 menu items, 1 customer, 2 couriers.")


def add_sample_users(db):
    # Do not add the accounts twice
    if db.query(User).first() is not None:
        print("Users already exist, sample accounts were not added.")
        return

    # Admins cannot register through the API, so the first admin is created here
    admin = User(email="admin@fooddelivery.com", password_hash=hash_password("admin12345"), role="admin")
    db.add(admin)

    # Give the sample customer "Alex Johnson" a login, if that customer exists
    alex = db.query(Customer).filter(Customer.phone == "+1-555-0100").first()
    if alex is not None:
        db.add(User(email="alex@example.com", password_hash=hash_password("alex12345"), role="customer", customer=alex))

    db.commit()
    print("Sample accounts added: admin@fooddelivery.com (admin), alex@example.com (customer).")


def seed():
    db = SessionLocal()
    try:
        add_sample_data(db)
        add_sample_users(db)
    finally:
        db.close()


if __name__ == "__main__":
    seed()
