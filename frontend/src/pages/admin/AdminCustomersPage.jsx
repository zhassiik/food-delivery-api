import { request } from "../../api";
import { Empty, PageState } from "../../components/PageState";
import { useApi } from "../../hooks";
import { useToast } from "../../ToastContext";

// Admin: list of all customers (GET /customers is admin-only in the backend)
export default function AdminCustomersPage() {
  const toast = useToast();
  const customers = useApi("/customers");

  async function remove(customer) {
    if (!window.confirm(`Delete ${customer.name}? Their login account is deleted too.`)) return;
    try {
      await request(`/customers/${customer.id}`, { method: "DELETE" });
      toast.success(`${customer.name} deleted`);
      customers.reload({ silent: true });
    } catch (err) {
      toast.error(err.message); // 409 if the customer has orders
    }
  }

  return (
    <>
      <h1>Customers</h1>
      <PageState loading={customers.loading} error={customers.error} onRetry={customers.reload}>
        {customers.data?.length === 0 ? (
          <Empty title="No customers yet" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>#</th><th>Name</th><th>Phone</th><th>Address</th><th></th></tr>
              </thead>
              <tbody>
                {(customers.data || []).map((c) => (
                  <tr key={c.id}>
                    <td className="muted">{c.id}</td>
                    <td><strong>{c.name}</strong></td>
                    <td className="small">{c.phone}</td>
                    <td className="small">{c.address}</td>
                    <td className="right"><button className="btn btn-light btn-sm" onClick={() => remove(c)}>Delete</button></td>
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
