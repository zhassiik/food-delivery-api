"""
Add sample data, so the app can be tried right away.

Run after "alembic upgrade head":
    python -m app.seed

Every part is added only if it is missing (restaurants are matched by name),
so running it again is safe, also on a database that already has data.

Prices are in tenge (₸). Menus and addresses are real Almaty places; the delivery fees and
minimum orders are example values chosen by us.

Sample accounts (log in with the email or the username):
    admin     admin@fooddelivery.com    / admin12345    (or the ADMIN_PASSWORD environment variable)
    owner     owner@fooddelivery.com    / owner12345    (owns Bahandi and Doner na Abaya)
    courier   courier@fooddelivery.com  / courier12345  (courier profile "Daniyar Seitkali")
    customer  alex@example.com          / alex12345     (customer "Alex Johnson")
"""

from sqlalchemy import or_, select

from app.config import settings
from app.database import SessionLocal
from app.models import Courier, Customer, MenuItem, Restaurant, User
from app.security import hash_password

# name, cuisine, address, delivery fee, minimum order, menu: (category, name, price, description)
SAMPLE_RESTAURANTS = [
    ("Bahandi", "Burgers", "Алматы, Абай даңғылы 109в, Globus", 500, 2000, [
        ("Бургерлер", "Бургер говядина", 1650, "сиыр етінен жасалған котлет"),
        ("Бургерлер", "Чизбургер говядина", 1900, "сиыр етінен жасалған котлет, ірімшік"),
        ("Гарнирлер", "Картофель фри", 750, ""),
        ("Сусындар", "Coca-Cola 0,5 л", 600, ""),
    ]),
    ("Doner na Abaya", "Doner", "Алматы, Абай даңғылы 15", 400, 2000, [
        ("Донерлер", "Донер 1 куриный", 2095, ""),
        ("Донерлер", "Донер 1 говяжий", 2495, ""),
        ("Комбо", "Комбо Донер куриный", 2590, ""),
        ("Сусындар", "Coca-Cola 0,5 л", 695, ""),
    ]),
    ("Okadzaki", "Sushi & Pizza", "Алматы, Розыбакиев көшесі 336/5", 700, 4000, [
        ("Роллдар", "Филадельфия", 3600, "албырт, Филадельфия ірімшігі"),
        ("Роллдар", "Лосось Темпура", 2800, "албырт, Филадельфия ірімшігі, қияр, кепкен нан ұнтағы"),
        ("Пицца", "Пепперони", 3300, "томат соусы, моцарелла, пепперони"),
        ("Пицца", "Маргарита", 2900, "томат соусы, моцарелла, қызанақ"),
    ]),
    ("Popeyes", "Fried Chicken", "Алматы, Абай даңғылы 44А, Promenade", 600, 3000, [
        ("Комбо", "Чикен Сандвич Комбо", 3400, "тауық сэндвичі, каджун картобы, соус, сусын"),
        ("Комбо", "Острые крылышки Комбо (4 дана)", 3150, "ащы тауық қанаттары, каджун картобы, соус, сусын"),
        ("Тауық тағамдары", "Тендерсы (2 дана)", 1350, ""),
        ("Тауық тағамдары", "Наггетсы (4 дана)", 950, ""),
    ]),
]

# Restaurants managed by the sample owner account
OWNER_RESTAURANTS = ["Bahandi", "Doner na Abaya"]


def add_sample_data(db):
    for name, cuisine, address, fee, minimum, menu in SAMPLE_RESTAURANTS:
        if db.scalar(select(Restaurant).where(Restaurant.name == name)) is not None:
            continue
        restaurant = Restaurant(name=name, cuisine_type=cuisine, address=address,
                                delivery_fee=fee, min_order_amount=minimum)
        restaurant.menu_items = [
            MenuItem(category=category, name=item, price=price, description=description)
            for category, item, price, description in menu
        ]
        db.add(restaurant)
        print(f"Restaurant added: {name} ({len(menu)} menu items)")

    if db.scalar(select(Customer).where(Customer.phone == "+1-555-0100")) is None:
        db.add(Customer(name="Alex Johnson", phone="+1-555-0100", address="100 Elm Street, Apt 4"))

    # One courier is on shift, the other one is off today
    for name, phone, available in [("Daniyar Seitkali", "+7-701-555-0101", True),
                                   ("Aruzhan Bekova", "+7-701-555-0102", False)]:
        if db.scalar(select(Courier).where(Courier.phone == phone)) is None:
            db.add(Courier(name=name, phone=phone, is_available=available))
    db.commit()


def add_account(db, email, username, password, role, **links):
    """Create the account only if its email and username are not used yet."""
    if db.scalar(select(User).where(or_(User.email == email, User.username == username))) is not None:
        return None
    user = User(email=email, username=username, password_hash=hash_password(password), role=role, **links)
    db.add(user)
    # Send the INSERT now (the session has autoflush=False), so the next queries can find this user
    db.flush()
    print(f"Account added: {email} ({role})")
    return user


def add_sample_users(db):
    # Admins cannot register through the API, so the first admin is created here
    add_account(db, "admin@fooddelivery.com", "admin", settings.admin_password, "admin")

    alex = db.scalar(select(Customer).where(Customer.phone == "+1-555-0100"))
    if alex is not None and alex.user is None:
        add_account(db, "alex@example.com", "alex", "alex12345", "customer", customer=alex)

    add_account(db, "owner@fooddelivery.com", "owner", "owner12345", "owner")
    owner = db.scalar(select(User).where(User.email == "owner@fooddelivery.com"))
    if owner is not None and owner.role == "owner":
        for name in OWNER_RESTAURANTS:
            restaurant = db.scalar(select(Restaurant).where(Restaurant.name == name))
            if restaurant is not None and restaurant.owner_id is None:
                restaurant.owner = owner

    daniyar = db.scalar(select(Courier).where(Courier.phone == "+7-701-555-0101"))
    if daniyar is not None and daniyar.user_id is None:
        add_account(db, "courier@fooddelivery.com", "daniyar", "courier12345", "courier", courier=daniyar)

    db.commit()


def seed():
    db = SessionLocal()
    try:
        add_sample_data(db)
        add_sample_users(db)
    finally:
        db.close()


if __name__ == "__main__":
    seed()
