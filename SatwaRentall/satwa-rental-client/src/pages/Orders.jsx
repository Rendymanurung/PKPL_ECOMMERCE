import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  PackageCheck,
  PackageSearch,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import { API_BASE_URL as API } from "../api";
import { useAuth } from "../context/AuthContext";
import {
  formatBookingDate,
  formatDateTime,
  formatRupiah,
  getBookingStatusMeta,
  getPaymentStatusMeta,
  getReturnConditionLabel,
  RETURN_CONDITION_OPTIONS,
} from "../utils/bookingStatus";

const ORDER_FILTERS = [
  { key: "all", label: "Semua" },
  { key: "unpaid", label: "Perlu Bayar" },
  { key: "active", label: "Sedang Disewa" },
  { key: "returning", label: "Menunggu Verifikasi" },
  { key: "completed", label: "Selesai" },
];

const LIFECYCLE_STEPS = [
  { key: "booked", label: "Dipesan" },
  { key: "paid", label: "Lunas" },
  { key: "active", label: "Disewa" },
  { key: "return_requested", label: "Pengembalian" },
  { key: "completed", label: "Selesai" },
];

function resolveStepIndex(booking) {
  const bStatus = String(booking.booking_status || "booked").toLowerCase();
  const pStatus = String(booking.payment_status || "pending").toLowerCase();
  if (bStatus === "completed") return 4;
  if (bStatus === "return_requested") return 3;
  if (bStatus === "active") return 2;
  if (pStatus === "paid") return 1;
  return 0;
}

function StatusBadge({ value, type }) {
  const meta =
    type === "payment" ? getPaymentStatusMeta(value) : getBookingStatusMeta(value);
  const normalized = String(value || "").toLowerCase();
  const isSuccess = ["paid", "completed", "active"].includes(normalized);
  const isFailed = ["failed", "cancelled", "canceled", "expired"].includes(normalized);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
    >
      {isSuccess ? (
        <CheckCircle2 size={13} />
      ) : isFailed ? (
        <XCircle size={13} />
      ) : (
        <Clock3 size={13} />
      )}
      {type === "payment" ? "Pembayaran" : "Status"}: {meta.label}
    </span>
  );
}

function LifecycleStepper({ booking }) {
  if (["cancelled", "canceled"].includes(String(booking.booking_status || "").toLowerCase())) {
    return null;
  }
  const activeStep = resolveStepIndex(booking);

  return (
    <div className="border-t border-stone-800/80 pt-4">
      <div className="grid grid-cols-5 gap-1.5">
        {LIFECYCLE_STEPS.map((step, index) => {
          const reached = index <= activeStep;
          const isCurrent = index === activeStep;
          return (
            <div key={step.key} className="flex flex-col items-center text-center">
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold transition ${
                  reached
                    ? isCurrent
                      ? "border-amber-400 bg-amber-500 text-stone-950 shadow-sm shadow-amber-500/40"
                      : "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                    : "border-stone-700 bg-stone-950 text-stone-600"
                }`}
              >
                {index < activeStep ? "✓" : index + 1}
              </div>
              <span
                className={`mt-1 text-[11px] leading-tight ${
                  isCurrent
                    ? "font-semibold text-amber-300"
                    : reached
                      ? "text-stone-300"
                      : "text-stone-600"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Orders() {
  const { token, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("all");

  // Modal pengajuan pengembalian
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnCondition, setReturnCondition] = useState("good");
  const [returnDropoff, setReturnDropoff] = useState("");
  const [returnNote, setReturnNote] = useState("");
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [returnError, setReturnError] = useState("");

  // State pembatalan pesanan belum dibayar
  const [cancellingId, setCancellingId] = useState(null);

  const loadOrders = useCallback(async () => {
    if (!token) {
      setError("Sesi login tidak ditemukan. Silakan login kembali.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/bookings/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.status === 401) {
        logout();
        navigate("/login", { replace: true, state: { sessionExpired: true } });
        return;
      }
      if (!response.ok) throw new Error(data.msg || "Gagal mengambil riwayat pesanan.");
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat mengambil riwayat.");
    } finally {
      setLoading(false);
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!returnTarget) return undefined;
    const handleKey = (event) => {
      if (event.key === "Escape" && !returnSubmitting) {
        setReturnTarget(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [returnTarget, returnSubmitting]);

  const filteredOrders = useMemo(() => {
    return orders.filter((booking) => {
      const bStatus = String(booking.booking_status || "booked").toLowerCase();
      const pStatus = String(booking.payment_status || "pending").toLowerCase();
      if (filter === "unpaid") {
        return pStatus === "pending" && bStatus === "booked";
      }
      if (filter === "active") {
        return pStatus === "paid" && ["booked", "active"].includes(bStatus);
      }
      if (filter === "returning") {
        return bStatus === "return_requested";
      }
      if (filter === "completed") {
        return bStatus === "completed";
      }
      return true;
    });
  }, [orders, filter]);

  const counts = useMemo(() => {
    const map = { all: orders.length, unpaid: 0, active: 0, returning: 0, completed: 0 };
    for (const booking of orders) {
      const bStatus = String(booking.booking_status || "booked").toLowerCase();
      const pStatus = String(booking.payment_status || "pending").toLowerCase();
      if (pStatus === "pending" && bStatus === "booked") map.unpaid += 1;
      if (pStatus === "paid" && ["booked", "active"].includes(bStatus)) map.active += 1;
      if (bStatus === "return_requested") map.returning += 1;
      if (bStatus === "completed") map.completed += 1;
    }
    return map;
  }, [orders]);

  function openReturnModal(booking) {
    setReturnTarget(booking);
    setReturnCondition("good");
    setReturnDropoff(booking.dropoff_location || booking.pickup_location || "");
    setReturnNote("");
    setReturnError("");
  }

  async function handleSubmitReturn(event) {
    event.preventDefault();
    if (!returnTarget) return;
    setReturnError("");

    const isGame = Boolean(returnTarget.game_accounts?.name || returnTarget.game_account_id);
    if (!isGame && !returnDropoff.trim()) {
      setReturnError("Lokasi pengembalian barang wajib diisi.");
      return;
    }

    setReturnSubmitting(true);
    try {
      const response = await fetch(`${API}/api/bookings/${returnTarget.id}/return-request`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          return_condition: returnCondition,
          return_note: returnNote.trim(),
          ...(isGame ? {} : { dropoff_location: returnDropoff.trim() }),
        }),
      });

      const data = await response.json();
      if (response.status === 401) {
        logout();
        navigate("/login", { replace: true, state: { sessionExpired: true } });
        return;
      }
      if (!response.ok) throw new Error(data.msg || "Gagal mengirim pengajuan pengembalian.");

      const code = returnTarget.booking_code || returnTarget.id;
      setReturnTarget(null);
      setNotice(`Pengajuan pengembalian untuk pesanan ${code} berhasil dikirim dan menunggu verifikasi admin.`);
      await loadOrders();
    } catch (err) {
      setReturnError(err.message || "Terjadi kesalahan saat mengajukan pengembalian.");
    } finally {
      setReturnSubmitting(false);
    }
  }

  async function handleCancelBooking(booking) {
    const itemName = booking.vehicles?.name || booking.game_accounts?.name || booking.booking_code;
    if (!window.confirm(`Batalkan pesanan untuk "${itemName}"? Item akan kembali tersedia untuk disewa.`)) {
      return;
    }

    setCancellingId(booking.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API}/api/bookings/${booking.id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (response.status === 401) {
        logout();
        navigate("/login", { replace: true, state: { sessionExpired: true } });
        return;
      }
      if (!response.ok) throw new Error(data.msg || "Gagal membatalkan pesanan.");

      setNotice(`Pesanan ${booking.booking_code || booking.id} telah dibatalkan.`);
      await loadOrders();
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat membatalkan pesanan.");
    } finally {
      setCancellingId(null);
    }
  }

  const paymentSuccess = location.state?.paymentSuccess;
  const bookingCode = location.state?.bookingCode;

  return (
    <main className="min-h-screen bg-stone-950 px-4 pb-16 pt-10 text-stone-100 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-500">
              SatwaRentall
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Riwayat & Pengembalian</h1>
            <p className="mt-2 text-stone-400">
              Pantau status pesanan, lakukan pembayaran, atau ajukan pengembalian barang/akun.
            </p>
          </div>
          <Link
            to="/vehicles"
            className="rounded-xl border border-stone-700 px-4 py-2.5 text-sm font-semibold text-stone-200 transition hover:border-amber-500 hover:text-amber-400"
          >
            Kembali ke Katalog
          </Link>
        </div>

        {paymentSuccess && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200">
            <CheckCircle2 className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Konfirmasi pembayaran berhasil dikirim.</p>
              <p className="mt-1 text-sm text-emerald-200/80">
                Pesanan {bookingCode ? `dengan kode ${bookingCode} ` : ""}sudah diperbarui pada riwayat.
                Setelah selesai masa sewa, kamu dapat mengajukan pengembalian dari halaman ini.
              </p>
            </div>
          </div>
        )}

        {notice && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200">
            <div className="flex items-start gap-3">
              <PackageCheck className="mt-0.5 shrink-0" />
              <p className="text-sm font-medium">{notice}</p>
            </div>
            <button
              type="button"
              onClick={() => setNotice("")}
              aria-label="Tutup notifikasi"
              className="rounded-lg p-1 text-emerald-300 hover:bg-emerald-500/20"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {!loading && orders.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            {ORDER_FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  filter === item.key
                    ? "border-amber-500 bg-amber-500 text-stone-950"
                    : "border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600"
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    filter === item.key
                      ? "bg-stone-950/20 text-stone-950"
                      : "bg-stone-800 text-stone-400"
                  }`}
                >
                  {counts[item.key]}
                </span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-stone-800 bg-stone-900 p-10 text-center text-stone-400">
            Memuat riwayat pesanan...
          </div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
            {error}
          </div>
        ) : orders.length === 0 ? (
          <section className="rounded-2xl border border-stone-800 bg-stone-900 px-6 py-14 text-center">
            <PackageSearch size={48} className="mx-auto text-stone-500" />
            <h2 className="mt-4 text-xl font-semibold">Belum ada pesanan</h2>
            <p className="mt-2 text-sm text-stone-400">
              Pesanan yang sudah kamu buat akan muncul di halaman ini.
            </p>
            <Link
              to="/vehicles"
              className="mt-6 inline-flex rounded-xl bg-amber-500 px-5 py-3 font-bold text-stone-950 hover:bg-amber-400"
            >
              Jelajahi Katalog
            </Link>
          </section>
        ) : filteredOrders.length === 0 ? (
          <section className="rounded-2xl border border-stone-800 bg-stone-900 px-6 py-12 text-center">
            <p className="text-stone-400">Tidak ada pesanan pada filter ini.</p>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-4 rounded-xl border border-stone-700 px-4 py-2 text-sm font-semibold text-stone-200 hover:border-amber-500"
            >
              Tampilkan Semua Pesanan
            </button>
          </section>
        ) : (
          <div className="space-y-5">
            {filteredOrders.map((booking) => {
              const itemName =
                booking.vehicles?.name || booking.game_accounts?.name || "Item tidak tersedia";
              const isGame = Boolean(booking.game_accounts?.name || booking.game_account_id);
              const bStatus = String(booking.booking_status || "booked").toLowerCase();
              const pStatus = String(booking.payment_status || "pending").toLowerCase();
              const summary = booking.return_summary || {};
              const canPay =
                pStatus !== "paid" &&
                pStatus !== "failed" &&
                !["completed", "cancelled", "canceled"].includes(bStatus);
              const canReturn =
                summary.can_request_return ??
                (pStatus === "paid" && ["booked", "active"].includes(bStatus));
              const canCancel =
                summary.can_cancel ?? (pStatus === "pending" && bStatus === "booked");

              return (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-stone-800 bg-stone-900 p-5 shadow-lg sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-stone-800 pb-4 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                        {isGame ? "Sewa Akun Game" : "Sewa Barang / Kendaraan"}
                      </p>
                      <h2 className="mt-1 text-xl font-bold">{itemName}</h2>
                      <p className="mt-1 text-xs text-stone-500">
                        Kode booking:{" "}
                        <span className="font-mono text-stone-300">
                          {booking.booking_code || booking.id}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge value={booking.payment_status} type="payment" />
                      <StatusBadge value={booking.booking_status} type="booking" />
                    </div>
                  </div>

                  {summary.is_late && !["completed", "cancelled"].includes(bStatus) && (
                    <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 sm:text-sm">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-400" />
                      <div>
                        <p className="font-semibold">
                          Masa sewa berakhir pada {formatBookingDate(booking.end_date)} (terlambat{" "}
                          {summary.late_days} hari).
                        </p>
                        {summary.estimated_late_fee > 0 && (
                          <p className="mt-0.5 text-red-300/90">
                            Estimasi denda keterlambatan: {formatRupiah(summary.estimated_late_fee)}.
                            Segera ajukan pengembalian.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 py-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <p className="text-stone-500">Tanggal mulai</p>
                      <p className="mt-1 font-medium">{formatBookingDate(booking.start_date)}</p>
                    </div>
                    <div>
                      <p className="text-stone-500">Tanggal selesai</p>
                      <p className="mt-1 font-medium">{formatBookingDate(booking.end_date)}</p>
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
                      <p className="mt-1 text-lg font-extrabold text-amber-500">
                        {formatRupiah(booking.total_price)}
                      </p>
                    </div>
                  </div>

                  {(booking.return_condition || booking.return_note || bStatus === "return_requested" || bStatus === "completed") && (
                    <div className="mb-4 rounded-xl border border-stone-800 bg-stone-950/70 p-4 text-xs text-stone-300 sm:text-sm">
                      <p className="font-semibold text-stone-200">Informasi Pengembalian</p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {booking.return_condition && (
                          <p>
                            <span className="text-stone-500">Kondisi:</span>{" "}
                            {getReturnConditionLabel(booking.return_condition)}
                          </p>
                        )}
                        <p>
                          <span className="text-stone-500">Pembaruan terakhir:</span>{" "}
                          {formatDateTime(booking.returned_at || booking.return_requested_at || booking.updated_at)}
                        </p>
                        {booking.return_note && (
                          <p className="sm:col-span-2">
                            <span className="text-stone-500">Catatan:</span> {booking.return_note}
                          </p>
                        )}
                        {Number(summary.damage_fee || 0) > 0 && (
                          <p className="text-red-300">
                            <span className="text-stone-500">Biaya kerusakan:</span>{" "}
                            {formatRupiah(summary.damage_fee)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <LifecycleStepper booking={booking} />

                  {(canPay || canReturn || bStatus === "return_requested" || bStatus === "completed") && (
                    <div className="mt-4 flex flex-col gap-3 border-t border-stone-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      {canPay && (
                        <>
                          <p className="text-sm text-stone-400">
                            Pembayaran untuk pesanan ini belum dikonfirmasi.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {canCancel && (
                              <button
                                type="button"
                                disabled={cancellingId === booking.id}
                                onClick={() => handleCancelBooking(booking)}
                                className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                              >
                                {cancellingId === booking.id ? "Membatalkan..." : "Batalkan"}
                              </button>
                            )}
                            <Link
                              to={`/payment?bookingId=${booking.id}`}
                              className="rounded-xl bg-amber-500 px-4 py-2.5 text-center text-sm font-bold text-stone-950 hover:bg-amber-400"
                            >
                              Lanjutkan Pembayaran
                            </Link>
                          </div>
                        </>
                      )}

                      {canReturn && (
                        <>
                          <p className="text-sm text-stone-400">
                            {isGame
                              ? "Selesai menggunakan akun? Ajukan pengembalian agar admin memeriksa akses akun."
                              : "Selesai memakai barang? Ajukan pengembalian untuk verifikasi admin."}
                          </p>
                          <button
                            type="button"
                            onClick={() => openReturnModal(booking)}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-amber-400"
                          >
                            <RotateCcw size={16} />
                            Ajukan Pengembalian
                          </button>
                        </>
                      )}

                      {bStatus === "return_requested" && (
                        <div className="flex w-full items-center gap-2.5 rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-200">
                          <Clock3 size={17} className="shrink-0 text-orange-400" />
                          <span>
                            Pengajuan pengembalian sedang diverifikasi oleh admin. Status item akan
                            otomatis dibuka kembali setelah dikonfirmasi.
                          </span>
                        </div>
                      )}

                      {bStatus === "completed" && (
                        <>
                          <p className="text-sm text-emerald-300">
                            Pengembalian telah dikonfirmasi. Terima kasih telah menyewa di SatwaRentall!
                          </p>
                          <Link
                            to={isGame ? "/game-accounts" : "/vehicles"}
                            className="rounded-xl border border-stone-700 px-4 py-2 text-center text-sm font-semibold text-stone-200 transition hover:border-amber-500 hover:text-amber-400"
                          >
                            Sewa Lagi
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* ===== MODAL AJUKAN PENGEMBALIAN ===== */}
      {returnTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-stone-700 bg-stone-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-stone-800 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-500">
                  Pengembalian Sewa
                </p>
                <h2 id="return-modal-title" className="mt-1 text-xl font-bold text-white">
                  {returnTarget.vehicles?.name || returnTarget.game_accounts?.name}
                </h2>
                <p className="mt-1 text-xs text-stone-400">
                  Kode: <span className="font-mono text-stone-200">{returnTarget.booking_code}</span>
                </p>
              </div>
              <button
                type="button"
                disabled={returnSubmitting}
                onClick={() => setReturnTarget(null)}
                aria-label="Tutup modal pengembalian"
                className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {returnTarget.return_summary?.is_late && (
              <div className="mt-4 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
                <p className="font-semibold">
                  Terlambat {returnTarget.return_summary.late_days} hari dari tanggal selesai (
                  {formatBookingDate(returnTarget.end_date)}).
                </p>
                <p className="mt-1">
                  Estimasi biaya keterlambatan:{" "}
                  <strong>{formatRupiah(returnTarget.return_summary.estimated_late_fee)}</strong>
                </p>
              </div>
            )}

            <form onSubmit={handleSubmitReturn} className="mt-4 space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-stone-300">
                  Kondisi Saat Dikembalikan
                </label>
                <div className="space-y-2">
                  {RETURN_CONDITION_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                        returnCondition === option.value
                          ? "border-amber-500 bg-amber-500/10 text-amber-200"
                          : "border-stone-700 bg-stone-950 text-stone-300 hover:border-stone-600"
                      }`}
                    >
                      <input
                        type="radio"
                        name="return_condition"
                        value={option.value}
                        checked={returnCondition === option.value}
                        onChange={(e) => setReturnCondition(e.target.value)}
                        className="accent-amber-500"
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {!(returnTarget.game_accounts?.name || returnTarget.game_account_id) && (
                <div>
                  <label
                    htmlFor="return-dropoff"
                    className="mb-2 block text-sm font-semibold text-stone-300"
                  >
                    Konfirmasi Lokasi Pengembalian <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    id="return-dropoff"
                    required
                    rows={2}
                    value={returnDropoff}
                    onChange={(e) => setReturnDropoff(e.target.value)}
                    placeholder="Masukkan alamat/lokasi serah terima pengembalian"
                    className="w-full resize-y rounded-xl border border-stone-700 bg-stone-950 p-3 text-sm text-stone-100 outline-none placeholder:text-stone-500 focus:border-amber-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="return-note"
                  className="mb-2 block text-sm font-semibold text-stone-300"
                >
                  Catatan Pengembalian (Opsional)
                </label>
                <textarea
                  id="return-note"
                  rows={3}
                  maxLength={500}
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  placeholder={
                    returnTarget.game_accounts?.name || returnTarget.game_account_id
                      ? "Contoh: Sudah logout dari perangkat, tidak ada perubahan password/email"
                      : "Contoh: Barang sudah diserahkan lengkap beserta kunci/aksesoris & BBM sesuai awal"
                  }
                  className="w-full resize-y rounded-xl border border-stone-700 bg-stone-950 p-3 text-sm text-stone-100 outline-none placeholder:text-stone-500 focus:border-amber-500"
                />
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-950 p-3.5 text-xs text-stone-400">
                <p className="font-semibold text-stone-300">Pengingat sebelum mengirim:</p>
                {returnTarget.game_accounts?.name || returnTarget.game_account_id ? (
                  <ul className="mt-1.5 list-inside list-disc space-y-1">
                    <li>Pastikan kamu sudah logout dari seluruh perangkat.</li>
                    <li>Jangan mengubah email, password, atau pengaturan keamanan akun.</li>
                  </ul>
                ) : (
                  <ul className="mt-1.5 list-inside list-disc space-y-1">
                    <li>Pastikan seluruh kelengkapan/aksesoris barang lengkap dan tidak tertinggal.</li>
                    <li>Untuk kendaraan, pastikan BBM sesuai kondisi awal dan siapkan dokumentasi serah terima.</li>
                  </ul>
                )}
              </div>

              {returnError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
                >
                  {returnError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={returnSubmitting}
                  onClick={() => setReturnTarget(null)}
                  className="rounded-xl border border-stone-700 px-5 py-2.5 text-sm font-semibold text-stone-300 hover:border-stone-500"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={returnSubmitting}
                  className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {returnSubmitting ? "Mengirim..." : "Kirim Pengajuan Pengembalian"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
