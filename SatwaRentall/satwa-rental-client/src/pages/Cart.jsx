import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { cartKey, readCart, removeCartItem } from "../utils/cartStorage";

function bookingPath(item) {
  const route = item.item_type === "game_account" ? "booking-game" : "booking";
  const basePath = `/${route}/${item.item_id}`;
  if (item.item_type === "game_account" && Number(item.duration_days) > 0) {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const duration = Number(item.duration_days);
    const params = new URLSearchParams({
      days: String(duration * qty),
      duration: String(duration),
      qty: String(qty),
    });
    return `${basePath}?${params.toString()}`;
  }
  return basePath;
}

export default function Cart() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState(() => readCart(user?.id));
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = (event) => {
      // Event custom dipakai saat keranjang berubah di tab yang sama.
      // Event storage dipakai saat perubahan berasal dari tab lain.
      if (
        event.type === "satwarentall-cart-updated" ||
        event.key === null ||
        event.key === cartKey(user.id)
      ) {
        setItems(readCart(user.id));
      }
    };

    window.addEventListener("storage", refresh);
    window.addEventListener("satwarentall-cart-updated", refresh);
    setItems(readCart(user.id));

    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("satwarentall-cart-updated", refresh);
    };
  }, [user.id]);

  function handleRemove(item) {
    try {
      setItems(removeCartItem(user.id, item.item_type, item.item_id));
      setError("");
    } catch (err) {
      console.error("Gagal menghapus item keranjang:", err);
      setError("Item gagal dihapus. Periksa penyimpanan browser.");
    }
  }

  function handleCheckout(item = items[0]) {
    if (!items.length || !item) {
      setError("Keranjang masih kosong. Tambahkan barang atau akun game sebelum checkout.");
      return;
    }

    setError("");
    navigate(bookingPath(item));
  }

  const totalItems = items.reduce(
    (total, item) => total + (Number(item.quantity) || 1),
    0
  );

  return (
    <main className="min-h-screen bg-stone-950 px-6 pb-16 pt-28 text-stone-100">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-amber-500">
              SatwaRentall
            </p>
            <h1 className="text-3xl font-bold sm:text-4xl">Keranjang Sewa</h1>
            <p className="mt-2 text-stone-400">
              Periksa pilihanmu sebelum melanjutkan ke form sewa.
            </p>
          </div>
          <span className="rounded-full border border-stone-700 bg-stone-900 px-4 py-2 text-sm text-stone-300">
            {totalItems} item
          </span>
        </div>

        {items.length === 0 ? (
          <section className="rounded-2xl border border-stone-800 bg-stone-900/70 px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-stone-800 text-3xl">
              🛒
            </div>
            <h2 className="text-xl font-semibold">Keranjang masih kosong</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-stone-400">
              Tambahkan barang atau akun game dari katalog terlebih dahulu.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/vehicles"
                className="rounded-xl bg-amber-500 px-5 py-3 font-bold text-stone-950 transition hover:bg-amber-400"
              >
                Lihat Barang
              </Link>
              <Link
                to="/game-accounts"
                className="rounded-xl border border-stone-600 px-5 py-3 font-semibold text-stone-200 transition hover:border-amber-500"
              >
                Lihat Akun Game
              </Link>
            </div>
          </section>
        ) : (
          <>
            <section className="overflow-hidden rounded-2xl border border-stone-800 bg-stone-900/70">
              <div className="border-b border-stone-800 px-5 py-4">
                <h2 className="font-semibold">Produk yang dipilih</h2>
              </div>
              <ul className="divide-y divide-stone-800">
                {items.map((item) => (
                  <li
                    key={`${item.item_type}-${item.item_id}`}
                    className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-amber-500">
                        {item.item_type === "game_account" ? "Akun Game" : "Barang"}
                      </p>
                      <h3 className="mt-1 break-words text-lg font-semibold">{item.name}</h3>
                      <p className="mt-1 text-sm text-stone-400">
                        Rp {Number(item.price_per_day || 0).toLocaleString("id-ID")} / hari
                      </p>
                      {Number(item.quantity) > 1 && (
                        <p className="mt-1 text-xs text-stone-500">
                          Jumlah: {item.quantity}. Form sewa diproses per item.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleRemove(item)}
                        className="rounded-lg border border-stone-700 px-4 py-2 text-sm text-stone-300 transition hover:border-red-500 hover:text-red-400"
                      >
                        Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCheckout(item)}
                        className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-stone-950 transition hover:bg-amber-400"
                      >
                        Lanjut ke Form Sewa
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
              <Link
                to="/vehicles"
                className="text-center text-sm font-semibold text-stone-300 underline underline-offset-4 hover:text-amber-400 sm:text-left"
              >
                + Tambah barang lain
              </Link>
              <button
                type="button"
                onClick={() => handleCheckout()}
                className="rounded-xl bg-amber-500 px-7 py-3 font-bold text-stone-950 transition hover:bg-amber-400"
              >
                Checkout
              </button>
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
