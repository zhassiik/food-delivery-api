import { useState } from "react";
import { Link } from "react-router-dom";

import { withQuery } from "../api";
import { Empty, PageState } from "../components/PageState";
import Stars from "../components/Stars";
import { useApi, useDebounce } from "../hooks";
import { formatPrice } from "../utils";

const SORTS = [
  ["name", "Name"],
  ["rating", "Top rated"],
  ["delivery_fee", "Lowest delivery fee"],
  ["newest", "Newest"],
];

// The start page: search, filter and sort restaurants (all done by the backend with query parameters)
export default function RestaurantsPage() {
  const [search, setSearch] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [sort, setSort] = useState("name");
  const [openOnly, setOpenOnly] = useState(false);

  const debouncedSearch = useDebounce(search);
  const cuisines = useApi("/restaurants/cuisines");
  const path = withQuery("/restaurants", {
    search: debouncedSearch.trim(),
    cuisine_type: cuisine,
    sort,
    is_open: openOnly ? "true" : "",
  });
  const { data: restaurants, loading, error, reload } = useApi(path);

  return (
    <>
      <div className="hero">
        <h1>Hungry? Order from your favourite places</h1>
        <p className="muted">Fresh food, delivered by our couriers. Track every order live.</p>
        <input
          className="search"
          type="search"
          placeholder="Search restaurants or cuisines..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="toolbar">
        <div className="chips">
          <button className={`chip ${cuisine === "" ? "active" : ""}`} onClick={() => setCuisine("")}>All</button>
          {(cuisines.data || []).map((name) => (
            <button key={name} className={`chip ${cuisine === name ? "active" : ""}`} onClick={() => setCuisine(name)}>
              {name}
            </button>
          ))}
        </div>
        <div className="filters">
          <label className="checkbox">
            <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Open now
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      <PageState loading={loading && !restaurants} error={error} onRetry={reload}>
        {restaurants && restaurants.length === 0 ? (
          <Empty title="No restaurants found">Try another search or remove the filters.</Empty>
        ) : (
          <div className="grid">
            {(restaurants || []).map((restaurant) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>
        )}
      </PageState>
    </>
  );
}

function RestaurantCard({ restaurant }) {
  return (
    <Link to={`/restaurants/${restaurant.id}`} className={`card restaurant-card ${restaurant.is_open ? "" : "closed"}`}>
      <div className="restaurant-cover" data-letter={restaurant.name[0]}>
        {!restaurant.is_open && <span className="badge badge-cancelled">closed</span>}
      </div>
      <div className="restaurant-card-top">
        <h3>{restaurant.name}</h3>
        {restaurant.average_rating !== null ? (
          <span className="small">
            <Stars value={restaurant.average_rating} /> {restaurant.average_rating.toFixed(1)}
          </span>
        ) : (
          <span className="muted small">new</span>
        )}
      </div>
      <p className="muted small">{restaurant.cuisine_type} &middot; {restaurant.address}</p>
      <p className="small">
        {restaurant.delivery_fee > 0 ? `Delivery ${formatPrice(restaurant.delivery_fee)}` : "Free delivery"}
        {restaurant.min_order_amount > 0 && <span className="muted"> &middot; min. {formatPrice(restaurant.min_order_amount)}</span>}
      </p>
    </Link>
  );
}
