import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2, Clock3, PackageSearch, XCircle } from "lucide-react";
import { API_BASE_URL as API } from "../api";
import { useAuth } from "../context/AuthContext";

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function StatusBadge({ value, type }) {
  const normalized = String(value || "pending").toLowerCase();
  const paid = normalized === "paid" || normalized === "active" || normalized === "completed";
  const failed = normalized === "failed" || normalized === "cancelled" || normalized === "canceled";
  const className = paid
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
    : failed
      ? "border-red-500/30 bg-red-500/10 text-red-300"
      : "border-amber-500/30 bg-amber-500/10 text-amber-300";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${className}`}>
      {paid ? <CheckCircle2 size={13} /> : failed ? <XCircle size={13} /> : <Clock3 size={13} />}
      {type === "payment" ? "Pembayaran" : "Pesanan"}: {value || "pending"}
    </span>
  );
}

export default function Orders() {
  const { token } = useAuth();
  const location = useLocation();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${API}/api/bookings/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.msg || "Gagal mengambil riwayat pesanan.");
        if (active) setOrders(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) setError(err.message || "Terjadi kesalahan saat mengambil riwayat.");
      } finally {
        if (active) setLoading(false);
      }
    }

    if (token) loadOrders();
    else {
      setError("Sesi login tidak ditemukan. Silakan login kembali.");
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [token]);

  const paymentSuccess = location.state?.paymentSuccess;
  const bookingCode = location.state?.bookingCode;

  return (
    <main className="min-h-screen bg-stone-950 px-4 pb-16 pt-28 text-stone-100 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-500">SatwaRentall</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Riwayat Pesanan</h1>
            <p className="mt-2 text-stone-400">Pantau detail dan status seluruh pemesanan kamu.</p>
          </div>
          <Link to="/vehicles" className="rounded-xl border border-stone-700 px-4 py-2.5 text-sm font-semibold text-stone-200 transition hover:border-amber-500 hover:text-amber-400">
            Kembali ke Katalog
          </Link>
        </div>

        {paymentSuccess && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200">
            <CheckCircle2 className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Konfirmasi pembayaran berhasil dikirim.</p>
              <p className="mt-1 text-sm text-emerald-200/80">Pesanan {bookingCode ? `dengan kode ${bookingCode} ` : ""}sudah diperbarui pada riwayat.</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-stone-800 bg-stone-900 p-10 text-center text-stone-400">Memuat riwayat pesanan...</div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">{error}</div>
        ) : orders.length === 0 ? (
          <section className="rounded-2xl border border-stone-800 bg-stone-900 px-6 py-14 text-center">
            <PackageSearch size={48} className="mx-auto text-stone-500" />
            <h2 className="mt-4 text-xl font-semibold">Belum ada pesanan</h2>
            <p className="mt-2 text-sm text-stone-400">Pesanan yang sudah kamu buat akan muncul di halaman ini.</p>
            <Link to="/vehicles" className="mt-6 inline-flex rounded-xl bg-amber-500 px-5 py-3 font-bold text-stone-950 hover:bg-amber-400">Jelajahi Katalog</Link>
          </section>
        ) : (
          <div className="space-y-5">
            {orders.map((booking) => {
              const itemName = booking.vehicles?.name || booking.game_accounts?.name || "Item tidak tersedia";
              const isGame = Boolean(booking.game_accounts?.name || booking.game_account_id);
              return (
                <article key={booking.id} className="rounded-2xl border border-stone-800 bg-stone-900 p-5 shadow-lg sm:p-6">
                  <div className="flex flex-col justify-between gap-4 border-b border-stone-800 pb-4 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">{isGame ? "Sewa Akun Game" : "Sewa Kendaraan"}</p>
                      <h2 className="mt-1 text-xl font-bold">{itemName}</h2>
                      <p className="mt-1 text-xs text-stone-500">Kode booking: <span className="font-mono text-stone-300">{booking.booking_code || booking.id}</span></p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge value={booking.payment_status} type="payment" />
                      <StatusBadge value={booking.booking_status} type="booking" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 py-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <p className="text-stone-500">Tanggal mulai</p>
                      <p className="mt-1 font-medium">{formatDate(booking.start_date)}</p>
                    </div>
                    <div>
                      <p className="text-stone-500">Tanggal selesai</p>
                      <p className="mt-1 font-medium">{formatDate(booking.end_date)}</p>
                    </div>
                    <div>
                      <p className="text-stone-500">Metode pembayaran</p>
                      <p className="mt-1 font-medium">{booking.payment_method || "Belum dipilih"}</p>
                    </div>
                    <div>
                      <p className="text-stone-500">Lokasi pengambilan</p>
                      <p className="mt-1 break-words font-medium">{booking.pickup_location || "—"}</p>
                    </div>
                    {(booking.dropoff_location || !isGame) && (
                      <div>
                        <p className="text-stone-500">Lokasi pengembalian</p>
                        <p className="mt-1 break-words font-medium">{booking.dropoff_location || "—"}</p>
                      </div>
                    )}
                    <div>
                      <p className="text-stone-500">Total pembayaran</p>
                      <p className="mt-1 text-lg font-extrabold text-amber-500">{formatRupiah(booking.total_price)}</p>
                    </div>
                  </div>

                  {booking.payment_status !== "paid" &&
                    booking.payment_status !== "failed" &&
                    booking.booking_status !== "completed" &&
                    booking.booking_status !== "cancelled" && (
                    <div className="flex flex-col gap-3 border-t border-stone-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-stone-400">Pembayaran untuk pesanan ini belum dikonfirmasi.</p>
                      <Link to={`/payment?bookingId=${booking.id}`} className="rounded-xl bg-amber-500 px-4 py-2.5 text-center text-sm font-bold text-stone-950 hover:bg-amber-400">
                        Lanjutkan Pembayaran
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
