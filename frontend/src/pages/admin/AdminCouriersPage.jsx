import { Link } from "react-router-dom";

import { request } from "../../api";
import { Empty, PageState } from "../../components/PageState";
import { useApi } from "../../hooks";
import { useToast } from "../../ToastContext";

// Admin: all couriers, who is on shift, which ones have a login account
export default function AdminCouriersPage() {
  const toast = useToast();
  const couriers = useApi("/couriers", { poll: 30000 });

  async function run(promise, text) {
    try {
      await promise;
      toast.success(text);
      couriers.reload({ silent: true });
    } catch (err) {
      toast.error(err.message); // 409: busy with a delivery
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Couriers</h1>
          <p className="muted small">New courier accounts are created on the <Link to="/admin/users">Users</Link> page.</p>
        </div>
      </div>
      <PageState loading={couriers.loading} error={couriers.error} onRetry={couriers.reload}>
        {couriers.data?.length === 0 ? (
          <Empty title="No couriers yet" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Courier</th><th>Phone</th><th>Account</th><th>Shift</th><th></th></tr>
              </thead>
              <tbody>
                {(couriers.data || []).map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td className="small">{c.phone}</td>
                    <td className="small">{c.user_id ? "yes" : <span className="muted">no login</span>}</td>
                    <td>
                      <button
                        className={`badge as-button ${c.is_available ? "badge-delivered" : "badge-cancelled"}`}
                        title="Click to change"
                        onClick={() => run(
                          request(`/couriers/${c.id}`, { method: "PATCH", body: { is_available: !c.is_available } }),
                          `${c.name} is ${c.is_available ? "off" : "on"} shift`,
                        )}
                      >
                        {c.is_available ? "on shift" : "off shift"}
                      </button>
                    </td>
                    <td className="right">
                      <button
                        className="btn btn-light btn-sm"
                        onClick={() => window.confirm(`Delete courier ${c.name}?`) &&
                          run(request(`/couriers/${c.id}`, { method: "DELETE" }), `${c.name} deleted`)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PageState>
    </>
  );
}
