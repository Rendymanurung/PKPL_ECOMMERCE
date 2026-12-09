import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Copy, QrCode } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { API_BASE_URL as API } from "../api";
import { useAuth } from "../context/AuthContext";
import qrisImage from "../assets/qris_image.png";

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

export default function Payment() {
  const location = useLocation();
  const navigate = useNavigate();
  const { token, user, logout } = useAuth();
  const bookingId = new URLSearchParams(location.search).get("bookingId");

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.username || "",
    email: user?.email || "",
    whatsapp: "",
  });

  useEffect(() => {
    let active = true;

    async function loadBooking() {
      if (!bookingId) {
        setError("Kode pemesanan tidak ditemukan. Silakan pilih pesanan dari checkout.");
        setLoading(false);
        return;
      }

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
        if (!response.ok) throw new Error(data.msg || "Gagal mengambil detail pemesanan.");

        const selectedBooking = Array.isArray(data)
          ? data.find((item) => String(item.id) === String(bookingId))
          : null;

        if (!selectedBooking) throw new Error("Pesanan tidak ditemukan atau bukan milik akun ini.");
        if (active) setBooking(selectedBooking);
      } catch (err) {
        if (active) setError(err.message || "Gagal memuat detail pembayaran.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBooking();
    return () => {
      active = false;
    };
  }, [bookingId, token, logout, navigate]);

  function handleFormChange(event) {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  }

  async function copyBookingCode() {
    if (!booking?.booking_code || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(booking.booking_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Kode booking tidak dapat disalin. Silakan salin secara manual.");
    }
  }

  async function handleConfirmation(event) {
    event.preventDefault();
    setError("");

    if (!formData.name.trim() || !formData.email.trim() || !formData.whatsapp.trim()) {
      setError("Nama, email, dan nomor WhatsApp wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      setError("Format email tidak valid.");
      return;
    }
    if (!bookingId) {
      setError("Kode pemesanan tidak ditemukan. Silakan ulangi checkout.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API}/api/bookings/${bookingId}/pay`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          payment_method: "qris",
          set_status_to: "paid",
        }),
      });

      const data = await response.json();
      if (response.status === 401) {
        logout();
        navigate("/login", { replace: true, state: { sessionExpired: true } });
        return;
      }
      if (!response.ok) throw new Error(data.msg || "Konfirmasi pembayaran gagal.");

      navigate("/orders", {
        state: { paymentSuccess: true, bookingCode: booking?.booking_code || data.booking?.booking_code },
      });
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat mengonfirmasi pembayaran.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <main className="min-h-screen bg-stone-950 px-4 pt-32 text-center text-stone-300">Memuat detail pembayaran...</main>;
  }

  if (!booking) {
    return (
      <main className="min-h-screen bg-stone-950 px-4 pt-32 text-center text-stone-200">
        <div className="mx-auto max-w-lg rounded-2xl border border-stone-800 bg-stone-900 p-7">
          <AlertCircle className="mx-auto mb-3 text-amber-500" size={38} />
          <h1 className="text-xl font-bold">Pembayaran tidak dapat dibuka</h1>
          <p className="mt-2 text-sm text-stone-400">{error || "Detail pesanan tidak tersedia."}</p>
          <button onClick={() => navigate("/orders")} className="mt-5 rounded-xl bg-amber-500 px-5 py-3 font-bold text-stone-950">
            Buka Riwayat Pesanan
          </button>
        </div>
      </main>
    );
  }

  const itemName = booking.vehicles?.name || booking.game_accounts?.name || "Pesanan SatwaRentall";
  const isPaid = booking.payment_status === "paid";

  return (
    <main className="min-h-screen bg-stone-950 px-4 pb-16 pt-28 text-stone-100 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-500">SatwaRentall · Pembayaran</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Pembayaran QRIS</h1>
          <p className="mt-2 text-stone-400">Periksa ringkasan pesanan, lalu lakukan pembayaran melalui QRIS.</p>
        </div>

        {isPaid ? (
          <section className="mx-auto max-w-xl rounded-3xl border border-emerald-500/30 bg-stone-900 p-8 text-center">
            <CheckCircle2 size={56} className="mx-auto text-emerald-400" />
            <h2 className="mt-4 text-2xl font-bold">Pembayaran sudah dikonfirmasi</h2>
            <p className="mt-2 text-stone-400">Status pembayaran untuk pesanan ini sudah tercatat.</p>
            <button onClick={() => navigate("/orders")} className="mt-6 w-full rounded-xl bg-amber-500 px-5 py-3 font-bold text-stone-950 hover:bg-amber-400">
              Lihat Riwayat Pesanan
            </button>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_0.9fr]">
            <section className="rounded-3xl border border-stone-800 bg-stone-900 p-6 sm:p-8">
              <div className="mb-5 flex items-center gap-3">
                <div className="rounded-xl bg-amber-500/10 p-3 text-amber-500"><QrCode size={25} /></div>
                <div>
                  <h2 className="text-xl font-bold">Scan QRIS</h2>
                  <p className="text-sm text-stone-400">Gunakan aplikasi pembayaran yang mendukung QRIS.</p>
                </div>
              </div>
              <div className="rounded-2xl bg-white p-4">
                <img src={qrisImage} alt="Kode QRIS SatwaRentall" className="mx-auto max-h-[360px] w-full max-w-[360px] object-contain" />
              </div>
              <div className="mt-5 rounded-xl border border-stone-700 bg-stone-950 p-4 text-sm text-stone-300">
                <p className="font-semibold text-amber-400">Petunjuk pembayaran</p>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-stone-400">
                  <li>Buka aplikasi mobile banking atau dompet digital.</li>
                  <li>Pilih menu Scan QRIS, lalu pindai kode di atas.</li>
                  <li>Periksa nominal dan nama penerima sebelum membayar.</li>
                  <li>Kembali ke halaman ini untuk mengonfirmasi pembayaran.</li>
                </ol>
                <p className="mt-3 text-xs text-amber-300">Pembayaran pada aplikasi ini masih berupa simulasi konfirmasi, bukan verifikasi otomatis dari penyedia QRIS.</p>
              </div>
            </section>

            <div className="space-y-6">
              <section className="rounded-3xl border border-stone-800 bg-stone-900 p-6">
                <h2 className="mb-4 border-b border-stone-800 pb-3 text-xl font-bold">Ringkasan Pesanan</h2>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4"><span className="text-stone-400">Nama item</span><span className="text-right font-semibold">{itemName}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-stone-400">Kode booking</span><span className="flex items-center gap-2 text-right font-mono text-amber-400">{booking.booking_code || booking.id}<button type="button" onClick={copyBookingCode} aria-label="Salin kode booking" className="rounded p-1 text-stone-400 hover:text-amber-400"><Copy size={15} /></button></span></div>
                  {copied && <p className="text-right text-xs text-emerald-400">Kode booking disalin.</p>}
                  <div className="flex justify-between gap-4"><span className="text-stone-400">Tanggal sewa</span><span className="text-right">{booking.start_date} – {booking.end_date}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-stone-400">Lokasi pengambilan</span><span className="max-w-[60%] text-right">{booking.pickup_location || "—"}</span></div>
                  {(booking.dropoff_location || (!booking.game_accounts && !booking.game_account_id)) && (
                    <div className="flex justify-between gap-4"><span className="text-stone-400">Lokasi pengembalian</span><span className="max-w-[60%] text-right">{booking.dropoff_location || "—"}</span></div>
                  )}
                </div>
                <div className="mt-5 border-t border-stone-800 pt-4">
                  <p className="text-sm text-stone-400">Total pembayaran</p>
                  <p className="mt-1 text-3xl font-extrabold text-amber-500">{formatRupiah(booking.total_price)}</p>
                </div>
              </section>

              <form onSubmit={handleConfirmation} className="rounded-3xl border border-stone-800 bg-stone-900 p-6">
                <h2 className="mb-4 text-xl font-bold">Konfirmasi Pembayaran</h2>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="payer-name" className="mb-1.5 block text-sm font-medium text-stone-300">Nama lengkap <span className="text-red-400">*</span></label>
                    <input id="payer-name" name="name" required value={formData.name} onChange={handleFormChange} placeholder="Nama sesuai identitas" className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 outline-none focus:border-amber-500" />
                  </div>
                  <div>
                    <label htmlFor="payer-email" className="mb-1.5 block text-sm font-medium text-stone-300">Email <span className="text-red-400">*</span></label>
                    <input id="payer-email" type="email" name="email" required value={formData.email} onChange={handleFormChange} placeholder="nama@email.com" className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 outline-none focus:border-amber-500" />
                  </div>
                  <div>
                    <label htmlFor="payer-whatsapp" className="mb-1.5 block text-sm font-medium text-stone-300">Nomor WhatsApp <span className="text-red-400">*</span></label>
                    <input id="payer-whatsapp" type="tel" name="whatsapp" required value={formData.whatsapp} onChange={handleFormChange} placeholder="08xxxxxxxxxx" className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 outline-none focus:border-amber-500" />
                  </div>
                </div>

                {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
                <button type="submit" disabled={submitting} className="mt-6 w-full rounded-xl bg-amber-500 px-5 py-4 font-bold text-stone-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60">
                  {submitting ? "Mengonfirmasi..." : "Saya Sudah Membayar"}
                </button>
                <button type="button" onClick={() => navigate("/orders")} className="mt-3 w-full rounded-xl border border-stone-700 px-5 py-3 font-semibold text-stone-300 hover:border-stone-500">
                  Kembali ke Riwayat Pesanan
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
