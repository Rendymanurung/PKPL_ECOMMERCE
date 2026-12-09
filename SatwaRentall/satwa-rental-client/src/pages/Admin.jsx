import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import BulletListField from "../components/BulletListField.jsx";
import { API_BASE_URL as API } from "../api";
import {
  formatDateTime,
  formatRupiah,
  getBookingStatusMeta,
  getPaymentStatusMeta,
  getReturnConditionLabel,
  RETURN_CONDITION_OPTIONS,
} from "../utils/bookingStatus";

export default function Admin() {
  const { user, token, logout } = useAuth();
  const nav = useNavigate();

  // ==========================
  // TAB STATE
  // ==========================
  const [activeTab, setActiveTab] = useState("barang");

  // ==========================
  // BARANG STATE
  // ==========================
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    id: null,
    nama: "",
    jenis: "",
    harga: "",
    gambar: "",
    spesifikasi: [],
    images: []
  });
  const [specDraft, setSpecDraft] = useState("");
  const [imageDraft, setImageDraft] = useState("");

  // ==========================
  // AKUN GAME STATE
  // ==========================
  const [gameAccounts, setGameAccounts] = useState([]);
  const [gameForm, setGameForm] = useState({
    id: null,
    nama: "",
    game: "",
    harga: "",
    gambar: "",
    deskripsi: "",
    spesifikasi: [],
    images: []
  });
  const [gameSpecDraft, setGameSpecDraft] = useState("");
  const [gameImageDraft, setGameImageDraft] = useState("");

  // ==========================
  // LOG STATE
  // ==========================
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [verifying, setVerifying] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [logFilter, setLogFilter] = useState("all");
  const [inspectTarget, setInspectTarget] = useState(null);
  const [inspectCondition, setInspectCondition] = useState("good");
  const [inspectDamageFee, setInspectDamageFee] = useState("0");
  const [inspectNote, setInspectNote] = useState("");
  const [inspectSubmitting, setInspectSubmitting] = useState(false);
  const [inspectError, setInspectError] = useState("");
  const verificationLock = useRef(false);

  // ==========================
  // FETCH FUNCTIONS
  // ==========================
  const loadVehicles = async () => {
    try {
      const res = await fetch(`${API}/api/vehicles`);
      const data = await res.json();
      if (Array.isArray(data)) setVehicles(data);
    } catch (err) {
      console.error("Fetch vehicles error:", err);
    }
  };

  const loadGameAccounts = async () => {
    try {
      const res = await fetch(`${API}/api/game-accounts`);
      const data = await res.json();
      if (Array.isArray(data)) setGameAccounts(data);
    } catch (err) {
      console.error("Fetch game accounts error:", err);
    }
  };

  const loadLogs = async (silent = false, signal) => {
    if (!silent) setLoadingLogs(true);
    try {
      const res = await fetch(`${API}/api/bookings/all`, {
        headers: { Authorization: `Bearer ${token}` },
        signal
      });
      if (res.status === 401) {
        logout();
        nav("/login", { replace: true, state: { sessionExpired: true } });
        return;
      }
      if (!res.ok) throw new Error(`Failed load logs: ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid booking data");
      if (!signal?.aborted) {
        setLogs(data);
        setLogsError("");
        setLastUpdated(new Date());
      }
    } catch (err) {
      if (signal?.aborted) return;
      setLogsError("Gagal memuat data transaksi. Silakan coba lagi.");
      console.error("Load logs error:", err);
    } finally {
      if (!silent && !signal?.aborted) setLoadingLogs(false);
    }
  };

  // ==========================
  // CHECK ADMIN & LOAD DATA
  // ==========================
  useEffect(() => {
    if (!user || user.role !== "admin") {
      alert("Akses ditolak! Anda bukan admin.");
      nav("/login");
      return;
    }
    loadVehicles();
    loadGameAccounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ==========================
  // AUTO REFRESH LOG TRANSAKSI
  // ==========================
  useEffect(() => {
    if (!user || user.role !== "admin" || !token || activeTab !== "logs") return;
    const controller = new AbortController();
    let timer;
    const refresh = async (silent = false) => {
      await loadLogs(silent, controller.signal);
      if (!controller.signal.aborted) {
        timer = setTimeout(() => refresh(true), 5000);
      }
    };
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, user, token, refreshKey]);

  // ==========================
  // BARANG CRUD
  // ==========================
  const resetForm = () => {
    setForm({ id: null, nama: "", jenis: "", harga: "", gambar: "", spesifikasi: [], images: [] });
    setSpecDraft("");
    setImageDraft("");
  };

  const save = async (e) => {
    e.preventDefault();
    if (!form.nama || !form.harga) return alert("Isi nama dan harga.");

    const finalSpecs = [...form.spesifikasi, ...(specDraft.trim() ? [specDraft.trim()] : [])]
      .map((s) => s.trim())
      .filter((s) => s !== "");
    const finalImages = [...form.images, ...(imageDraft.trim() ? [imageDraft.trim()] : [])]
      .map((s) => s.trim())
      .filter((s) => s !== "");

    const payload = {
      name: form.nama,
      type: form.jenis,
      price_per_day: Number(form.harga),
      image_url: form.gambar,
      specification: finalSpecs,
      images: finalImages
    };

    const method = form.id ? "PUT" : "POST";
    const endpoint = form.id ? `${API}/api/vehicles/${form.id}` : `${API}/api/vehicles`;

    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) return alert(data.msg || "Gagal menyimpan.");
      loadVehicles();
      resetForm();
    } catch (err) {
      console.error("Save vehicle error:", err);
      alert("Server error saat menyimpan barang.");
    }
  };

  const edit = (v) => {
    let specList = [];
    if (v.specification && Array.isArray(v.specification)) {
      specList = v.specification
        .map((s) => {
          if (typeof s === "object" && s !== null) {
            return s.key && s.value ? `${s.key}: ${s.value}` : JSON.stringify(s);
          }
          return String(s);
        })
        .map((s) => s.trim())
        .filter((s) => s !== "");
    }

    setForm({
      id: v.id,
      nama: v.name || "",
      jenis: v.type || "",
      harga: v.price_per_day ?? "",
      gambar: v.image_url || "",
      spesifikasi: specList,
      images: Array.isArray(v.images) ? v.images.filter(Boolean) : []
    });
    setSpecDraft("");
    setImageDraft("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (id) => {
    if (!confirm("Hapus barang ini?")) return;
    try {
      const res = await fetch(`${API}/api/vehicles/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) return alert(data.msg || "Gagal menghapus.");
      loadVehicles();
    } catch (err) {
      console.error("Delete vehicle error:", err);
      alert("Server error saat menghapus barang.");
    }
  };

  // ==========================
  // AKUN GAME CRUD
  // ==========================
  const resetGameForm = () => {
    setGameForm({ id: null, nama: "", game: "", harga: "", gambar: "", deskripsi: "", spesifikasi: [], images: [] });
    setGameSpecDraft("");
    setGameImageDraft("");
  };

  const saveGame = async (e) => {
    e.preventDefault();
    if (!gameForm.nama || !gameForm.harga || !gameForm.game) return alert("Isi nama, game, dan harga.");

    const finalSpecs = [...gameForm.spesifikasi, ...(gameSpecDraft.trim() ? [gameSpecDraft.trim()] : [])]
      .map((s) => s.trim())
      .filter((s) => s !== "");
    const finalImages = [...gameForm.images, ...(gameImageDraft.trim() ? [gameImageDraft.trim()] : [])]
      .map((s) => s.trim())
      .filter((s) => s !== "");

    const payload = {
      name: gameForm.nama,
      game: gameForm.game,
      price_per_day: Number(gameForm.harga),
      image_url: gameForm.gambar,
      description: gameForm.deskripsi,
      specification: finalSpecs,
      images: finalImages
    };

    const method = gameForm.id ? "PUT" : "POST";
    const endpoint = gameForm.id ? `${API}/api/game-accounts/${gameForm.id}` : `${API}/api/game-accounts`;

    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) return alert(data.msg || "Gagal menyimpan.");
      loadGameAccounts();
      resetGameForm();
    } catch (err) {
      console.error("Save game account error:", err);
      alert("Server error saat menyimpan akun game.");
    }
  };

  const editGame = (a) => {
    let specList = [];
    if (a.specification && Array.isArray(a.specification)) {
      specList = a.specification
        .map((s) => {
          if (typeof s === "object" && s !== null) {
            return s.key && s.value ? `${s.key}: ${s.value}` : JSON.stringify(s);
          }
          return String(s);
        })
        .map((s) => s.trim())
        .filter((s) => s !== "");
    }

    setGameForm({
      id: a.id,
      nama: a.name || "",
      game: a.game || "",
      harga: a.price_per_day ?? "",
      gambar: a.image_url || "",
      deskripsi: a.description || "",
      spesifikasi: specList,
      images: Array.isArray(a.images) ? a.images.filter(Boolean) : []
    });
    setGameSpecDraft("");
    setGameImageDraft("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const removeGame = async (id) => {
    if (!confirm("Hapus akun game ini?")) return;
    try {
      const res = await fetch(`${API}/api/game-accounts/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) return alert(data.msg || "Gagal menghapus.");
      loadGameAccounts();
    } catch (err) {
      console.error("Delete game account error:", err);
      alert("Server error saat menghapus akun game.");
    }
  };

  // ==========================
  // ADMIN ACTIONS ON BOOKINGS
  // ==========================
  const markPaid = async (bookingId) => {
    if (verificationLock.current || logsError || !token || user?.role !== "admin") return;
    if (!confirm("Pastikan pembayaran sudah diterima. Tandai sebagai LUNAS?")) return;
    verificationLock.current = true;
    setVerifying(bookingId);
    try {
      const res = await fetch(`${API}/api/bookings/${bookingId}/pay`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ set_status_to: "paid", payment_method: "admin_verify" })
      });
      if (!res.ok) {
        console.error("markPaid failed:", res.status, await res.text());
        alert("Gagal memverifikasi pembayaran. Silakan coba lagi.");
        return;
      }
      setRefreshKey((key) => key + 1);
      alert("Pembayaran ditandai LUNAS. Data akan diperbarui.");
    } catch (err) {
      console.error("markPaid error:", err);
      alert("Server error saat memverifikasi pembayaran.");
    } finally {
      verificationLock.current = false;
      setVerifying(null);
    }
  };

  const updateBookingStatus = async (bookingId, bookingStatus, extraPayload = {}) => {
    if (verificationLock.current || logsError || !token || user?.role !== "admin") return false;
    verificationLock.current = true;
    setVerifying(bookingId);
    try {
      const res = await fetch(`${API}/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ booking_status: bookingStatus, ...extraPayload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.msg || "Gagal memperbarui status pesanan.");
        return false;
      }
      setRefreshKey((key) => key + 1);
      alert(data.msg || "Status pesanan berhasil diperbarui.");
      return true;
    } catch (err) {
      console.error("updateBookingStatus error:", err);
      alert("Server error saat memperbarui status pesanan.");
      return false;
    } finally {
      verificationLock.current = false;
      setVerifying(null);
    }
  };

  const handleStartRental = async (bookingId) => {
    if (!confirm("Tandai barang/akun sudah diserahkan kepada penyewa (status Sedang Disewa)?")) return;
    await updateBookingStatus(bookingId, "active");
  };

  const handleRejectReturn = async (bookingId) => {
    const reason = window.prompt(
      "Alasan menolak pengajuan pengembalian (opsional):",
      "Barang belum diterima di lokasi pengembalian"
    );
    if (reason === null) return;
    await updateBookingStatus(bookingId, "active", { return_note: reason.trim() });
  };

  const handleCancelOrder = async (bookingId) => {
    if (!confirm("Batalkan pesanan ini? Item akan langsung tersedia kembali di katalog.")) return;
    await updateBookingStatus(bookingId, "cancelled");
  };

  const openInspectModal = (booking) => {
    setInspectTarget(booking);
    setInspectCondition(booking.return_condition || "good");
    setInspectDamageFee(String(booking.return_summary?.damage_fee ?? booking.damage_fee ?? 0));
    setInspectNote(booking.return_note || "");
    setInspectError("");
  };

  const handleConfirmReturn = async (event) => {
    event.preventDefault();
    if (!inspectTarget) return;
    const numericDamage = Number(inspectDamageFee || 0);
    if (!Number.isFinite(numericDamage) || numericDamage < 0) {
      setInspectError("Biaya kerusakan harus berupa angka >= 0.");
      return;
    }
    setInspectError("");
    setInspectSubmitting(true);
    const ok = await updateBookingStatus(inspectTarget.id, "completed", {
      return_condition: inspectCondition,
      return_note: inspectNote.trim(),
      damage_fee: Math.round(numericDamage),
    });
    setInspectSubmitting(false);
    if (ok) {
      setInspectTarget(null);
    }
  };

  const logCounts = {
    all: logs.length,
    pending_pay: logs.filter((l) => l.payment_status === "pending" && l.booking_status === "booked").length,
    ongoing: logs.filter((l) => l.payment_status === "paid" && ["booked", "active"].includes(l.booking_status)).length,
    return_requested: logs.filter((l) => l.booking_status === "return_requested").length,
    completed: logs.filter((l) => l.booking_status === "completed").length,
  };

  const filteredLogs = logs.filter((l) => {
    if (logFilter === "pending_pay") return l.payment_status === "pending" && l.booking_status === "booked";
    if (logFilter === "ongoing") return l.payment_status === "paid" && ["booked", "active"].includes(l.booking_status);
    if (logFilter === "return_requested") return l.booking_status === "return_requested";
    if (logFilter === "completed") return l.booking_status === "completed";
    return true;
  });

  const statusClass = (status) => {
    if (["paid", "completed"].includes(status)) return "bg-emerald-500/20 text-emerald-400";
    if (status === "active") return "bg-sky-500/20 text-sky-300";
    if (status === "return_requested") return "bg-orange-500/20 text-orange-300";
    if (["pending", "booked"].includes(status)) return "bg-amber-500/20 text-amber-400";
    if (["failed", "cancelled", "expired"].includes(status)) return "bg-red-500/20 text-red-400";
    return "bg-stone-700 text-stone-300";
  };

  // ==========================
  // RENDER
  // ==========================
  return (
    <div className="p-6 container mx-auto min-h-screen text-stone-200">
      {/* HEADER */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-amber-500">Dashboard Admin</h1>
        <div>
          <span className="mr-4">Halo, {user?.username}</span>
          <button
            onClick={() => { logout(); nav("/login"); }}
            className="bg-stone-800 text-stone-300 px-4 py-1.5 rounded-lg hover:bg-stone-700 transition"
          >
            Logout
          </button>
        </div>
      </div>

      {/* TABS */}
      <div className="flex gap-2 mb-8 border-b border-stone-700 pb-3">
        <button
          onClick={() => setActiveTab("barang")}
          className={`px-5 py-2.5 rounded-t-xl font-semibold transition ${activeTab === "barang" ? "bg-amber-600 text-stone-900" : "bg-stone-800 text-stone-400 hover:bg-stone-700"}`}
        >
          📦 Barang
        </button>
        <button
          onClick={() => setActiveTab("game")}
          className={`px-5 py-2.5 rounded-t-xl font-semibold transition ${activeTab === "game" ? "bg-orange-600 text-stone-100" : "bg-stone-800 text-stone-400 hover:bg-stone-700"}`}
        >
          Akun Game
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`px-5 py-2.5 rounded-t-xl font-semibold transition ${activeTab === "logs" ? "bg-emerald-600 text-white" : "bg-stone-800 text-stone-400 hover:bg-stone-700"}`}
        >
          📋 Log Transaksi
        </button>
      </div>

      {/* ===== TAB: BARANG ===== */}
      {activeTab === "barang" && (
        <>
          {/* FORM INPUT */}
          <div className="mb-8 max-w-2xl rounded-2xl border border-stone-700 bg-stone-800/90 p-6 md:p-8 shadow-xl">
            <div className="mb-6 flex items-center justify-between border-b border-stone-700 pb-3">
              <h2 className="text-xl font-bold text-amber-500">
                {form.id ? "Edit Barang" : "Tambah Barang"}
              </h2>
              {form.id && (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-400">
                  Mode Edit #{form.id}
                </span>
              )}
            </div>

            <form onSubmit={save} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">Nama Barang</label>
                  <input
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    placeholder="Contoh: Kamera Sony A7 III"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">Jenis</label>
                  <input
                    value={form.jenis}
                    onChange={(e) => setForm({ ...form, jenis: e.target.value })}
                    placeholder="Elektronik / Kamera / dll"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">Harga per Hari (Rp)</label>
                  <input
                    value={form.harga}
                    onChange={(e) => setForm({ ...form, harga: e.target.value })}
                    placeholder="Contoh: 150000"
                    type="number"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">URL Gambar Utama</label>
                  <input
                    value={form.gambar}
                    onChange={(e) => setForm({ ...form, gambar: e.target.value })}
                    placeholder="https://example.com/gambar.jpg"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {form.gambar?.trim() && (
                <div className="flex items-center gap-3 rounded-xl border border-stone-700/80 bg-stone-900/60 p-3">
                  <img
                    src={form.gambar}
                    alt="Preview utama"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    className="h-14 w-20 rounded-lg border border-stone-700 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-300">Preview Gambar Utama</p>
                    <p className="truncate text-xs text-stone-500">{form.gambar}</p>
                  </div>
                </div>
              )}

              <BulletListField
                label="Spesifikasi"
                helperText="Tambahkan poin spesifikasi satu per satu tanpa perlu tekan Enter untuk baris baru."
                items={form.spesifikasi}
                onChange={(next) => setForm({ ...form, spesifikasi: next })}
                draft={specDraft}
                onDraftChange={setSpecDraft}
                placeholder="Contoh: AC Dingin / 7 Kursi / Transmisi Manual"
                addButtonLabel="Tambah"
                accent="amber"
              />

              <BulletListField
                label="Foto Detail"
                helperText="Tambahkan URL foto tambahan satu per satu."
                items={form.images}
                onChange={(next) => setForm({ ...form, images: next })}
                draft={imageDraft}
                onDraftChange={setImageDraft}
                placeholder="https://example.com/foto1.jpg"
                addButtonLabel="Tambah Foto"
                accent="amber"
                isImageList
              />

              <div className="flex gap-3 border-t border-stone-700/80 pt-4">
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-6 py-2.5 font-bold text-stone-900 transition hover:bg-amber-500"
                >
                  {form.id ? "Update Barang" : "Simpan Barang"}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl bg-stone-700 px-6 py-2.5 text-stone-300 transition hover:bg-stone-600"
                >
                  {form.id ? "Batal Edit" : "Reset"}
                </button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {vehicles.filter(Boolean).map((v) => (
              <div key={v.id} className="bg-stone-800 p-5 rounded-2xl shadow border border-stone-700">
                <img src={v.image_url} alt={v.name} className="h-40 w-full object-cover mb-4 rounded-xl" />
                <h3 className="font-bold text-stone-100">{v.name}</h3>
                <p className="text-sm text-stone-400 mb-1">{v.type}</p>
                <p className="text-amber-500 font-bold">Rp {Number(v.price_per_day).toLocaleString()}</p>
                <div className="flex gap-2 mt-4">
                  <button onClick={() => edit(v)} className="px-4 py-1.5 bg-yellow-500/20 text-yellow-500 border border-yellow-500/50 rounded hover:bg-yellow-500 hover:text-stone-900 transition">Edit</button>
                  <button onClick={() => remove(v.id)} className="px-4 py-1.5 bg-red-500/20 text-red-400 border border-red-500/50 rounded hover:bg-red-500 hover:text-white transition">Hapus</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ===== TAB: AKUN GAME ===== */}
      {activeTab === "game" && (
        <>
          {/* FORM INPUT GAME */}
          <div className="mb-8 max-w-2xl rounded-2xl border border-stone-700 border-l-4 border-l-orange-500 bg-stone-800/90 p-6 md:p-8 shadow-xl">
            <div className="mb-6 flex items-center justify-between border-b border-stone-700 pb-3">
              <h2 className="text-xl font-bold text-orange-500">
                {gameForm.id ? "Edit Akun Game" : "Tambah Akun Game"}
              </h2>
              {gameForm.id && (
                <span className="rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-400">
                  Mode Edit #{gameForm.id}
                </span>
              )}
            </div>

            <form onSubmit={saveGame} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">Nama Akun</label>
                  <input
                    value={gameForm.nama}
                    onChange={(e) => setGameForm({ ...gameForm, nama: e.target.value })}
                    placeholder="Contoh: Akun ML Sultan"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">Nama Game</label>
                  <input
                    value={gameForm.game}
                    onChange={(e) => setGameForm({ ...gameForm, game: e.target.value })}
                    placeholder="Contoh: Mobile Legends"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">Harga per Hari (Rp)</label>
                  <input
                    value={gameForm.harga}
                    onChange={(e) => setGameForm({ ...gameForm, harga: e.target.value })}
                    placeholder="Contoh: 50000"
                    type="number"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-stone-300">URL Gambar Utama</label>
                  <input
                    value={gameForm.gambar}
                    onChange={(e) => setGameForm({ ...gameForm, gambar: e.target.value })}
                    placeholder="https://example.com/gambar.jpg"
                    className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-stone-300">Deskripsi Singkat</label>
                <input
                  value={gameForm.deskripsi}
                  onChange={(e) => setGameForm({ ...gameForm, deskripsi: e.target.value })}
                  placeholder="Deskripsi singkat tentang akun game"
                  className="w-full rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <BulletListField
                label="Detail Akun"
                helperText="Tambahkan poin detail akun satu per satu."
                items={gameForm.spesifikasi}
                onChange={(next) => setGameForm({ ...gameForm, spesifikasi: next })}
                draft={gameSpecDraft}
                onDraftChange={setGameSpecDraft}
                placeholder="Contoh: Rank Mythical Glory / 150+ Skin"
                addButtonLabel="Tambah"
                accent="orange"
              />

              <BulletListField
                label="Foto Detail / Screenshot"
                helperText="Tambahkan URL screenshot akun satu per satu."
                items={gameForm.images}
                onChange={(next) => setGameForm({ ...gameForm, images: next })}
                draft={gameImageDraft}
                onDraftChange={setGameImageDraft}
                placeholder="https://example.com/screenshot1.jpg"
                addButtonLabel="Tambah Foto"
                accent="orange"
                isImageList
              />

              <div className="flex gap-3 border-t border-stone-700/80 pt-4">
                <button
                  type="submit"
                  className="rounded-xl bg-orange-600 px-6 py-2.5 font-bold text-stone-100 transition hover:bg-orange-500"
                >
                  {gameForm.id ? "Update Akun Game" : "Simpan Akun Game"}
                </button>
                <button
                  type="button"
                  onClick={resetGameForm}
                  className="rounded-xl bg-stone-700 px-6 py-2.5 text-stone-300 transition hover:bg-stone-600"
                >
                  {gameForm.id ? "Batal Edit" : "Reset"}
                </button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {gameAccounts.filter(Boolean).map((a) => (
              <div key={a.id} className="bg-stone-800 p-5 rounded-2xl shadow border-l-4 border-l-orange-500 border border-stone-700">
                <img src={a.image_url || "https://placehold.co/400x200/1a1a2e/e94560?text=Game"} alt={a.name} className="h-40 w-full object-cover mb-4 rounded-xl" />
                <h3 className="font-bold text-stone-100">{a.name}</h3>
                <p className="text-sm text-orange-500 font-medium mb-1">{a.game}</p>
                {a.description && <p className="text-sm text-stone-400 mb-2">{a.description}</p>}
                <p className="text-amber-500 font-bold">Rp {Number(a.price_per_day).toLocaleString()}/hari</p>
                <div className="flex gap-2 mt-4">
                  <button onClick={() => editGame(a)} className="px-4 py-1.5 bg-yellow-500/20 text-yellow-500 border border-yellow-500/50 rounded hover:bg-yellow-500 hover:text-stone-900 transition">Edit</button>
                  <button onClick={() => removeGame(a.id)} className="px-4 py-1.5 bg-red-500/20 text-red-400 border border-red-500/50 rounded hover:bg-red-500 hover:text-white transition">Hapus</button>
                </div>
              </div>
            ))}
            {gameAccounts.length === 0 && (
              <p className="text-stone-500 col-span-3 text-center py-8">Belum ada akun game. Tambahkan akun game pertama Anda!</p>
            )}
          </div>
        </>
      )}

      {/* ===== TAB: LOG TRANSAKSI ===== */}
      {activeTab === "logs" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-xl font-bold text-amber-500">Log Transaksi & Pengembalian</h2>
              <p className="text-xs text-stone-400 mt-1">Pembaruan otomatis setiap 5 detik setelah request selesai.</p>
              <p className="text-xs text-stone-400">Terakhir berhasil: {lastUpdated ? lastUpdated.toLocaleTimeString("id-ID") : "Belum ada"}</p>
            </div>
            <button type="button" disabled={loadingLogs || verifying !== null} onClick={() => setRefreshKey((key) => key + 1)} className="px-4 py-2 bg-stone-700 rounded-lg hover:bg-stone-600 disabled:opacity-50">{loadingLogs ? "Memuat..." : "Refresh"}</button>
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {[
              { key: "all", label: "Semua" },
              { key: "pending_pay", label: "Menunggu Bayar" },
              { key: "ongoing", label: "Siap / Sedang Disewa" },
              { key: "return_requested", label: "Pengajuan Kembali" },
              { key: "completed", label: "Selesai" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLogFilter(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  logFilter === tab.key
                    ? "border-emerald-500 bg-emerald-600 text-white"
                    : "border-stone-700 bg-stone-800 text-stone-300 hover:border-stone-500"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    tab.key === "return_requested" && logCounts.return_requested > 0
                      ? "bg-orange-500 text-stone-950 font-bold"
                      : "bg-stone-900/60 text-stone-300"
                  }`}
                >
                  {logCounts[tab.key]}
                </span>
              </button>
            ))}
          </div>

          <div className="bg-stone-800 p-6 shadow-xl border border-stone-700 rounded-2xl">
            {loadingLogs && <p className="text-stone-400">Memuat log...</p>}
            {logsError && <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-400">{logsError}{logs.length > 0 ? " Data terakhir mungkin sudah tidak terbaru." : ""}</p>}
            {!loadingLogs && !logsError && lastUpdated && filteredLogs.length === 0 && (
              <p className="text-stone-400">Tidak ada transaksi pada filter ini.</p>
            )}

            {filteredLogs.map((l) => {
              const paymentMeta = getPaymentStatusMeta(l.payment_status);
              const bookingMeta = getBookingStatusMeta(l.booking_status);
              const summary = l.return_summary || {};
              return (
                <div key={l.id} className="border-b border-stone-700 py-5 last:border-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h3 className="font-bold text-stone-100">
                        {l.vehicles?.name || l.game_accounts?.name || "— Item"}
                      </h3>
                      {(l.game_accounts?.name || l.game_account_id) && (
                        <span className="text-xs bg-orange-500/20 text-orange-400 border border-orange-500/30 px-2 py-0.5 rounded-full font-bold">Akun Game</span>
                      )}
                      {(l.vehicles?.name || l.vehicle_id != null) && (
                        <span className="text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">📦 Barang</span>
                      )}
                      <span className="text-xs text-stone-500 font-mono">({l.booking_code})</span>
                    </div>
                    <p className="text-sm text-stone-400">{l.start_date} → {l.end_date}</p>
                    <p className="text-sm text-amber-500 font-bold">{formatRupiah(l.total_price)}</p>
                    <p className="text-sm text-stone-400 flex flex-wrap items-center gap-2">
                      <span>Pembayaran: <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusClass(l.payment_status)}`}>{paymentMeta.label}</span></span>
                      <span>Status: <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${statusClass(l.booking_status)}`}>{bookingMeta.label}</span></span>
                    </p>
                    <p className="text-sm text-stone-400">Pelanggan: <span className="font-semibold text-stone-200">{l.users?.username || l.users?.email || "Anon"}</span> ({l.users?.email || "-"})</p>
                    {(l.pickup_location || l.dropoff_location) && (
                      <p className="text-xs text-stone-400">
                        {l.pickup_location && <span>Ambil: <span className="text-stone-300">{l.pickup_location}</span></span>}
                        {l.pickup_location && l.dropoff_location && " · "}
                        {l.dropoff_location && <span>Kembali: <span className="text-stone-300">{l.dropoff_location}</span></span>}
                      </p>
                    )}
                    {summary.is_late && !["completed", "cancelled"].includes(l.booking_status) && (
                      <p className="text-xs font-semibold text-red-300">
                        Terlambat {summary.late_days} hari (estimasi denda {formatRupiah(summary.estimated_late_fee)})
                      </p>
                    )}
                    {(l.return_condition || l.return_note || l.booking_status === "return_requested" || l.booking_status === "completed") && (
                      <div className="mt-2 rounded-xl border border-stone-700 bg-stone-900/70 p-3 text-xs text-stone-300 space-y-1">
                        {l.return_condition && (
                          <p><span className="text-stone-500">Kondisi Kembali:</span> {getReturnConditionLabel(l.return_condition)}</p>
                        )}
                        {l.return_note && (
                          <p><span className="text-stone-500">Catatan:</span> {l.return_note}</p>
                        )}
                        <p><span className="text-stone-500">Update:</span> {formatDateTime(l.returned_at || l.return_requested_at || l.updated_at)}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {l.payment_status === "pending" && l.booking_status === "booked" && (
                      <>
                        <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => markPaid(l.id)} className="px-4 py-2 bg-emerald-600/20 text-emerald-400 border border-emerald-500/50 rounded-lg hover:bg-emerald-600 hover:text-white transition font-medium text-sm disabled:opacity-50">{verifying === l.id ? "Memverifikasi..." : "Tandai Lunas"}</button>
                        <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => handleCancelOrder(l.id)} className="px-4 py-2 bg-red-500/15 text-red-300 border border-red-500/40 rounded-lg hover:bg-red-600 hover:text-white transition font-medium text-sm disabled:opacity-50">Batalkan</button>
                      </>
                    )}
                    {l.payment_status === "paid" && l.booking_status === "booked" && (
                      <>
                        <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => handleStartRental(l.id)} className="px-4 py-2 bg-sky-500/20 text-sky-300 border border-sky-500/40 rounded-lg hover:bg-sky-600 hover:text-white transition font-medium text-sm disabled:opacity-50">Mulai Sewa</button>
                        <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => openInspectModal(l)} className="px-4 py-2 bg-amber-500 text-stone-950 rounded-lg hover:bg-amber-400 transition font-bold text-sm disabled:opacity-50">Konfirmasi Selesai</button>
                      </>
                    )}
                    {l.payment_status === "paid" && l.booking_status === "active" && (
                      <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => openInspectModal(l)} className="px-4 py-2 bg-amber-500 text-stone-950 rounded-lg hover:bg-amber-400 transition font-bold text-sm disabled:opacity-50">Konfirmasi Pengembalian</button>
                    )}
                    {l.booking_status === "return_requested" && (
                      <>
                        <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => openInspectModal(l)} className="px-4 py-2 bg-emerald-500 text-stone-950 rounded-lg hover:bg-emerald-400 transition font-bold text-sm disabled:opacity-50">Verifikasi & Selesaikan</button>
                        <button type="button" disabled={verifying !== null || loadingLogs || Boolean(logsError)} onClick={() => handleRejectReturn(l.id)} className="px-4 py-2 bg-red-500/15 text-red-300 border border-red-500/40 rounded-lg hover:bg-red-600 hover:text-white transition font-medium text-sm disabled:opacity-50">Belum Diterima</button>
                      </>
                    )}
                    {l.booking_status === "completed" && (
                      <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">✓ Pengembalian Selesai</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ===== MODAL VERIFIKASI PENGEMBALIAN ADMIN ===== */}
      {inspectTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Verifikasi Pengembalian</h3>
            <p className="mt-1 text-sm text-stone-400">
              {inspectTarget.vehicles?.name || inspectTarget.game_accounts?.name} ({inspectTarget.booking_code})
            </p>
            {inspectTarget.return_summary?.is_late && (
              <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-200">
                Terlambat {inspectTarget.return_summary.late_days} hari · Estimasi denda:{" "}
                <strong>{formatRupiah(inspectTarget.return_summary.estimated_late_fee)}</strong>
              </p>
            )}

            <form onSubmit={handleConfirmReturn} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Hasil Pemeriksaan Kondisi
                </label>
                <select
                  value={inspectCondition}
                  onChange={(e) => setInspectCondition(e.target.value)}
                  className="w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2.5 text-sm text-stone-100 outline-none focus:border-amber-500"
                >
                  {RETURN_CONDITION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Biaya Kerusakan / Tambahan (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  value={inspectDamageFee}
                  onChange={(e) => setInspectDamageFee(e.target.value)}
                  className="w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2.5 text-sm text-stone-100 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Catatan Admin
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={inspectNote}
                  onChange={(e) => setInspectNote(e.target.value)}
                  placeholder="Catatan kondisi barang/akun saat diterima kembali"
                  className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 text-sm text-stone-100 outline-none focus:border-amber-500"
                />
              </div>

              {inspectError && <p role="alert" className="text-xs text-red-300">{inspectError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={inspectSubmitting}
                  onClick={() => setInspectTarget(null)}
                  className="rounded-xl border border-stone-700 px-4 py-2 text-sm text-stone-300 hover:border-stone-500"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={inspectSubmitting}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {inspectSubmitting ? "Menyimpan..." : "Konfirmasi Selesai"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
