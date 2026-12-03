import { useState } from "react";
import { Link } from "react-router-dom";

import { withQuery } from "../api";
import { useAuth } from "../AuthContext";
import OrderActions from "../components/OrderActions";
import OrderCard from "../components/OrderCard";
import { Empty, PageState } from "../components/PageState";
import { useApi } from "../hooks";
import { ALL_STATUSES } from "../utils";

const PAGE_SIZE = 10;

const TITLES = {
  customer: "My orders",
  owner: "Orders of my restaurants",
  courier: "My deliveries",
  admin: "All orders",
};

// The backend decides WHICH orders a user sees (own / own restaurants / own deliveries / all).
// This page only adds a status filter and pages (limit + offset).
export default function OrdersPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);

  // Ask for one more than a page: if it comes back, there is a next page
  const path = withQuery("/orders", { status, limit: PAGE_SIZE + 1, offset: page * PAGE_SIZE });
  const { data, loading, error, reload } = useApi(path, { poll: 15000 }); // refresh every 15 s
  const orders = (data || []).slice(0, PAGE_SIZE);
  const hasNext = data && data.length > PAGE_SIZE;

  function chooseStatus(value) {
    setStatus(value);
    setPage(0);
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{TITLES[user.role]}</h1>
          <p className="muted small">Updates automatically every 15 seconds.</p>
        </div>
        <select value={status} onChange={(e) => chooseStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {ALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <PageState loading={loading && !data} error={error} onRetry={reload}>
        {orders.length === 0 ? (
          <Empty title="No orders here">
            {user.role === "customer" && !status ? <Link to="/">Find something to eat</Link> : "Try another filter."}
          </Empty>
        ) : (
          <div className="list">
            {orders.map((order) => (
              <OrderCard key={order.id} order={order} showCustomer={user.role !== "customer"}>
                {user.role !== "customer" && <OrderActions order={order} onChanged={() => reload({ silent: true })} />}
              </OrderCard>
            ))}
          </div>
        )}
        {(page > 0 || hasNext) && (
          <div className="pager">
            <button className="btn btn-light btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>&larr; Newer</button>
            <span className="muted small">Page {page + 1}</span>
            <button className="btn btn-light btn-sm" disabled={!hasNext} onClick={() => setPage(page + 1)}>Older &rarr;</button>
          </div>
        )}
      </PageState>
    </>
  );
}
