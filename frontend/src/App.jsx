import { Navigate, Route, Routes } from "react-router-dom";

import { HOME_BY_ROLE, useAuth } from "./AuthContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminCouriersPage from "./pages/admin/AdminCouriersPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminRestaurantsPage from "./pages/admin/AdminRestaurantsPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import CourierDashboard from "./pages/courier/CourierDashboard";
import LoginPage from "./pages/LoginPage";
import OrderPage from "./pages/OrderPage";
import OrdersPage from "./pages/OrdersPage";
import ManageRestaurantPage from "./pages/owner/ManageRestaurantPage";
import OwnerDashboard from "./pages/owner/OwnerDashboard";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import RestaurantPage from "./pages/RestaurantPage";
import RestaurantsPage from "./pages/RestaurantsPage";

// Which page is shown for which address, and for which roles.
// The roles here only hide pages; the backend checks every request again (401 / 403).
export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          {/* Public pages */}
          <Route path="/" element={<HomePage />} />
          <Route path="/restaurants/:id" element={<RestaurantPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Every logged-in user (the backend shows each role only its own orders) */}
          <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
          <Route path="/orders/:id" element={<ProtectedRoute><OrderPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

          {/* Restaurant owners (and admins for the manage page) */}
          <Route path="/owner" element={<ProtectedRoute roles={["owner"]}><OwnerDashboard /></ProtectedRoute>} />
          <Route path="/manage/restaurants/:id" element={<ProtectedRoute roles={["owner", "admin"]}><ManageRestaurantPage /></ProtectedRoute>} />

          {/* Couriers */}
          <Route path="/courier" element={<ProtectedRoute roles={["courier"]}><CourierDashboard /></ProtectedRoute>} />

          {/* Admins */}
          <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute roles={["admin"]}><AdminUsersPage /></ProtectedRoute>} />
          <Route path="/admin/restaurants" element={<ProtectedRoute roles={["admin"]}><AdminRestaurantsPage /></ProtectedRoute>} />
          <Route path="/admin/couriers" element={<ProtectedRoute roles={["admin"]}><AdminCouriersPage /></ProtectedRoute>} />
          <Route path="/admin/customers" element={<ProtectedRoute roles={["admin"]}><AdminCustomersPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}

// "/" is the restaurant list for guests and customers; a courier goes to their deliveries
function HomePage() {
  const { user } = useAuth();
  if (user?.role === "courier") return <Navigate to={HOME_BY_ROLE.courier} replace />;
  return <RestaurantsPage />;
}
