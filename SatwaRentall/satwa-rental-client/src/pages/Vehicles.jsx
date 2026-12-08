import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import VehicleCard from "../components/VehicleCard";
import { fetchActiveBookings, findActiveBookingForItem } from "../utils/activeBookings";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

function CatalogMessage({ children, action }) {
  return (
    <div className="col-span-full rounded-2xl border border-stone-700 bg-stone-800/70 px-6 py-10 text-center">
      <p className="text-stone-200 font-semibold">{children}</p>
      {action}
    </div>
  );
}

export default function Vehicles() {
  const [vehicles, setVehicles] = useState([]);
  const [activeBookings, setActiveBookings] = useState([]);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadVehicles() {
      setLoading(true);
      setError("");
      try {
        const [response, bookingsData] = await Promise.all([
          fetch(`${API}/api/vehicles`, { signal: controller.signal }),
          fetchActiveBookings(API, controller.signal),
        ]);
        if (!response.ok) throw new Error(`Server merespons dengan status ${response.status}`);

        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Format data katalog kendaraan tidak sesuai.");
        setVehicles(data.filter(Boolean));
        setActiveBookings(bookingsData);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Fetch vehicle error:", err);
          setError("Katalog kendaraan gagal dimuat. Periksa koneksi backend dan konfigurasi Supabase.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadVehicles();
    return () => controller.abort();
  }, []);

  const vehicleTypes = useMemo(() => {
    const types = vehicles
      .map((vehicle) => vehicle.type ?? vehicle.jenis)
      .filter((type) => typeof type === "string" && type.trim());
    return [...new Set(types)].sort((a, b) => a.localeCompare(b, "id", { sensitivity: "base" }));
  }, [vehicles]);

  const filteredVehicles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return vehicles.filter((vehicle) => {
      const name = String(vehicle.name ?? vehicle.nama ?? "");
      const type = String(vehicle.type ?? vehicle.jenis ?? "");
      const description = String(vehicle.description ?? vehicle.deskripsi ?? "");
      const matchesSearch = !query || [name, type, description].some((value) => value.toLocaleLowerCase("id").includes(query));
      const matchesType = filterType === "all" || type.toLocaleLowerCase("id") === filterType.toLocaleLowerCase("id");
      return matchesSearch && matchesType;
    });
  }, [vehicles, search, filterType]);

  const resetFilters = () => {
    setSearch("");
    setFilterType("all");
  };

  return (
    <>
      <main className="min-h-screen pt-28 pb-20">
        <header className="mx-auto max-w-6xl px-6 text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-amber-500">SatwaRentall Catalog</p>
          <h1 className="text-3xl font-bold text-amber-500 sm:text-4xl">Katalog Kendaraan</h1>
          <p className="mx-auto mt-3 max-w-2xl text-stone-400">Temukan kendaraan yang sesuai dengan kebutuhan dan rencana perjalananmu.</p>
        </header>

        <section className="mx-auto mt-9 max-w-6xl px-6" aria-label="Pencarian kendaraan">
          <div className="grid gap-3 rounded-2xl border border-stone-700 bg-stone-800/70 p-4 shadow-lg md:grid-cols-[1fr_240px_auto]">
            <label className="block">
              <span className="sr-only">Cari kendaraan</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, jenis, atau deskripsi kendaraan..."
                className="w-full rounded-xl border border-stone-600 bg-stone-900 px-4 py-3 text-stone-100 outline-none transition placeholder:text-stone-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter jenis kendaraan</span>
              <select
                value={filterType}
                onChange={(event) => setFilterType(event.target.value)}
                className="w-full rounded-xl border border-stone-600 bg-stone-900 px-4 py-3 text-stone-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="all">Semua jenis</option>
                {vehicleTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <button type="button" onClick={resetFilters} className="rounded-xl border border-stone-600 px-5 py-3 font-semibold text-stone-300 transition hover:border-amber-500 hover:text-amber-400">
              Reset
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-stone-400">
            <span>{loading ? "Memuat katalog..." : `Menampilkan ${filteredVehicles.length} dari ${vehicles.length} kendaraan`}</span>
            {(search || filterType !== "all") && <span>Filter aktif</span>}
          </div>
        </section>

        <section className="mx-auto mt-6 grid max-w-6xl grid-cols-1 gap-6 px-6 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
          {loading && <CatalogMessage>Memuat data kendaraan dari server...</CatalogMessage>}
          {!loading && error && <CatalogMessage>{error}<button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-amber-600 px-5 py-2 font-semibold text-stone-950 hover:bg-amber-500">Coba lagi</button></CatalogMessage>}
          {!loading && !error && vehicles.length === 0 && <CatalogMessage>Belum ada kendaraan yang tersedia.</CatalogMessage>}
          {!loading && !error && vehicles.length > 0 && filteredVehicles.length === 0 && <CatalogMessage>Data kendaraan tidak ditemukan. Coba kata kunci atau filter lain.<button onClick={resetFilters} className="mt-4 rounded-lg bg-amber-600 px-5 py-2 font-semibold text-stone-950 hover:bg-amber-500">Hapus filter</button></CatalogMessage>}
          {!loading && !error && filteredVehicles.map((vehicle) => (
            <VehicleCard
              key={vehicle.id}
              v={vehicle}
              activeBooking={findActiveBookingForItem(activeBookings, "vehicle", vehicle.id)}
            />
          ))}
        </section>
      </main>

      <CatalogFooter />
    </>
  );
}

function CatalogFooter() {
  return (
    <footer className="mt-16 border-t border-stone-800 bg-black/40 py-10 text-stone-400">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-6 text-center md:grid-cols-3 md:text-left">
        <div><h2 className="mb-3 text-2xl font-bold text-stone-200">SatwaRentall</h2><p>Platform rental barang dan akun game terpercaya.</p></div>
        <div><h3 className="mb-3 text-xl font-semibold text-stone-200">Menu</h3><ul className="space-y-2"><li><Link to="/" className="hover:text-amber-500">Home</Link></li><li><Link to="/game-accounts" className="hover:text-amber-500">Akun Game</Link></li><li><Link to="/about" className="hover:text-amber-500">Tentang Kami</Link></li></ul></div>
        <div><h3 className="mb-3 text-xl font-semibold text-stone-200">Kontak</h3><p>Medan, Sumatera Utara</p><p>0821-6691-9100</p><p>satwarental@gmail.com</p></div>
      </div>
      <p className="mt-8 text-center text-sm text-stone-500">© {new Date().getFullYear()} SatwaRentall — All Rights Reserved</p>
    </footer>
  );
}
