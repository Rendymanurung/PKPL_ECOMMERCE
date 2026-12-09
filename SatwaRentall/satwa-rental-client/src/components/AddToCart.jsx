import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { addItemToCart } from "../utils/cartStorage";

export default function AddToCart({ type, item, disabled = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  if (!user) return null;

  function add() {
    if (disabled) return;
    try {
      addItemToCart({
        item_type: type === "game" ? "game_account" : "vehicle",
        item_id: item.id,
        name: item.name ?? item.nama,
        price_per_day: item.price_per_day ?? item.harga,
      }, user.id);
      navigate("/keranjang");
    } catch {
      setError("Keranjang gagal disimpan. Periksa penyimpanan browser.");
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={add}
        className={
          disabled
            ? "mt-2 w-full cursor-not-allowed rounded-xl border border-stone-700 bg-stone-800/70 px-4 py-3 font-semibold text-stone-500"
            : "mt-2 w-full rounded-xl border border-stone-600 px-4 py-3 font-semibold text-stone-200 hover:border-amber-500"
        }
      >
        {disabled ? "Tidak Tersedia" : "Tambah ke keranjang"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
    </>
  );
}
