import { useState } from "react";
import { Link } from "react-router-dom";

import { request } from "../../api";
import Alert from "../../components/Alert";
import { Empty, PageState } from "../../components/PageState";
import { useAction, useApi } from "../../hooks";
import { useToast } from "../../ToastContext";
import { formatPrice } from "../../utils";

const EMPTY_FORM = { name: "", cuisine_type: "", address: "", delivery_fee: "0", min_order_amount: "0", owner_id: "" };

// Admin: all restaurants with their owners; create, open/close, delete
export default function AdminRestaurantsPage() {
  const toast = useToast();
  const restaurants = useApi("/restaurants?limit=100");
  const owners = useApi("/users?role=owner&limit=100");
  const ownerName = (id) => owners.data?.find((u) => u.id === id)?.username;

  async function toggleOpen(r) {
    try {
      await request(`/restaurants/${r.id}`, { method: "PATCH", body: { is_open: !r.is_open } });
      toast.success(`${r.name} is now ${r.is_open ? "closed" : "open"}`);
      restaurants.reload({ silent: true });
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function remove(r) {
    if (!window.confirm(`Delete ${r.name} and its menu?`)) return;
    try {
      await request(`/restaurants/${r.id}`, { method: "DELETE" });
      toast.success(`${r.name} deleted`);
      restaurants.reload({ silent: true });
    } catch (err) {
      toast.error(err.message); // 409: it has orders -> close it instead
    }
  }

  return (
    <>
      <h1>Restaurants</h1>
      <div className="two-columns wide-left">
        <PageState loading={restaurants.loading} error={restaurants.error} onRetry={restaurants.reload}>
          {restaurants.data?.length === 0 ? (
            <Empty title="No restaurants yet">Create the first one.</Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Restaurant</th><th>Owner</th><th>Fees</th><th>Status</th><th></th></tr>
                </thead>
                <tbody>
                  {(restaurants.data || []).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link to={`/restaurants/${r.id}`}><strong>{r.name}</strong></Link>
                        <div className="muted small">{r.cuisine_type} &middot; {r.address}</div>
                      </td>
                      <td className="small">{r.owner_id ? ownerName(r.owner_id) || `#${r.owner_id}` : <span className="muted">—</span>}</td>
                      <td className="small nowrap">
                        {formatPrice(r.delivery_fee)}
                        <div className="muted">min {formatPrice(r.min_order_amount)}</div>
                      </td>
                      <td>
                        <button className={`badge as-button ${r.is_open ? "badge-delivered" : "badge-cancelled"}`} onClick={() => toggleOpen(r)}
                          title="Click to open / close">
                          {r.is_open ? "open" : "closed"}
                        </button>
                      </td>
                      <td className="nowrap right">
                        <Link to={`/manage/restaurants/${r.id}`} className="btn btn-light btn-sm">Manage</Link>{" "}
                        <button className="btn btn-light btn-sm" onClick={() => remove(r)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PageState>
        <CreateRestaurantForm owners={owners.data || []} onCreated={() => restaurants.reload({ silent: true })} />
      </div>
    </>
  );
}

function CreateRestaurantForm({ owners, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");

  const [create, creating] = useAction(async () => {
    setError("");
    try {
      const created = await request("/restaurants", {
        method: "POST",
        body: {
          ...form,
          delivery_fee: Number(form.delivery_fee),
          min_order_amount: Number(form.min_order_amount),
          owner_id: form.owner_id ? Number(form.owner_id) : null,
        },
      });
      toast.success(`${created.name} created`);
      setForm(EMPTY_FORM);
      onCreated();
    } catch (err) {
      setError(err.message);
    }
  });

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  return (
    <aside className="card">
      <h2>New restaurant</h2>
      <form className="form" onSubmit={(event) => { event.preventDefault(); create(); }}>
        <Alert>{error}</Alert>
        <label>Name<input name="name" value={form.name} onChange={change} required maxLength={100} /></label>
        <label>Cuisine<input name="cuisine_type" value={form.cuisine_type} onChange={change} required maxLength={50} /></label>
        <label>Address<input name="address" value={form.address} onChange={change} required maxLength={200} /></label>
        <div className="form-row">
          <label>Delivery fee<input type="number" step="0.01" min="0" max="100000" name="delivery_fee" value={form.delivery_fee} onChange={change} required /></label>
          <label>Min. order<input type="number" step="0.01" min="0" max="100000" name="min_order_amount" value={form.min_order_amount} onChange={change} required /></label>
        </div>
        <label>Owner
          <select name="owner_id" value={form.owner_id} onChange={change}>
            <option value="">— no owner yet —</option>
            {owners.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
          </select>
        </label>
        <button className="btn" disabled={creating}>{creating ? "Creating..." : "Create restaurant"}</button>
      </form>
    </aside>
  );
}
