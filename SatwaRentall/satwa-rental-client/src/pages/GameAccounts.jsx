import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import GameAccountCard from "../components/GameAccountCard";
import { fetchActiveBookings, findActiveBookingForItem } from "../utils/activeBookings";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

function CatalogMessage({ children, action }) {
  return (
    <div className="col-span-full rounded-2xl border border-stone-700 bg-stone-800/70 px-6 py-10 text-center">
      <p className="font-semibold text-stone-200">{children}</p>
      {action}
    </div>
  );
}

export default function GameAccounts() {
  const [accounts, setAccounts] = useState([]);
  const [activeBookings, setActiveBookings] = useState([]);
  const [search, setSearch] = useState("");
  const [filterGame, setFilterGame] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadAccounts() {
      setLoading(true);
      setError("");
      try {
        const [response, bookingsData] = await Promise.all([
          fetch(`${API}/api/game-accounts`, { signal: controller.signal }),
          fetchActiveBookings(API, controller.signal),
        ]);
        if (!response.ok) throw new Error(`Server merespons dengan status ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Format data akun game tidak sesuai.");
        setAccounts(data.filter(Boolean));
        setActiveBookings(bookingsData);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Fetch game accounts error:", err);
          setError("Katalog akun game gagal dimuat. Periksa koneksi backend dan konfigurasi Supabase.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadAccounts();
    return () => controller.abort();
  }, []);

  const gameNames = useMemo(() => {
    const games = accounts.map((account) => account.game).filter((game) => typeof game === "string" && game.trim());
    return [...new Set(games)].sort((a, b) => a.localeCompare(b, "id", { sensitivity: "base" }));
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return accounts.filter((account) => {
      const searchableFields = [account.name, account.nama, account.game, account.description, account.deskripsi]
        .filter(Boolean)
        .map((value) => String(value).toLocaleLowerCase("id"));
      const matchesSearch = !query || searchableFields.some((value) => value.includes(query));
      const matchesGame = filterGame === "all" || String(account.game ?? "").toLocaleLowerCase("id") === filterGame.toLocaleLowerCase("id");
      return matchesSearch && matchesGame;
    });
  }, [accounts, search, filterGame]);

  const resetFilters = () => {
    setSearch("");
    setFilterGame("all");
  };

  return (
    <>
      <main className="min-h-screen pt-28 pb-20">
        <header className="mx-auto max-w-6xl px-6 text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-amber-500">SatwaRentall Catalog</p>
          <h1 className="text-3xl font-bold text-amber-500 sm:text-4xl">Katalog Akun Game</h1>
          <p className="mx-auto mt-3 max-w-2xl text-stone-400">Pilih akun game yang tersedia dan sesuaikan dengan game favoritmu.</p>
        </header>

        <section className="mx-auto mt-9 max-w-6xl px-6" aria-label="Pencarian akun game">
          <div className="grid gap-3 rounded-2xl border border-stone-700 bg-stone-800/70 p-4 shadow-lg md:grid-cols-[1fr_240px_auto]">
            <label className="block">
              <span className="sr-only">Cari akun game</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama akun, game, atau deskripsi..."
                className="w-full rounded-xl border border-stone-600 bg-stone-900 px-4 py-3 text-stone-100 outline-none transition placeholder:text-stone-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter game</span>
              <select
                value={filterGame}
                onChange={(event) => setFilterGame(event.target.value)}
                className="w-full rounded-xl border border-stone-600 bg-stone-900 px-4 py-3 text-stone-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="all">Semua game</option>
                {gameNames.map((game) => <option key={game} value={game}>{game}</option>)}
              </select>
            </label>
            <button type="button" onClick={resetFilters} className="rounded-xl border border-stone-600 px-5 py-3 font-semibold text-stone-300 transition hover:border-amber-500 hover:text-amber-400">Reset</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-stone-400">
            <span>{loading ? "Memuat katalog..." : `Menampilkan ${filteredAccounts.length} dari ${accounts.length} akun game`}</span>
            {(search || filterGame !== "all") && <span>Filter aktif</span>}
          </div>
        </section>

        <section className="mx-auto mt-6 grid max-w-6xl grid-cols-1 gap-6 px-6 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
          {loading && <CatalogMessage>Memuat data akun game dari server...</CatalogMessage>}
          {!loading && error && <CatalogMessage>{error}<button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-amber-600 px-5 py-2 font-semibold text-stone-950 hover:bg-amber-500">Coba lagi</button></CatalogMessage>}
          {!loading && !error && accounts.length === 0 && <CatalogMessage>Belum ada akun game yang tersedia.</CatalogMessage>}
          {!loading && !error && accounts.length > 0 && filteredAccounts.length === 0 && <CatalogMessage>Akun game tidak ditemukan. Coba kata kunci atau filter lain.<button onClick={resetFilters} className="mt-4 rounded-lg bg-amber-600 px-5 py-2 font-semibold text-stone-950 hover:bg-amber-500">Hapus filter</button></CatalogMessage>}
          {!loading && !error && filteredAccounts.map((account) => (
            <GameAccountCard
              key={account.id}
              account={account}
              activeBooking={findActiveBookingForItem(activeBookings, "game_account", account.id)}
            />
          ))}
        </section>
      </main>

      <footer className="mt-16 border-t border-stone-800 bg-black/40 py-10 text-stone-400">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-6 text-center md:grid-cols-3 md:text-left">
          <div><h2 className="mb-3 text-2xl font-bold text-stone-200">SatwaRentall</h2><p>Platform rental barang dan akun game terpercaya.</p></div>
          <div><h3 className="mb-3 text-xl font-semibold text-stone-200">Menu</h3><ul className="space-y-2"><li><Link to="/" className="hover:text-amber-500">Home</Link></li><li><Link to="/vehicles" className="hover:text-amber-500">Kendaraan</Link></li><li><Link to="/about" className="hover:text-amber-500">Tentang Kami</Link></li></ul></div>
          <div><h3 className="mb-3 text-xl font-semibold text-stone-200">Kontak</h3><p>Medan, Sumatera Utara</p><p>0821-6691-9100</p><p>satwarental@gmail.com</p></div>
        </div>
        <p className="mt-8 text-center text-sm text-stone-500">© {new Date().getFullYear()} SatwaRentall — All Rights Reserved</p>
      </footer>
    </>
  );
}
