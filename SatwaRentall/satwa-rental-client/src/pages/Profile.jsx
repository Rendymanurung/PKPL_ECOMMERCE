import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL as API } from "../api";
import { getBookingStatusMeta, getPaymentStatusMeta } from "../utils/bookingStatus";

export default function Profile() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadOrders = async () => {
      try {
        const res = await fetch(`${API}/api/bookings/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          logout();
          navigate("/login", { replace: true, state: { sessionExpired: true } });
          return;
        }
        const data = await res.json();
        setOrders(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("load orders:", err);
      } finally {
        setLoading(false);
      }
    };
    if (token) loadOrders();
    else setLoading(false);
  }, [token, logout, navigate]);

  const totalBookings = orders.length;
  const totalSpent = orders.reduce(
    (sum, o) => sum + Number(o.total_price || 0),
    0
  );
  const activeBookings = orders.filter(
    (o) => ["booked", "active", "return_requested"].includes(o.booking_status)
  ).length;

  const statusColor = {
    pending: "bg-yellow-100 text-yellow-800",
    paid: "bg-green-100 text-green-800",
    failed: "bg-red-100 text-red-800",
    booked: "bg-blue-100 text-blue-800",
    active: "bg-indigo-100 text-indigo-800",
    return_requested: "bg-orange-100 text-orange-800",
    completed: "bg-green-100 text-green-800",
    cancelled: "bg-gray-100 text-gray-800",
  };

  return (
    <div className="min-h-screen pt-24 pb-12 px-4">
      <div className="max-w-4xl mx-auto">

        {/* Profile Header */}
        <div className="bg-stone-800 rounded-3xl shadow-xl p-8 mb-6 border border-stone-700">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            {/* Avatar */}
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white text-4xl font-bold shadow-lg border-2 border-stone-700">
              {user?.username?.charAt(0)?.toUpperCase() || "U"}
            </div>

            {/* Info */}
            <div className="text-center sm:text-left flex-1">
              <h1 className="text-3xl font-bold text-stone-100">
                {user?.username || "Pengguna"}
              </h1>
              <p className="text-stone-400 mt-1">{user?.email || "-"}</p>
              <span
                className={`inline-block mt-2 px-3 py-1 rounded-full text-xs font-semibold ${
                  user?.role === "admin"
                    ? "bg-red-900/30 text-red-400 border border-red-800/50"
                    : "bg-blue-900/30 text-blue-400 border border-blue-800/50"
                }`}
              >
                {user?.role === "admin" ? "Administrator" : "Pengguna"}
              </span>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-col gap-2">
              <Link
                to="/vehicles"
                className="px-4 py-2 bg-stone-700 text-stone-200 border border-stone-600 rounded-xl text-sm font-medium hover:bg-amber-600 hover:text-stone-900 hover:border-amber-500 transition text-center shadow-sm"
              >
                Sewa Barang
              </Link>
              <Link
                to="/game-accounts"
                className="px-4 py-2 bg-stone-700 text-stone-200 border border-stone-600 rounded-xl text-sm font-medium hover:bg-orange-600 hover:text-white hover:border-orange-500 transition text-center shadow-sm"
              >
                Sewa Akun Game
              </Link>
              <Link
                to="/orders"
                className="px-4 py-2 bg-stone-700 text-stone-200 border border-stone-600 rounded-xl text-sm font-medium hover:bg-stone-600 transition text-center shadow-sm"
              >
                Semua Pesanan
              </Link>
              {user?.role === "admin" && (
                <Link
                  to="/admin"
                  className="px-4 py-2 bg-red-600/20 border border-red-500/50 text-red-400 rounded-xl text-sm font-medium hover:bg-red-600 hover:text-white transition text-center shadow-sm"
                >
                  Dashboard Admin
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-stone-800 border border-stone-700 rounded-2xl shadow-lg p-6 text-center">
            <p className="text-3xl font-bold text-amber-500">{totalBookings}</p>
            <p className="text-stone-400 text-sm mt-1">Total Pesanan</p>
          </div>
          <div className="bg-stone-800 border border-stone-700 rounded-2xl shadow-lg p-6 text-center">
            <p className="text-3xl font-bold text-amber-500">
              {activeBookings}
            </p>
            <p className="text-stone-400 text-sm mt-1">Pesanan Aktif</p>
          </div>
          <div className="bg-stone-800 border border-stone-700 rounded-2xl shadow-lg p-6 text-center">
            <p className="text-2xl font-bold text-amber-500">
              Rp {totalSpent.toLocaleString()}
            </p>
            <p className="text-stone-400 text-sm mt-1">Total Pengeluaran</p>
          </div>
        </div>

        {/* Recent Orders */}
        <div className="bg-stone-800 rounded-3xl shadow-xl p-8 border border-stone-700">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-stone-100">
              Pesanan Terbaru
            </h2>
            <Link
              to="/orders"
              className="text-amber-500 hover:text-amber-400 hover:underline text-sm font-medium transition"
            >
              Lihat Semua →
            </Link>
          </div>

          {loading && (
            <p className="text-center text-stone-500 py-8">Memuat data...</p>
          )}

          {!loading && orders.length === 0 && (
            <div className="text-center py-8">
              <p className="text-stone-400 mb-4">
                Belum ada pesanan. Yuk mulai sewa barang!
              </p>
              <Link
                to="/vehicles"
                className="inline-block px-6 py-2 bg-amber-600 text-stone-900 font-bold rounded-xl hover:bg-amber-500 transition shadow"
              >
                Lihat Barang
              </Link>
            </div>
          )}

          {!loading &&
            orders.slice(0, 5).map((b) => (
              <div
                key={b.id}
                className="border-b last:border-0 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-center gap-4">
                  {(b.vehicles?.image_url || b.game_accounts?.image_url) ? (
                    <img
                      src={b.vehicles?.image_url || b.game_accounts?.image_url}
                      alt={b.vehicles?.name || b.game_accounts?.name}
                      className="w-16 h-16 rounded-xl object-cover bg-stone-900 border border-stone-700"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-stone-900 border border-stone-700 flex items-center justify-center text-stone-500 text-xs">
                      No Img
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-stone-100">
                        {b.vehicles?.name || b.game_accounts?.name || "—"}
                      </h3>
                      {b.game_accounts?.name && (
                        <span className="text-xs bg-orange-500/20 border border-orange-500/50 text-orange-400 px-2 py-0.5 rounded-full">Akun Game</span>
                      )}
                    </div>
                    <p className="text-sm text-stone-400">
                      {b.start_date} → {b.end_date}
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      Kode: {b.booking_code}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 mt-2 sm:mt-0">
                  <p className="font-bold text-amber-500">
                    Rp {Number(b.total_price).toLocaleString()}
                  </p>
                  <div className="flex gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        statusColor[b.payment_status] || "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {getPaymentStatusMeta(b.payment_status).label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        statusColor[b.booking_status] || "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {getBookingStatusMeta(b.booking_status).label}
                    </span>
                  </div>
                </div>
              </div>
            ))}
        </div>

      </div>
    </div>
  );
}
