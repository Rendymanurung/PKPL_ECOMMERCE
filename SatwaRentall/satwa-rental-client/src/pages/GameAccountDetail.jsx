import React, { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { addItemToCart } from "../utils/cartStorage";
import { fetchActiveBookings, findActiveBookingForItem } from "../utils/activeBookings";
import {
  ChevronLeft,
  Search,
  Shield,
  Clock,
  Globe,
  Trophy,
  Minus,
  Plus,
  MessageCircle,
  ChevronUp,
  Sparkles,
  Eye,
} from "lucide-react";
import { API_BASE_URL as API } from "../api";

export default function GameAccountDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [account, setAccount] = useState(null);
  const [activeBooking, setActiveBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [skinSearch, setSkinSearch] = useState("");
  const [selectedDuration, setSelectedDuration] = useState(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const [res, bookingsData] = await Promise.all([
          fetch(`${API}/api/game-accounts/${id}`, { signal: controller.signal }),
          fetchActiveBookings(API, controller.signal),
        ]);
        if (!res.ok) throw new Error("Not found");
        const data = await res.json();
        setAccount(data);
        setActiveBooking(findActiveBookingForItem(bookingsData, "game_account", data?.id ?? id));
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Fetch game account detail error:", err);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [id]);

  /* ─── Loading & 404 ─── */
  if (loading) {
    return (
      <div className="pt-20 min-h-screen flex items-center justify-center bg-[#0a0a0a]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-stone-400 text-sm animate-pulse">Memuat detail akun game...</p>
        </div>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="pt-20 min-h-screen flex flex-col items-center justify-center gap-4 bg-[#0a0a0a]">
        <p className="text-stone-400 text-lg">Akun game tidak ditemukan.</p>
        <Link
          to="/game-accounts"
          className="text-red-400 hover:text-red-300 transition flex items-center gap-1"
        >
          <ChevronLeft size={16} /> Kembali ke Daftar
        </Link>
      </div>
    );
  }

  /* ─── Data derivations ─── */
  const allImages = [];
  if (account.image_url) allImages.push(account.image_url);
  if (Array.isArray(account.images)) {
    account.images.forEach((img) => {
      if (img && !allImages.includes(img)) allImages.push(img);
    });
  }
  if (allImages.length === 0)
    allImages.push("https://placehold.co/600x340/111111/333333?text=No+Image");

  const specs =
    typeof account.specification === "string"
      ? account.specification.split(/,|\n|;/).map((s) => s.trim()).filter(Boolean)
      : Array.isArray(account.specification) ? account.specification : [];

  const pricePerDay = Number(account.price_per_day) || 0;

  // Duration pricing
  const durations = [
    { label: "30D", days: 30, price: pricePerDay * 30 },
    { label: "7D", days: 7, price: pricePerDay * 7 },
    { label: "3D", days: 3, price: pricePerDay * 3 },
    { label: "1D", days: 1, price: pricePerDay },
  ];

  const isBooked = Boolean(activeBooking);

  /* ─── Handlers ─── */
  const handleRentNow = (useSelectedDuration = false) => {
    if (isBooked) return;
    if (!user) {
      alert("Silakan login terlebih dahulu!");
      setTimeout(() => navigate("/login"), 500);
      return;
    }
    localStorage.setItem("selected_game_account", JSON.stringify(account));

    if (selectedDuration !== null) {
      const selectedDays = durations[selectedDuration].days;
      const safeQty = Math.max(1, Number(qty) || 1);
      const totalDays = selectedDays * safeQty;
      const params = new URLSearchParams({
        days: String(totalDays),
        duration: String(selectedDays),
        qty: String(safeQty),
      });
      navigate(`/booking-game/${account.id}?${params.toString()}`, {
        state: { durationDays: selectedDays, qty: safeQty, totalDays },
      });
      return;
    }

    if (useSelectedDuration) {
      alert("Pilih durasi sewa terlebih dahulu.");
      return;
    }

    navigate(`/booking-game/${account.id}`);
  };

  const handleAddToCart = () => {
    if (isBooked) return;
    const item = {
      item_type: "game_account",
      item_id: account.id,
      name: account.name,
      game: account.game,
      price_per_day: Number(account.price_per_day) || 0,
      image_url: account.image_url || "",
      quantity: qty,
      duration_days: selectedDuration !== null ? durations[selectedDuration].days : null,
    };

    try {
      addItemToCart(item, user?.id);
      alert(`${account.name} berhasil ditambahkan ke keranjang.`);
    } catch (error) {
      console.error("Gagal menambahkan akun game ke keranjang:", error);
      alert("Akun game gagal ditambahkan ke keranjang. Coba lagi.");
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* ─── Top bar ─── */}
      <div className="sticky top-0 z-50 bg-[#0a0a0a]/90 backdrop-blur-md border-b border-white/5">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            to="/game-accounts"
            className="flex items-center gap-2 text-stone-400 hover:text-white transition group"
          >
            <ChevronLeft size={18} className="group-hover:-translate-x-0.5 transition-transform" />
            <span className="text-sm font-medium">ALL ACCOUNTS</span>
          </Link>
          <div className="flex items-center gap-3 text-xs text-stone-500">
            <Link to="/" className="hover:text-white transition">Home</Link>
            <span>/</span>
            <Link to="/game-accounts" className="hover:text-white transition">Akun Game</Link>
            <span>/</span>
            <span className="text-stone-300">{account.name}</span>
          </div>
        </div>
      </div>

      {/* ─── Main 2-column layout ─── */}
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row">
        {/* ===== LEFT COLUMN — Scrollable Gallery (60%) ===== */}
        <LeftGallery allImages={allImages} account={account} />

        {/* ===== RIGHT COLUMN — Sticky Info (40%) ===== */}
        <RightPanel
          account={account}
          activeBooking={activeBooking}
          specs={specs}
          skinSearch={skinSearch}
          setSkinSearch={setSkinSearch}
          durations={durations}
          selectedDuration={selectedDuration}
          setSelectedDuration={setSelectedDuration}
          qty={qty}
          setQty={setQty}
          onRentNow={handleRentNow}
          onAddToCart={handleAddToCart}
        />
      </div>
    </div>
  );
}

/* ================================================================
   LEFT COLUMN — Scrollable image gallery
   ================================================================ */
function LeftGallery({ allImages, account }) {
  return (
    <div
      className="w-full lg:w-[60%] overflow-y-auto border-r border-white/5"
      style={{ maxHeight: "calc(100vh - 52px)" }}
    >
      {/* Custom scrollbar styles via inline CSS */}
      <style>{`
        .gallery-scroll::-webkit-scrollbar { width: 6px; }
        .gallery-scroll::-webkit-scrollbar-track { background: #111; }
        .gallery-scroll::-webkit-scrollbar-thumb { background: #333; border-radius: 3px; }
        .gallery-scroll::-webkit-scrollbar-thumb:hover { background: #555; }
      `}</style>

      <div className="gallery-scroll overflow-y-auto p-4 grid grid-cols-2 gap-3" style={{ maxHeight: "calc(100vh - 52px)" }}>
        {allImages.map((img, i) => (
          <div
            key={i}
            className="relative rounded-xl overflow-hidden bg-[#111] border border-white/5 group"
          >
            <img
              src={img}
              alt={`${account.name} - Screenshot ${i + 1}`}
              className="w-full aspect-video object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              loading={i > 2 ? "lazy" : "eager"}
            />
            {/* Overlay label */}
            <div className="absolute top-3 right-3 flex items-center gap-2">
              {i === 0 && (
                <span className="bg-red-600/90 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-1 rounded uppercase tracking-wider">
                  Preview
                </span>
              )}
              <span className="bg-black/60 backdrop-blur-sm text-white/70 text-[10px] px-2 py-1 rounded">
                {i + 1}/{allImages.length}
              </span>
            </div>
            {/* Name overlay at bottom */}
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
              <p className="text-white text-xs font-medium truncate">
                {account.name} — Gambar {i + 1}
              </p>
            </div>
          </div>
        ))}

        {/* Bottom padding spacer */}
        <div className="h-4" />
      </div>
    </div>
  );
}

/* ================================================================
   RIGHT COLUMN — Sticky detail panel
   ================================================================ */
function RightPanel({
  account,
  activeBooking = null,
  specs,
  skinSearch,
  setSkinSearch,
  durations,
  selectedDuration,
  setSelectedDuration,
  qty,
  setQty,
  onRentNow,
  onAddToCart,
}) {
  const isBooked = Boolean(activeBooking);
  // Filter specs by search
  const filteredSpecs = useMemo(() => {
    if (!skinSearch.trim()) return specs;
    return specs.filter((s) =>
      s.toLowerCase().includes(skinSearch.toLowerCase())
    );
  }, [specs, skinSearch]);

  return (
    <div
      className="w-full lg:w-[40%] lg:sticky lg:top-[52px] overflow-y-auto"
      style={{ maxHeight: "calc(100vh - 52px)" }}
    >
      <style>{`
        .info-scroll::-webkit-scrollbar { width: 5px; }
        .info-scroll::-webkit-scrollbar-track { background: transparent; }
        .info-scroll::-webkit-scrollbar-thumb { background: #222; border-radius: 3px; }
        .info-scroll::-webkit-scrollbar-thumb:hover { background: #444; }
      `}</style>

      <div className="info-scroll overflow-y-auto p-6 lg:p-8 space-y-6" style={{ maxHeight: "calc(100vh - 52px)" }}>
        {/* ── Header: Account Name + Badge ── */}
        <div>
          <div className="flex items-center gap-4 mb-3">
            {/* Rank badge placeholder */}
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-amber-600 to-yellow-500 flex items-center justify-center shadow-lg shadow-amber-900/30 flex-shrink-0">
              <Trophy size={24} className="text-stone-900" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-extrabold text-white leading-tight truncate">
                {account.name}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <span className="bg-stone-800 text-stone-400 text-[10px] font-bold px-2 py-0.5 rounded border border-stone-700 uppercase">
                  {account.game}
                </span>
              </div>
            </div>
          </div>

          {account.description && (
            <p className="text-stone-500 text-sm leading-relaxed mt-2">{account.description}</p>
          )}
        </div>

        {/* ── Status Grid ── */}
        <div className="bg-[#111] rounded-xl border border-white/5 divide-y divide-white/5">
          <StatusRow icon={<Shield size={14} />} label="Status">
            {isBooked ? (
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-stone-400 rounded-full" />
                <span className="text-stone-400 font-medium text-sm">Sudah Dibooking</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                <span className="text-emerald-400 font-medium text-sm">Ready to Use</span>
              </span>
            )}
          </StatusRow>
          <StatusRow icon={<Clock size={14} />} label="Rent Count">
            <span className="text-white text-sm font-medium">—</span>
          </StatusRow>
          <StatusRow icon={<Globe size={14} />} label="Region">
            <span className="text-white text-sm font-medium">IDN</span>
          </StatusRow>
          <StatusRow icon={<Trophy size={14} />} label="Rank">
            <span className="text-amber-400 text-sm font-bold">{account.name?.split("|")[0]?.trim() || account.game}</span>
          </StatusRow>
        </div>

        {/* ── Skin / Specification List ── */}
        {specs.length > 0 && (
          <div className="bg-[#111] rounded-xl border border-white/5 overflow-hidden">
            {/* Skin header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-amber-400" />
                <span className="text-white text-sm font-bold">Detail Akun</span>
                <ChevronUp size={14} className="text-stone-500" />
              </div>
              <span className="text-stone-400 text-sm">{specs.length} Items</span>
            </div>

            {/* Search */}
            <div className="px-4 py-3 border-b border-white/5">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={skinSearch}
                  onChange={(e) => setSkinSearch(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg pl-8 pr-4 py-2 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/20 transition"
                />
              </div>
            </div>

            {/* Chips area — scrollable */}
            <div className="px-4 py-3 max-h-[220px] overflow-y-auto">
              <div className="flex flex-wrap gap-2">
                {filteredSpecs.length > 0 ? (
                  filteredSpecs.map((sp, i) => (
                    <span
                      key={i}
                      className="bg-[#1a1a1a] hover:bg-[#222] border border-white/10 hover:border-white/20 text-stone-300 text-xs px-3 py-1.5 rounded-lg cursor-default transition-colors duration-200"
                    >
                      {sp}
                    </span>
                  ))
                ) : (
                  <p className="text-stone-600 text-xs italic">
                    {skinSearch ? "Tidak ditemukan." : "Belum ada data."}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {isBooked && (
          <div className="rounded-xl border border-stone-600 bg-stone-900/90 px-4 py-3 text-sm text-stone-300">
            Akun game ini sedang dibooking oleh user lain
            {activeBooking?.start_date && activeBooking?.end_date
              ? ` (${activeBooking.start_date} s/d ${activeBooking.end_date})`
              : ""}
            {" "}dan sementara tidak dapat disewa.
          </div>
        )}

        {/* ── Action Buttons ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isBooked}
            onClick={onAddToCart}
            className={
              isBooked
                ? "cursor-not-allowed border border-stone-700 bg-stone-800/80 text-stone-500 font-bold py-3.5 rounded-xl text-sm"
                : "border border-amber-500/60 hover:bg-amber-500/10 text-amber-400 font-bold py-3.5 rounded-xl transition-all active:scale-[0.97] text-sm"
            }
          >
            {isBooked ? "Tidak Tersedia" : "+ Tambah ke Keranjang"}
          </button>
          <button
            type="button"
            disabled={isBooked}
            onClick={() => onRentNow(false)}
            className={
              isBooked
                ? "cursor-not-allowed bg-stone-700 text-stone-400 font-bold py-3.5 rounded-xl text-sm uppercase tracking-wider"
                : "relative bg-gradient-to-r from-red-700 to-red-600 hover:from-red-600 hover:to-red-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-red-900/30 hover:shadow-red-800/50 active:scale-[0.97] text-sm uppercase tracking-wider"
            }
          >
            {isBooked ? "Sudah Dibooking" : "Rent Now"}
          </button>
        </div>

        {/* ── Duration Pricing Grid ── */}
        <div className="grid grid-cols-4 gap-2">
          {durations.map((d, i) => (
            <button
              key={d.label}
              onClick={() => setSelectedDuration(i)}
              className={`relative flex flex-col items-center justify-center py-4 rounded-xl border transition-all duration-200 ${
                selectedDuration === i
                  ? "bg-red-600/10 border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.15)]"
                  : "bg-[#111] border-white/5 hover:border-white/20 hover:bg-[#151515]"
              }`}
            >
              <span
                className={`text-sm font-extrabold ${
                  selectedDuration === i ? "text-red-400" : "text-white"
                }`}
              >
                {d.label}
              </span>
              <span
                className={`text-[10px] mt-1 ${
                  selectedDuration === i ? "text-red-400/70" : "text-stone-500"
                }`}
              >
                IDR {d.price.toLocaleString("id-ID")}
              </span>
              {selectedDuration === i && (
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-[#0a0a0a]" />
              )}
            </button>
          ))}
        </div>

        {/* ── Quantity ── */}
        <div className="flex items-center justify-between">
          <span className="text-stone-400 text-sm font-medium">Qty</span>
          <div className="flex items-center gap-0 border border-white/10 rounded-lg overflow-hidden">
            <button
              onClick={() => setQty(Math.max(1, qty - 1))}
              className="w-10 h-10 flex items-center justify-center bg-[#111] hover:bg-[#1a1a1a] text-stone-400 hover:text-white transition"
            >
              <Minus size={14} />
            </button>
            <div className="w-12 h-10 flex items-center justify-center bg-[#0a0a0a] text-white text-sm font-bold border-x border-white/10">
              {qty}
            </div>
            <button
              onClick={() => setQty(qty + 1)}
              className="w-10 h-10 flex items-center justify-center bg-[#111] hover:bg-[#1a1a1a] text-stone-400 hover:text-white transition"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        {/* ── Select Duration / Confirm Button ── */}
        <button
          disabled={isBooked}
          onClick={() => {
            if (isBooked) return;
            onRentNow(true);
          }}
          className={
            isBooked
              ? "w-full cursor-not-allowed bg-stone-800 border border-stone-700 text-stone-500 font-semibold py-4 rounded-xl text-sm"
              : "w-full bg-[#111] hover:bg-[#1a1a1a] border border-white/10 hover:border-white/20 text-stone-300 font-semibold py-4 rounded-xl transition-all text-sm active:scale-[0.98]"
          }
        >
          {isBooked
            ? "Sudah Dibooking"
            : selectedDuration !== null
            ? `Konfirmasi — IDR ${(durations[selectedDuration].price * qty).toLocaleString("id-ID")}`
            : "Select Duration"}
        </button>

        {/* ── Contact ── */}
        <div className="border-t border-white/5 pt-5">
          <a
            href="https://wa.me/6282166919100"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 text-stone-500 hover:text-emerald-400 text-sm transition group"
          >
            <MessageCircle size={14} className="group-hover:text-emerald-400 transition" />
            <span>Any Questions?</span>
          </a>
          <a
            href="https://wa.me/6282166919100"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 text-stone-600 hover:text-stone-300 text-xs mt-2 transition"
          >
            Ask Our Team
          </a>
        </div>

        {/* Bottom spacer */}
        <div className="h-4" />
      </div>
    </div>
  );
}

/* ================================================================
   STATUS ROW — small helper
   ================================================================ */
function StatusRow({ icon, label, children }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div className="flex items-center gap-2 text-stone-500">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}:</span>
      </div>
      {children}
    </div>
  );
}
