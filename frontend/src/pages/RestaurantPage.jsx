import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { request, withQuery } from "../api";
import { useAuth } from "../AuthContext";
import { useCart } from "../CartContext";
import Alert from "../components/Alert";
import { Empty, PageState } from "../components/PageState";
import Stars from "../components/Stars";
import { useAction, useApi } from "../hooks";
import { useToast } from "../ToastContext";
import { formatDate, formatPrice, groupBy } from "../utils";

const REVIEWS_PAGE = 5;

// One restaurant: menu grouped by category, cart, rating and reviews.
// Anyone can look; only a logged-in customer can order.
export default function RestaurantPage() {
  const { id } = useParams();
  const { user, hasRole } = useAuth();
  const restaurant = useApi(`/restaurants/${id}`);
  const menu = useApi(`/restaurants/${id}/menu-items`);
  const rating = useApi(`/restaurants/${id}/rating`);
  const [category, setCategory] = useState("");

  const canManage = hasRole("admin") || (hasRole("owner") && restaurant.data?.owner_id === user.id);
  const r = restaurant.data;
  const groups = groupBy(menu.data || [], "category");
  const shownGroups = category ? groups.filter(([name]) => name === category) : groups;

  return (
    <PageState loading={restaurant.loading || menu.loading} error={restaurant.error || menu.error}>
      {r && (
        <>
          <Link to="/" className="muted small">&larr; All restaurants</Link>
          <div className="page-header">
            <div>
              <h1>{r.name}</h1>
              <p className="muted">{r.cuisine_type} &middot; {r.address}</p>
              <p className="small">
                {r.delivery_fee > 0 ? `Delivery ${formatPrice(r.delivery_fee)}` : "Free delivery"}
                {r.min_order_amount > 0 && <> &middot; minimum order {formatPrice(r.min_order_amount)}</>}
              </p>
            </div>
            <div className="rating-box">
              {rating.data && rating.data.average_rating !== null ? (
                <>
                  <span className="rating-number">{rating.data.average_rating.toFixed(1)}</span>
                  <Stars value={rating.data.average_rating} />
                  <span className="muted small">{rating.data.review_count} reviews</span>
                </>
              ) : (
                <span className="muted small">No reviews yet</span>
              )}
              {canManage && <Link to={`/manage/restaurants/${r.id}`} className="btn btn-light btn-sm">Manage</Link>}
            </div>
          </div>

          {!r.is_open && <Alert type="warning">This restaurant is closed now. You can look at the menu, but not order.</Alert>}

          <div className="two-columns">
            <section>
              {groups.length > 1 && (
                <div className="chips sticky-chips">
                  <button className={`chip ${category === "" ? "active" : ""}`} onClick={() => setCategory("")}>All</button>
                  {groups.map(([name]) => (
                    <button key={name} className={`chip ${category === name ? "active" : ""}`} onClick={() => setCategory(name)}>
                      {name}
                    </button>
                  ))}
                </div>
              )}
              {groups.length === 0 && <Empty title="The menu is empty" />}
              {shownGroups.map(([name, items]) => (
                <div key={name} className="menu-group">
                  <h2>{name}</h2>
                  <div className="list">
                    {items.map((item) => <MenuItemRow key={item.id} item={item} restaurant={r} />)}
                  </div>
                </div>
              ))}
            </section>
            <aside>
              <CartBox restaurant={r} />
            </aside>
          </div>

          <Reviews restaurantId={r.id} />
        </>
      )}
    </PageState>
  );
}

function MenuItemRow({ item, restaurant }) {
  const { user } = useAuth();
  const cart = useCart();
  const quantity = cart.quantityOf(item.id);
  const canOrder = (!user || user.role === "customer") && item.is_available && restaurant.is_open;

  return (
    <div className={`card menu-item ${item.is_available ? "" : "unavailable"}`}>
      <div>
        <h3>{item.name}</h3>
        {item.description && <p className="muted small">{item.description}</p>}
        <strong>{formatPrice(item.price)}</strong>{" "}
        {!item.is_available && <span className="badge badge-cancelled">sold out</span>}
      </div>
      {canOrder &&
        (quantity === 0 ? (
          <button className="btn btn-sm" onClick={() => cart.add(restaurant, item)}>Add</button>
        ) : (
          <div className="quantity">
            <button className="btn btn-light btn-sm" onClick={() => cart.changeQuantity(item.id, -1)} aria-label="Less">−</button>
            <span>{quantity}</span>
            <button className="btn btn-sm" onClick={() => cart.add(restaurant, item)} aria-label="More">+</button>
          </div>
        ))}
    </div>
  );
}

function CartBox({ restaurant }) {
  const { user } = useAuth();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");

  const isThisRestaurant = cart.cart.restaurant?.id === restaurant.id;
  const lines = isThisRestaurant ? cart.cart.items : [];

  const [placeOrder, busy] = useAction(async () => {
    setError("");
    try {
      const body = {
        restaurant_id: restaurant.id,
        items: lines.map((line) => ({ menu_item_id: line.id, quantity: line.quantity })),
      };
      if (address.trim()) body.delivery_address = address.trim(); // empty = profile address
      // customer_id is not sent: the backend takes it from the JWT token
      const order = await request("/orders", { method: "POST", body });
      cart.clear();
      toast.success(`Order #${order.id} placed!`);
      navigate(`/orders/${order.id}`);
    } catch (err) {
      setError(err.message); // 400 minimum order, 409 restaurant closed / item not available
    }
  });

  if (user && user.role !== "customer") {
    return (
      <div className="card cart">
        <h2>Ordering</h2>
        <p className="muted small">Only customer accounts place orders. You are logged in as {user.role}.</p>
      </div>
    );
  }

  return (
    <div className="card cart">
      <h2>Your order</h2>
      {cart.count > 0 && !isThisRestaurant && (
        <p className="small muted">
          Your cart has food from <Link to={`/restaurants/${cart.cart.restaurant.id}`}>{cart.cart.restaurant.name}</Link>.
        </p>
      )}
      {lines.length === 0 ? (
        <p className="muted small">Your cart is empty. Add something tasty from the menu.</p>
      ) : (
        <>
          {lines.map((line) => (
            <div key={line.id} className="cart-line">
              <span>{line.quantity} &times; {line.name}</span>
              <span>{formatPrice(line.price * line.quantity)}</span>
            </div>
          ))}
          <div className="cart-line muted"><span>Food</span><span>{formatPrice(cart.itemsTotal)}</span></div>
          <div className="cart-line muted"><span>Delivery</span><span>{formatPrice(cart.deliveryFee)}</span></div>
          <div className="cart-line cart-total"><span>Total</span><span>{formatPrice(cart.total)}</span></div>

          {cart.missingForMinimum > 0 && (
            <Alert type="warning">Add {formatPrice(cart.missingForMinimum)} more to reach the minimum order.</Alert>
          )}

          {!user ? (
            <Link to="/login" state={{ from: `/restaurants/${restaurant.id}` }} className="btn btn-block">Log in to order</Link>
          ) : (
            <>
              <label className="small">
                Delivery address <span className="muted">(empty = your profile address)</span>
                <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} />
              </label>
              <Alert>{error}</Alert>
              <button
                className="btn btn-block"
                onClick={placeOrder}
                disabled={busy || cart.missingForMinimum > 0 || !restaurant.is_open}
              >
                {busy ? "Placing order..." : `Place order · ${formatPrice(cart.total)}`}
              </button>
            </>
          )}
          <button className="btn btn-link btn-sm" onClick={cart.clear}>Clear cart</button>
        </>
      )}
    </div>
  );
}

// Reviews with "Show more": the backend returns them page by page (limit / offset)
function Reviews({ restaurantId }) {
  const [limit, setLimit] = useState(REVIEWS_PAGE);
  const { data: reviews, loading, error } = useApi(
    withQuery(`/restaurants/${restaurantId}/reviews`, { limit: limit + 1 }),
  );
  // We ask for one more than we show: if it comes back, there is a next page
  const hasMore = reviews && reviews.length > limit;

  return (
    <section className="reviews">
      <h2>Reviews</h2>
      <PageState loading={loading && !reviews} error={error}>
        {reviews && reviews.length === 0 && <p className="muted">No reviews yet. Order and be the first!</p>}
        <div className="list">
          {(reviews || []).slice(0, limit).map((review) => (
            <div key={review.id} className="card">
              <div className="row-between">
                <strong>{review.customer_name}</strong>
                <Stars value={review.rating} />
              </div>
              <p>{review.comment || <span className="muted">No comment</span>}</p>
              <p className="muted small">{formatDate(review.created_at)}</p>
            </div>
          ))}
        </div>
        {hasMore && (
          <button className="btn btn-light" onClick={() => setLimit(limit + REVIEWS_PAGE)}>Show more reviews</button>
        )}
      </PageState>
    </section>
  );
}
