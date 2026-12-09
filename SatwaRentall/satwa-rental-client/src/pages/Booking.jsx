import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_BASE_URL as API } from "../api";
import DatePickerField from "../components/DatePickerField";
import { useAuth } from "../context/AuthContext";
import { removeCartItem } from "../utils/cartStorage";
import { countRentalDays, formatDisplayDate, getToday } from "../utils/dateUtils";
import { fetchActiveBookings, findActiveBookingForItem } from "../utils/activeBookings";

export default function Booking() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token, user, logout } = useAuth();

  const [vehicle, setVehicle] = useState(null);
  const [activeBooking, setActiveBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [tanggalMulai, setTanggalMulai] = useState("");
  const [tanggalSelesai, setTanggalSelesai] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [dropoffLocation, setDropoffLocation] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadVehicle() {
      try {
        const [response, bookingsData] = await Promise.all([
          fetch(`${API}/api/vehicles/${id}`),
          fetchActiveBookings(API),
        ]);
        const data = await response.json();
        if (!response.ok) throw new Error(data.msg || "Gagal mengambil data kendaraan.");
        if (active) {
          setVehicle(data);
          setActiveBooking(findActiveBookingForItem(bookingsData, "vehicle", data?.id ?? id));
        }
      } catch (err) {
        if (active) setError(err.message || "Gagal mengambil data kendaraan.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadVehicle();
    return () => {
      active = false;
    };
  }, [id]);

  const rentalDays = useMemo(
    () => countRentalDays(tanggalMulai, tanggalSelesai),
    [tanggalMulai, tanggalSelesai]
  );
  const totalHarga = rentalDays * Number(vehicle?.price_per_day || 0);

  const specs =
    typeof vehicle?.specification === "string"
      ? vehicle.specification.split(/,|\n|;/).map((item) => item.trim()).filter(Boolean)
      : vehicle?.specification || [];

  const isBooked = Boolean(activeBooking);

  async function handleBooking(event) {
    event.preventDefault();
    setError("");
    if (isBooked) {
      setError("Barang ini sedang dibooking oleh user lain dan tidak dapat dipesan saat ini.");
      return;
    }

    if (!tanggalMulai || !tanggalSelesai || !pickupLocation.trim() || !dropoffLocation.trim()) {
      setError("Tanggal mulai, tanggal selesai, lokasi pengambilan, dan lokasi pengembalian wajib diisi.");
      return;
    }
    if (tanggalMulai < getToday()) {
      setError("Tanggal mulai tidak boleh sebelum hari ini.");
      return;
    }
    if (tanggalSelesai < tanggalMulai) {
      setError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API}/api/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          vehicle_id: vehicle.id,
          start_date: tanggalMulai,
          end_date: tanggalSelesai,
          pickup_location: pickupLocation.trim(),
          dropoff_location: dropoffLocation.trim(),
        }),
      });

      const data = await response.json();
      if (response.status === 401) {
        logout();
        navigate("/login", { replace: true, state: { sessionExpired: true } });
        return;
      }
      if (!response.ok) throw new Error(data.msg || "Gagal membuat pemesanan.");
      if (!data.booking?.id) throw new Error("Pemesanan berhasil dikirim, tetapi ID booking tidak ditemukan.");

      try {
        if (user?.id != null) removeCartItem(user.id, "vehicle", id, { oneUnit: true });
      } catch (cartError) {
        console.warn("Keranjang gagal diperbarui setelah pemesanan.", cartError);
      }

      navigate(`/payment?bookingId=${data.booking.id}`);
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat membuat pemesanan.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="min-h-screen bg-stone-950 pt-16 text-center text-stone-300">Memuat data kendaraan...</p>;
  }

  if (!vehicle) {
    return (
      <main className="min-h-screen bg-stone-950 px-6 pt-16 text-center text-stone-200">
        <p>{error || "Kendaraan tidak ditemukan."}</p>
        <button onClick={() => navigate("/vehicles")} className="mt-5 rounded-xl bg-amber-500 px-5 py-3 font-bold text-stone-950">
          Kembali ke Katalog
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-stone-950 px-4 pb-14 pt-10 text-stone-100 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-500">SatwaRentall · Checkout</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Form Pemesanan Kendaraan</h1>
          <p className="mt-2 text-stone-400">Lengkapi jadwal dan lokasi sebelum melanjutkan ke pembayaran QRIS.</p>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-8">
          <section className="rounded-3xl border border-stone-800 bg-stone-900 p-6">
            <h2 className="mb-4 border-b border-stone-800 pb-3 text-xl font-bold">Kendaraan Dipilih</h2>
            <img
              src={vehicle.image_url || "https://placehold.co/700x460/292524/f5f5f4?text=SatwaRentall"}
              alt={vehicle.name}
              className="h-60 w-full rounded-2xl object-cover"
            />
            <h3 className="mt-4 text-2xl font-bold">{vehicle.name}</h3>
            <p className="mt-1 text-stone-400">{vehicle.type || "Kendaraan"}</p>
            <p className="mt-3 text-xl font-bold text-amber-500">
              Rp {Number(vehicle.price_per_day || 0).toLocaleString("id-ID")} / hari
            </p>
            {specs.length > 0 && (
              <div className="mt-4 border-t border-stone-800 pt-4">
                <h4 className="mb-2 font-semibold">Spesifikasi</h4>
                <ul className="list-inside list-disc space-y-1 text-sm text-stone-400">
                  {specs.map((spec, index) => <li key={`${spec}-${index}`}>{spec}</li>)}
                </ul>
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-stone-800 bg-stone-900 p-6">
            <h2 className="mb-5 border-b border-stone-800 pb-3 text-xl font-bold">Data Pemesanan</h2>
            <form onSubmit={handleBooking} noValidate className="space-y-4">
              <div>
                <label htmlFor="start-date" className="mb-2 block text-sm font-semibold text-stone-300">Tanggal Mulai <span className="text-red-400">*</span></label>
                <DatePickerField
                  id="start-date"
                  label="Tanggal Mulai"
                  min={getToday()}
                  value={tanggalMulai}
                  onChange={setTanggalMulai}
                />
              </div>
              <div>
                <label htmlFor="end-date" className="mb-2 block text-sm font-semibold text-stone-300">Tanggal Selesai <span className="text-red-400">*</span></label>
                <DatePickerField
                  id="end-date"
                  label="Tanggal Selesai"
                  min={tanggalMulai || getToday()}
                  value={tanggalSelesai}
                  onChange={setTanggalSelesai}
                />
              </div>
              <div>
                <label htmlFor="pickup-location" className="mb-2 block text-sm font-semibold text-stone-300">Lokasi Pengambilan <span className="text-red-400">*</span></label>
                <textarea id="pickup-location" required rows={2} value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)} placeholder="Masukkan alamat/lokasi pengambilan" className="w-full resize-y rounded-xl border border-stone-700 bg-stone-950 p-3 text-stone-100 outline-none placeholder:text-stone-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20" />
              </div>
              <div>
                <label htmlFor="dropoff-location" className="mb-2 block text-sm font-semibold text-stone-300">Lokasi Pengembalian <span className="text-red-400">*</span></label>
                <textarea id="dropoff-location" required rows={2} value={dropoffLocation} onChange={(e) => setDropoffLocation(e.target.value)} placeholder="Masukkan alamat/lokasi pengembalian" className="w-full resize-y rounded-xl border border-stone-700 bg-stone-950 p-3 text-stone-100 outline-none placeholder:text-stone-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20" />
              </div>

              <div className="rounded-2xl border border-stone-700 bg-stone-950 p-5">
                <h3 className="mb-3 font-bold">Ringkasan Pemesanan</h3>
                <div className="space-y-2 text-sm text-stone-400">
                  <p><span className="text-stone-200">Kendaraan:</span> {vehicle.name}</p>
                  <p><span className="text-stone-200">Tanggal:</span> {tanggalMulai ? formatDisplayDate(tanggalMulai) : "—"} sampai {tanggalSelesai ? formatDisplayDate(tanggalSelesai) : "—"}</p>
                  <p><span className="text-stone-200">Durasi:</span> {rentalDays || 0} hari</p>
                  <p><span className="text-stone-200">Pengambilan:</span> {pickupLocation.trim() || "—"}</p>
                  <p><span className="text-stone-200">Pengembalian:</span> {dropoffLocation.trim() || "—"}</p>
                </div>
                <div className="mt-4 border-t border-stone-800 pt-4">
                  <p className="text-sm text-stone-400">Estimasi total</p>
                  <p className="text-2xl font-extrabold text-amber-500">Rp {totalHarga.toLocaleString("id-ID")}</p>
                  <p className="mt-1 text-xs text-stone-500">Total akhir dihitung dan divalidasi oleh server.</p>
                </div>
              </div>

              {isBooked && (
                <p role="alert" className="rounded-xl border border-stone-600 bg-stone-800/90 p-3 text-sm text-stone-300">
                  Barang ini sedang dibooking oleh user lain
                  {activeBooking?.start_date && activeBooking?.end_date
                    ? ` (${activeBooking.start_date} s/d ${activeBooking.end_date})`
                    : ""}
                  {" "}dan sementara tidak dapat dipesan.
                </p>
              )}
              {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
              <button
                type="submit"
                disabled={submitting || isBooked}
                className={
                  isBooked
                    ? "w-full cursor-not-allowed rounded-xl bg-stone-700 px-5 py-4 font-bold text-stone-400"
                    : "w-full rounded-xl bg-amber-500 px-5 py-4 font-bold text-stone-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
                }
              >
                {isBooked ? "Sudah Dibooking" : submitting ? "Memproses..." : "Lanjut ke Pembayaran QRIS"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
