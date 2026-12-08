import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { API_BASE_URL } from "../api";

/**
 * Home.jsx - final
 * Menampilkan: Hero slider -> WHY US -> Active Orders (publik) -> Reviews -> Footer
 */

export default function Home() {
  const [index, setIndex] = useState(0);
  const total = 3;

  const progressRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    let width = 0;
    if (progressRef.current) progressRef.current.style.width = "0%";

    intervalRef.current = setInterval(() => {
      width += 1;
      if (progressRef.current) progressRef.current.style.width = `${width}%`;
      if (width >= 100) {
        setIndex((prev) => (prev + 1) % total);
      }
    }, 50);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [index, total]);

  const nextSlide = () => setIndex((prev) => (prev + 1) % total);
  const prevSlide = () => setIndex((prev) => (prev - 1 + total) % total);

  return (
    <div className="w-full">
      {/* ===== HERO SLIDER ===== */}
      <section className="relative overflow-hidden w-full">
        <div
          className="flex transition-transform duration-700"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          <Slide
            bg="from-stone-800 to-stone-900 border-b border-amber-900/30"
            image="/banners/banner1.png"
            title="Sewa Barang & Akun dengan Mudah"
            desc="Temukan barang terbaik untuk perjalananmu di mana saja, kapan saja."
            link="/vehicles"
            btn="Lihat Barang"
          />

          <Slide
            bg="from-amber-950 to-stone-900 border-b border-amber-900/30"
            image="/banners/banner2.png"
            title="Promo Akhir Tahun"
            desc="Diskon hingga 30% untuk semua barang!"
            link=""
            btn=""
          />

          <Slide
            bg="from-stone-900 to-orange-950 border-b border-amber-900/30"
            image="/banners/banner3.png"
            title="Layanan 24 Jam"
            desc="Kami siap membantu kapan saja untuk kebutuhan mendadak kamu."
            link="https://wa.me/6282166919100"
            btn="Pelajari Lebih"
            external
          />
        </div>

        <div className="absolute bottom-0 left-0 w-full h-1 bg-white/30">
          <div ref={progressRef} className="h-1 bg-white w-0" />
        </div>

        <button
          onClick={prevSlide}
          aria-label="Previous slide"
          className="absolute left-5 top-1/2 -translate-y-1/2 bg-white/20 backdrop-blur-md text-white border border-white/30 w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/40 transition"
        >
          <svg
            className="w-5 h-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
          </svg>
        </button>

        <button
          onClick={nextSlide}
          aria-label="Next slide"
          className="absolute right-5 top-1/2 -translate-y-1/2 bg-white/20 backdrop-blur-md text-white border border-white/30 w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/40 transition"
        >
          <svg
            className="w-5 h-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </section>

      {/* ===== WHY US ===== */}
      <section className="my-16 text-center">
        {/* FLOATING WHATSAPP BUTTON */}
        <a
          href="https://wa.me/6282166919100"
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-6 right-6 bg-green-500 p-4 rounded-full shadow-xl hover:bg-green-600 transition transform hover:scale-110"
        >
          <img
            src="https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg"
            alt="WhatsApp"
            className="w-10 h-10"
          />
        </a>

        <h2 className="text-3xl font-bold mb-12 text-amber-500">Kenapa Memilih Kami?</h2>

        <div className="flex justify-center flex-wrap gap-8">
          <WhyUsCard icon="🛡️" title="Asuransi Komprehensif" desc="Barang aman dengan perlindungan penuh." />
          <WhyUsCard icon="💸" title="Harga Terbaik" desc="Tanpa biaya tersembunyi." />
          <WhyUsCard icon="⏱️" title="Proses Cepat" desc="Mudah & efisien." />
          <WhyUsCard icon="🛠️" title="Barang Terawat" desc="Armada siap jalan selalu." />
        </div>
      </section>

      {/* ===== SEWA AKUN GAME SECTION ===== */}
      <section className="py-16 bg-gradient-to-r from-stone-800 to-stone-900 border-y border-stone-700 text-stone-200 text-center">
        <h2 className="text-3xl font-bold mb-4 text-amber-500">Sewa Akun Game Premium</h2>
        <p className="text-lg mb-8 max-w-2xl mx-auto text-stone-400">
          Main game favorit kamu dengan akun premium! Tersedia akun Mobile Legends, Genshin Impact, Free Fire, dan lainnya.
        </p>
        <Link
          to="/game-accounts"
          className="bg-amber-600 text-stone-900 px-8 py-3 rounded-lg font-bold text-lg hover:bg-amber-500 transition shadow-[0_0_20px_rgba(217,119,6,0.3)]"
        >
          Lihat Akun Game →
        </Link>
      </section>

      {/* ===== ACTIVE ORDERLOG (PUBLIK) - tampil sebelum review ===== */}
      <section className="max-w-6xl mx-auto px-6 mb-12">
        <h2 className="text-2xl font-bold mb-4 text-center text-amber-500">Order Log — Sedang Berlangsung</h2>
        <ActiveOrdersBar />
      </section>

      {/* ===== CUSTOMER REVIEWS ===== */}
      <section className="py-20 bg-stone-900/50">
        <h2 className="text-3xl font-bold text-center mb-12 text-amber-500">Review Pelanggan</h2>

        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10 px-6">
          <ReviewCard img="https://i.pravatar.cc/150?img=32" name="Rizka" review="Pelayanan sangat ramah, barang dalam kondisi bersih dan terawat. Harga juga terjangkau. Recommended banget!" rating={5} />
          <ReviewCard img="https://i.pravatar.cc/150?img=12" name="Rizky Andriansyah" review="Driver datang tepat waktu, proses peminjaman cepat dan tidak ribet. Pasti sewa di sini lagi!" rating={5} />
          <ReviewCard img="https://i.pravatar.cc/150?img=45" name="Siti Aisyah" review="Barang yang saya sewa sangat bagus dan performanya mantap. Pokoknya puas sekali!" rating={4} />
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      <footer className="bg-black/40 border-t border-stone-800 text-stone-400 py-10 mt-20">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-10 text-center md:text-left">
          <div>
            <h3 className="text-2xl font-bold mb-3">Satwa Rental</h3>
            <p className="text-gray-300">Sewa barang & akun terpercaya dengan harga terbaik dan layanan 24 jam.</p>
          </div>

          <div>
            <h4 className="text-xl font-semibold mb-3">Menu</h4>
            <ul className="space-y-2 text-gray-300">
              <li><Link to="/" className="hover:text-white">Home</Link></li>
              <li><Link to="/vehicles" className="hover:text-white">Barang</Link></li>
              <li><Link to="/about" className="hover:text-white">Tentang Kami</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xl font-semibold mb-3">Kontak</h4>
            <p className="text-gray-300">📍 Medan, Sumatera Utara</p>
            <p className="text-gray-300">☎ 0821-6691-9100</p>
            <p className="text-gray-300">✉ satwarental@gmail.com</p>
          </div>
        </div>

        <p className="text-center text-gray-400 mt-8">© {new Date().getFullYear()} Satwa Rental — All Rights Reserved</p>
      </footer>
    </div>
  );
}

/* ===== ActiveOrdersBar Component (public orderlog) ===== */
function ActiveOrdersBar() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/bookings/active`);
        if (!res.ok) {
          setOrders([]);
          setLoading(false);
          return;
        }
        const data = await res.json();
        if (mounted) setOrders(data || []);
      } catch (err) {
        console.error("fetch active orders:", err);
        if (mounted) setOrders([]);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return <div className="bg-stone-800 p-4 rounded-xl shadow-lg border border-stone-700 text-center text-stone-400">Memuat order log...</div>;
  }

  if (!Array.isArray(orders) || orders.length === 0) {
    return <div className="bg-stone-800 p-4 rounded-xl shadow-lg border border-stone-700 text-center text-stone-400">Saat ini tidak ada pemesanan yang sedang berlangsung.</div>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {orders.filter(Boolean).slice(0, 6).map((o) => (
        <div key={o.id} className="bg-stone-800 p-4 rounded-xl shadow-lg border border-stone-700 flex gap-4 items-center hover:bg-stone-700/80 transition">
          <img
            src={
              o.vehicle?.image_url ||
              o.game_account?.image_url ||
              "https://placehold.co/120x80/292524/a8a29e?text=No+Image"
            }
            alt={o.vehicle?.name || o.game_account?.name || "Item"}
            className="w-28 h-20 object-cover rounded-lg"
          />
          <div className="flex-1">
            <div className="flex justify-between items-start">
              <h4 className="font-semibold text-stone-200">
                {o.vehicle?.name || o.game_account?.name || "—"}
              </h4>
              <span className="text-xs text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">{o.booking_status}</span>
            </div>
            <p className="text-sm text-stone-400">{o.start_date} → {o.end_date}</p>
            <p className="text-xs text-stone-500">Kode: {o.booking_code}</p>
            <p className="text-xs text-stone-500 mt-1">Oleh: <span className="text-stone-300">{o.renter?.username || "Anon"}</span></p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ===== SLIDE / CARD / REVIEW COMPONENTS ===== */
function Slide({ bg, image, title, desc, link = "", btn = "", external = false }) {
  const hasBtn = Boolean(btn && String(btn).trim() !== "");
  return (
    <div className={`min-w-full min-h-[400px] md:min-h-[500px] relative flex flex-col justify-center items-center text-white`}>
      {/* Background image */}
      {image && (
        <img
          src={image}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          loading="eager"
        />
      )}
      {/* Gradient overlay */}
      <div className={`absolute inset-0 bg-gradient-to-r ${bg} opacity-70`} />
      {/* Vignette overlay for depth */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />

      {/* Content */}
      <div className="relative z-10 text-center px-6">
        <h1 className="text-4xl md:text-5xl font-bold mb-3 drop-shadow-lg">{title}</h1>
        <p className="text-lg md:text-xl mb-6 drop-shadow-md text-stone-200">{desc}</p>

        {hasBtn && (
          external ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="bg-amber-600 text-stone-900 px-6 py-2 rounded-lg font-bold hover:bg-amber-500 transition shadow-[0_0_15px_rgba(217,119,6,0.5)]">{btn}</a>
          ) : (
            <Link to={link} className="bg-amber-600 text-stone-900 px-6 py-2 rounded-lg font-bold hover:bg-amber-500 transition shadow-[0_0_15px_rgba(217,119,6,0.5)]">{btn}</Link>
          )
        )}
      </div>
    </div>
  );
}

function WhyUsCard({ icon, title, desc }) {
  return (
    <div className="bg-stone-800 p-8 rounded-2xl shadow-xl border border-stone-700 w-72 hover:shadow-2xl hover:scale-105 transition text-center">
      <div className="text-5xl mb-4">{icon}</div>
      <h3 className="text-xl font-bold mb-2 text-stone-200">{title}</h3>
      <p className="text-stone-400">{desc}</p>
    </div>
  );
}

function ReviewCard({ img, name, review, rating }) {
  return (
    <div className="bg-stone-800 p-8 rounded-3xl shadow-xl border border-stone-700 hover:shadow-2xl hover:-translate-y-1 transition transform">
      <div className="flex items-center gap-4 mb-4">
        <img src={img} alt={name} className="w-16 h-16 rounded-full object-cover shadow border-2 border-stone-600" />
        <div>
          <h3 className="text-xl font-semibold text-stone-200">{name}</h3>
          <div className="text-amber-500 text-lg">{"⭐".repeat(Math.max(0, Math.min(5, rating || 0)))}</div>
        </div>
      </div>

      <p className="text-stone-400 leading-relaxed italic">“{review}”</p>
    </div>
  );
}
