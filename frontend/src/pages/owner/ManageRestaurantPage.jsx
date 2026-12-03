import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { request } from "../../api";
import { useAuth } from "../../AuthContext";
import Alert from "../../components/Alert";
import { BarList, StatCard } from "../../components/Charts";
import { Empty, PageState } from "../../components/PageState";
import { useAction, useApi } from "../../hooks";
import { useToast } from "../../ToastContext";
import { formatPrice, groupBy } from "../../utils";

// Owner (own restaurants only) or admin (all): statistics, settings and the menu.
// The backend answers 403 if an owner opens someone else's restaurant.
export default function ManageRestaurantPage() {
  const { id } = useParams();
  const restaurant = useApi(`/restaurants/${id}`);
  const stats = useApi(`/restaurants/${id}/stats`);

  return (
    <>
      <Link to={`/restaurants/${id}`} className="muted small">&larr; Public page</Link>
      <PageState loading={restaurant.loading} error={restaurant.error || stats.error}>
        {restaurant.data && (
          <>
            <h1>{restaurant.data.name}</h1>
            <Stats stats={stats.data} />
            <div className="two-columns wide-right">
              <MenuEditor restaurantId={restaurant.data.id} onChange={stats.reload} />
              <Settings restaurant={restaurant.data} onSaved={restaurant.setData} />
            </div>
          </>
        )}
      </PageState>
    </>
  );
}

function Stats({ stats }) {
  if (!stats) return null;
  return (
    <>
      <div className="stat-grid">
        <StatCard label="Orders" value={stats.total_orders} hint={`${stats.active_orders} active now`} />
        <StatCard label="Revenue" value={formatPrice(stats.revenue)} hint="delivered orders" />
        <StatCard label="Average order" value={stats.average_order_value ? formatPrice(stats.average_order_value) : "—"} />
        <StatCard label="Rating" value={stats.average_rating ? stats.average_rating.toFixed(1) : "—"} hint={`${stats.review_count} reviews`} />
      </div>
      <div className="two-columns even">
        <section className="card">
          <h2>Orders by status</h2>
          <BarList rows={stats.orders_by_status.map((s) => ({ label: s.status, value: s.count, className: `fill-${s.status}` }))} />
        </section>
        <section className="card">
          <h2>Best sellers</h2>
          <BarList rows={stats.popular_items.map((i) => ({ label: i.name, value: i.quantity, text: `${i.quantity} sold` }))} />
        </section>
      </div>
    </>
  );
}

function Settings({ restaurant, onSaved }) {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const owners = useApi(isAdmin ? "/users?role=owner" : null);
  const [form, setForm] = useState(restaurant);
  const [error, setError] = useState("");

  useEffect(() => setForm(restaurant), [restaurant]);

  const [save, saving] = useAction(async () => {
    setError("");
    const body = {
      name: form.name,
      cuisine_type: form.cuisine_type,
      address: form.address,
      is_open: form.is_open,
      delivery_fee: Number(form.delivery_fee),
      min_order_amount: Number(form.min_order_amount),
    };
    if (isAdmin) body.owner_id = form.owner_id ? Number(form.owner_id) : null; // only an admin may change it
    try {
      onSaved(await request(`/restaurants/${restaurant.id}`, { method: "PATCH", body }));
      toast.success("Settings saved");
    } catch (err) {
      setError(err.message);
    }
  });

  const change = (event) => {
    const { name, type, checked, value } = event.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  return (
    <aside className="card">
      <h2>Settings</h2>
      <form className="form" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <Alert>{error}</Alert>
        <label className="checkbox switch">
          <input type="checkbox" name="is_open" checked={form.is_open} onChange={change} />
          {form.is_open ? "Open — accepting orders" : "Closed — not accepting orders"}
        </label>
        <label>Name<input name="name" value={form.name} onChange={change} required maxLength={100} /></label>
        <label>Cuisine<input name="cuisine_type" value={form.cuisine_type} onChange={change} required maxLength={50} /></label>
        <label>Address<input name="address" value={form.address} onChange={change} required maxLength={200} /></label>
        <div className="form-row">
          <label>Delivery fee<input type="number" step="0.01" min="0" max="100000" name="delivery_fee" value={form.delivery_fee} onChange={change} required /></label>
          <label>Minimum order<input type="number" step="0.01" min="0" max="100000" name="min_order_amount" value={form.min_order_amount} onChange={change} required /></label>
        </div>
        {isAdmin && (
          <label>Owner
            <select name="owner_id" value={form.owner_id ?? ""} onChange={change}>
              <option value="">— no owner —</option>
              {(owners.data || []).map((u) => <option key={u.id} value={u.id}>{u.username} ({u.email})</option>)}
            </select>
          </label>
        )}
        <button className="btn" disabled={saving}>{saving ? "Saving..." : "Save settings"}</button>
      </form>
    </aside>
  );
}

const EMPTY_ITEM = { name: "", description: "", category: "", price: "" };

function MenuEditor({ restaurantId, onChange }) {
  const toast = useToast();
  const menu = useApi(`/restaurants/${restaurantId}/menu-items`);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [error, setError] = useState("");
  const groups = groupBy(menu.data || [], "category");

  const [addItem, adding] = useAction(async () => {
    setError("");
    try {
      await request(`/restaurants/${restaurantId}/menu-items`, {
        method: "POST",
        body: { ...form, category: form.category || "Main", price: Number(form.price) },
      });
      setForm({ ...EMPTY_ITEM, category: form.category }); // keep the category for the next item
      toast.success(`${form.name} added`);
      menu.reload({ silent: true });
    } catch (err) {
      setError(err.message);
    }
  });

  async function update(item, changes, text) {
    try {
      await request(`/menu-items/${item.id}`, { method: "PATCH", body: changes });
      toast.success(text);
      menu.reload({ silent: true });
      onChange();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function remove(item) {
    if (!window.confirm(`Delete "${item.name}" from the menu?`)) return;
    try {
      await request(`/menu-items/${item.id}`, { method: "DELETE" });
      toast.success(`${item.name} deleted`);
      menu.reload({ silent: true });
    } catch (err) {
      toast.error(err.message); // 409 if it is in an active order
    }
  }

  function editPrice(item) {
    const value = window.prompt(`New price for ${item.name}:`, item.price);
    if (value === null) return;
    update(item, { price: Number(value) }, "Price updated");
  }

  return (
    <section>
      <h2>Menu</h2>
      <form className="card form add-item" onSubmit={(event) => { event.preventDefault(); addItem(); }}>
        <strong>Add a dish</strong>
        <Alert>{error}</Alert>
        <div className="form-row">
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={100} />
          <input placeholder="Category (e.g. Drinks)" list="categories" value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={50} />
          <input placeholder="Price, ₸" type="number" step="1" min="1" value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })} required />
        </div>
        <input placeholder="Description (optional)" value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={300} />
        <datalist id="categories">
          {groups.map(([name]) => <option key={name} value={name} />)}
        </datalist>
        <button className="btn btn-sm" disabled={adding}>{adding ? "Adding..." : "Add to menu"}</button>
      </form>

      <PageState loading={menu.loading} error={menu.error}>
        {groups.length === 0 && <Empty title="No dishes yet">Add the first one above.</Empty>}
        {groups.map(([category, items]) => (
          <div key={category} className="menu-group">
            <h3 className="muted">{category}</h3>
            <div className="table-wrap">
              <table>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className={item.is_available ? "" : "unavailable"}>
                      <td>
                        <strong>{item.name}</strong>
                        <div className="muted small">{item.description}</div>
                      </td>
                      <td className="nowrap">
                        <button className="link-button" onClick={() => editPrice(item)} title="Change price">
                          {formatPrice(item.price)}
                        </button>
                      </td>
                      <td className="nowrap">
                        <label className="checkbox small">
                          <input type="checkbox" checked={item.is_available}
                            onChange={(e) => update(item, { is_available: e.target.checked },
                              e.target.checked ? `${item.name} is available` : `${item.name} is sold out`)} />
                          available
                        </label>
                      </td>
                      <td className="nowrap right">
                        <button className="btn btn-light btn-sm" onClick={() => remove(item)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </PageState>
    </section>
  );
}
