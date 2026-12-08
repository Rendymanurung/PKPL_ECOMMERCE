import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { cartKey, readCart } from "../utils/cartStorage";

export default function Nav() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [cartCount, setCartCount] = useState(0);
  const isAdminPage = location.pathname.startsWith("/admin");
  const isAdminUser = user?.role === "admin";

  useEffect(() => {
    if (!user?.id || isAdminUser) {
      setCartCount(0);
      return undefined;
    }

    const updateCount = (event) => {
      if (
        !event ||
        event.type === "initial" ||
        event.type === "satwarentall-cart-updated" ||
        event.key === null ||
        event.key === cartKey(user.id)
      ) {
        const cart = readCart(user.id);
        setCartCount(cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0));
      }
    };

    updateCount({ type: "initial" });
    window.addEventListener("storage", updateCount);
    window.addEventListener("satwarentall-cart-updated", updateCount);

    return () => {
      window.removeEventListener("storage", updateCount);
      window.removeEventListener("satwarentall-cart-updated", updateCount);
    };
  }, [user?.id, isAdminUser]);

  if (isAdminPage) {
    return null;
  }

  if (isAdminUser) {
    return (
      <header className="sticky top-0 z-50 border-b border-stone-800 bg-stone-900/95 shadow-lg backdrop-blur-md">
        <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <h1 className="text-2xl font-bold tracking-wide text-amber-500">
            <Link to="/admin">SatwaRental Admin</Link>
          </h1>

          <ul className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium text-stone-300">
            <li>
              <Link to="/admin" className="transition hover:text-amber-500">
                Dashboard Admin
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg bg-stone-800 px-4 py-1.5 text-sm text-stone-300 transition hover:bg-stone-700 hover:text-white"
              >
                Logout
              </button>
            </li>
          </ul>
        </nav>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-stone-800 bg-stone-900/95 shadow-lg backdrop-blur-md">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <h1 className="text-2xl font-bold tracking-wide text-amber-500">
          <Link to="/">SatwaRental</Link>
        </h1>

        <ul className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium text-stone-300">
          <li><Link to="/" className="transition hover:text-amber-500">Beranda</Link></li>
          <li><Link to="/vehicles" className="transition hover:text-amber-500">Barang</Link></li>
          <li><Link to="/game-accounts" className="transition hover:text-amber-500">Akun Game</Link></li>
          <li><Link to="/about" className="transition hover:text-amber-500">Tentang</Link></li>
          <li><Link to="/terms" className="transition hover:text-amber-500">Syarat & Ketentuan</Link></li>

          {user ? (
            <>
              <li>
                <Link to="/keranjang" className="inline-flex items-center gap-2 transition hover:text-amber-500">
                  Keranjang
                  <span className="min-w-6 rounded-full bg-amber-500 px-2 py-0.5 text-center text-xs font-bold text-stone-950">
                    {cartCount}
                  </span>
                </Link>
              </li>
              <li><Link to="/orders" className="transition hover:text-amber-500">Pesanan Saya</Link></li>
              {user.role === "admin" && (
                <li><Link to="/admin" className="transition hover:text-amber-500">Admin</Link></li>
              )}
              <li>
                <Link to="/profile" className="flex items-center gap-2 transition hover:text-amber-500">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-600/30 bg-gradient-to-br from-amber-500 to-orange-600 text-xs font-bold text-white shadow-md">
                    {user.username?.charAt(0)?.toUpperCase() || "U"}
                  </span>
                  <span>{user.username}</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-lg bg-stone-800 px-4 py-1.5 text-sm text-stone-300 transition hover:bg-stone-700 hover:text-white"
                >
                  Logout
                </button>
              </li>
            </>
          ) : (
            <li>
              <Link to="/login" className="rounded-lg bg-amber-500 px-5 py-2 font-bold text-stone-900 shadow-[0_0_15px_rgba(245,158,11,0.25)] transition hover:bg-amber-400">
                Login
              </Link>
            </li>
          )}
        </ul>
      </nav>
    </header>
  );
}
