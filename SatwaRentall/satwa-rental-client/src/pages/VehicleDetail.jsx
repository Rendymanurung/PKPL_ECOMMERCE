import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { addItemToCart } from "../utils/cartStorage";
import { fetchActiveBookings, findActiveBookingForItem } from "../utils/activeBookings";
import { API_BASE_URL as API } from "../api";

export default function VehicleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [vehicle, setVehicle] = useState(null);
  const [activeBooking, setActiveBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const [res, bookingsData] = await Promise.all([
          fetch(`${API}/api/vehicles/${id}`, { signal: controller.signal }),
          fetchActiveBookings(API, controller.signal),
        ]);
        if (!res.ok) throw new Error("Not found");
        const data = await res.json();
        setVehicle(data);
        setActiveBooking(findActiveBookingForItem(bookingsData, "vehicle", data?.id ?? id));
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Fetch vehicle detail error:", err);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [id]);

  if (loading) {
    return (
      <div className="pt-24 min-h-screen flex items-center justify-center">
        <div className="text-stone-400 text-lg animate-pulse">Memuat detail barang...</div>
      </div>
    );
  }

  if (!vehicle) {
    return (
      <div className="pt-24 min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-stone-400 text-lg">Barang tidak ditemukan.</p>
        <Link to="/vehicles" className="text-amber-500 hover:text-amber-400 transition">← Kembali ke Daftar</Link>
      </div>
    );
  }

  const nama = vehicle.nama ?? vehicle.name ?? "Unknown";
  const jenis = vehicle.jenis ?? vehicle.type ?? "-";
  const price = vehicle.harga ?? vehicle.price_per_day ?? 0;
  const gambar = vehicle.gambar ?? vehicle.image_url ?? "";

  // Build images array
  const allImages = [];
  if (gambar) allImages.push(gambar);
  if (Array.isArray(vehicle.images)) {
    vehicle.images.forEach((img) => {
      if (img && !allImages.includes(img)) allImages.push(img);
    });
  }
  if (allImages.length === 0) allImages.push("https://placehold.co/600x400/292524/a8a29e?text=No+Image");

  const specs =
    typeof vehicle.specification === "string"
      ? vehicle.specification.split(/,|\n|;/).map((s) => s.trim()).filter((s) => s.length > 0)
      : Array.isArray(vehicle.specification) ? vehicle.specification : [];

  const spesifikasi = Array.isArray(vehicle.spesifikasi) ? vehicle.spesifikasi : [];
  const allSpecs = specs.length > 0 ? specs : spesifikasi;

  const isBooked = Boolean(activeBooking);

  const handleSewa = () => {
    if (isBooked) return;
    if (!user) {
      alert("Silakan login terlebih dahulu!");
      setTimeout(() => navigate("/login"), 500);
      return;
    }
    localStorage.setItem("selected_vehicle", JSON.stringify(vehicle));
    navigate(`/booking/${vehicle.id}`);
  };

  const handleAddToCart = () => {
    if (isBooked) return;
    const item = {
      item_type: "vehicle",
      item_id: vehicle.id,
      name: nama,
      price_per_day: Number(price) || 0,
      image_url: gambar,
      quantity: 1,
    };

    try {
      addItemToCart(item, user?.id);
      alert(`${nama} berhasil ditambahkan ke keranjang.`);
    } catch (error) {
      console.error("Gagal menambahkan kendaraan ke keranjang:", error);
      alert("Kendaraan gagal ditambahkan ke keranjang. Coba lagi.");
    }
  };

  return (
    <div className="pt-24 pb-16 min-h-screen">
      <div className="max-w-7xl mx-auto px-6">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-stone-500 mb-8">
          <Link to="/" className="hover:text-amber-500 transition">Home</Link>
          <span>›</span>
          <Link to="/vehicles" className="hover:text-amber-500 transition">Barang</Link>
          <span>›</span>
          <span className="text-stone-300">{nama}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          {/* ===== LEFT: IMAGE GALLERY ===== */}
          <div>
            {/* Main Image */}
            <div className="relative rounded-2xl overflow-hidden bg-stone-800 border border-stone-700 shadow-2xl group">
              <img
                src={allImages[selectedImage]}
                alt={nama}
                className={
                  isBooked
                    ? "w-full h-[350px] md:h-[420px] object-cover grayscale opacity-70"
                    : "w-full h-[350px] md:h-[420px] object-cover transition-transform duration-500 group-hover:scale-105"
                }
              />
              {/* Type badge overlay */}
              <div className="absolute top-4 left-4 bg-amber-600/90 backdrop-blur-sm text-stone-900 text-sm font-bold px-4 py-1.5 rounded-full border border-amber-500/50 shadow-lg">
                📦 {jenis}
              </div>
              {isBooked && (
                <div className="absolute top-4 right-4 bg-stone-950/90 backdrop-blur-sm text-stone-300 text-sm font-bold px-4 py-1.5 rounded-full border border-stone-500/60 shadow-lg">
                  Sedang Dibooking
                </div>
              )}
              {/* Image counter */}
              {allImages.length > 1 && (
                <div className="absolute bottom-4 right-4 bg-black/60 backdrop-blur-sm text-white text-xs px-3 py-1.5 rounded-full">
                  {selectedImage + 1} / {allImages.length}
                </div>
              )}
            </div>

            {/* Thumbnail Grid */}
            {allImages.length > 1 && (
              <div className="mt-4 grid grid-cols-4 sm:grid-cols-5 gap-3">
                {allImages.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImage(i)}
                    className={`relative rounded-xl overflow-hidden border-2 transition-all duration-300 h-20 group ${
                      selectedImage === i
                        ? "border-amber-500 shadow-[0_0_15px_rgba(217,119,6,0.4)] scale-105"
                        : "border-stone-700 hover:border-stone-500 opacity-60 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={img}
                      alt={`Foto ${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                    {selectedImage === i && (
                      <div className="absolute inset-0 bg-amber-500/10" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ===== RIGHT: DETAIL INFO ===== */}
          <div className="flex flex-col gap-6">
            {/* Header */}
            <div className="bg-stone-800 rounded-2xl border border-stone-700 p-8 shadow-xl">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-3xl font-bold text-stone-100 mb-2">{nama}</h1>
                  <span className="inline-flex items-center gap-1.5 bg-amber-600/20 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-full text-sm font-semibold">
                    📦 {jenis}
                  </span>
                </div>
                {isBooked ? (
                  <div className="flex items-center gap-2 bg-stone-700/60 text-stone-300 border border-stone-500/40 px-3 py-1.5 rounded-full text-sm font-medium">
                    <span className="w-2 h-2 bg-stone-400 rounded-full" />
                    Sudah Dibooking
                  </div>
                ) : (
                  <div className="flex items-center gap-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-3 py-1.5 rounded-full text-sm font-medium">
                    <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                    Tersedia
                  </div>
                )}
              </div>
            </div>

            {/* Specifications */}
            {allSpecs.length > 0 && (
              <div className="bg-stone-800 rounded-2xl border border-stone-700 p-8 shadow-xl">
                <h3 className="text-lg font-bold text-stone-200 mb-4 flex items-center gap-2">
                  <span className="text-amber-500">🛠️</span> Spesifikasi
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {allSpecs.map((sp, i) => {
                    let text = sp;
                    if (typeof sp === "object" && sp !== null) {
                      text = sp.key && sp.value ? `${sp.key}: ${sp.value}` : JSON.stringify(sp);
                    } else {
                      text = String(sp);
                    }
                    if (text === '"[object Object]"' || text === "[object Object]") return null;

                    return (
                      <div
                        key={i}
                        className="flex items-center gap-3 bg-stone-900/80 border border-stone-700/50 rounded-xl px-4 py-3 hover:border-amber-500/30 transition"
                      >
                        <span className="w-1.5 h-1.5 bg-amber-500 rounded-full flex-shrink-0" />
                        <span className="text-stone-300 text-sm">{text}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Price & Action */}
            <div className="bg-gradient-to-br from-stone-800 to-stone-800/80 rounded-2xl border border-amber-500/20 p-8 shadow-xl">
              <div className="flex items-end justify-between mb-6">
                <div>
                  <p className="text-stone-500 text-sm mb-1">Harga Sewa</p>
                  <p className="text-3xl font-extrabold text-amber-500">
                    Rp {Number(price).toLocaleString()}
                    <span className="text-lg text-stone-400 font-normal">/hari</span>
                  </p>
                </div>
              </div>

              {isBooked && (
                <div className="mb-4 rounded-xl border border-stone-600 bg-stone-900/80 px-4 py-3 text-sm text-stone-300">
                  Barang ini sedang dibooking oleh user lain
                  {activeBooking?.start_date && activeBooking?.end_date
                    ? ` (${activeBooking.start_date} s/d ${activeBooking.end_date})`
                    : ""}
                  {" "}dan sementara tidak dapat disewa.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isBooked}
                  onClick={handleAddToCart}
                  className={
                    isBooked
                      ? "w-full cursor-not-allowed border border-stone-700 bg-stone-800/80 text-stone-500 font-bold py-4 rounded-xl text-sm"
                      : "w-full border border-amber-500 text-amber-400 font-bold py-4 rounded-xl hover:bg-amber-500/10 transition-all text-sm active:scale-[0.98]"
                  }
                >
                  {isBooked ? "Tidak Tersedia" : "+ Tambah ke Keranjang"}
                </button>
                <button
                  type="button"
                  disabled={isBooked}
                  onClick={handleSewa}
                  className={
                    isBooked
                      ? "w-full cursor-not-allowed bg-stone-700 text-stone-400 font-bold py-4 rounded-xl text-sm"
                      : "w-full bg-gradient-to-r from-amber-600 to-orange-600 text-stone-900 font-bold py-4 rounded-xl hover:from-amber-500 hover:to-orange-500 transition-all shadow-[0_0_25px_rgba(217,119,6,0.3)] hover:shadow-[0_0_35px_rgba(217,119,6,0.5)] text-sm active:scale-[0.98]"
                  }
                >
                  {isBooked ? "Sudah Dibooking" : "Sewa Sekarang"}
                </button>
              </div>

              <p className="text-center text-stone-500 text-xs mt-3">
                Kamu akan diarahkan ke halaman pemesanan
              </p>
            </div>

            {/* Contact */}
            <div className="bg-stone-800/50 rounded-2xl border border-stone-700 p-6">
              <p className="text-stone-400 text-sm text-center">
                Ada pertanyaan? 
                <a
                  href="https://wa.me/6282166919100"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:text-emerald-300 ml-1 font-medium transition"
                >
                  Hubungi Kami via WhatsApp →
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
