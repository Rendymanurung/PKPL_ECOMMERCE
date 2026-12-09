import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useLocation, useNavigate, Link } from "react-router-dom";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const sessionExpired = Boolean(location.state?.sessionExpired);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(""); // isi pesan
  const [messageType, setMessageType] = useState("error"); // "error" atau "success"

  const onSubmit = async (e) => {
    e.preventDefault();
    setMessage(""); // reset message

    const res = await login({ email, password });

    if (!res.ok) {
      setMessageType("error");
      setMessage(res.message); // tampilkan pesan error
      return;
    }

    setMessageType("success");
    setMessage("Berhasil login!"); // sukses login

    setTimeout(() => {
      if (res.user.role === "admin") nav("/admin");
      else nav("/");
    }, 1000);
  };

  return (
    <div className="min-h-screen flex items-center justify-center pt-24 pb-12 p-6">
      <div className="bg-stone-800 border border-stone-700 shadow-2xl rounded-3xl w-full max-w-md p-10">
        <h2 className="text-3xl font-extrabold text-center text-amber-500 mb-8">
          Login Akun
        </h2>

        {sessionExpired && !message && (
          <p className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-center text-sm text-amber-300">
            Sesi login kamu sudah kedaluwarsa. Silakan login kembali untuk melanjutkan.
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-semibold text-stone-300 mb-2">
              Email
            </label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-stone-700 bg-stone-900 text-stone-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-amber-500 outline-none transition"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-stone-300 mb-2">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-stone-700 bg-stone-900 text-stone-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-amber-500 outline-none transition"
              required
            />
          </div>

          {/* Tampilan pesan */}
          {message && (
            <p
              className={`text-sm text-center font-medium ${
                messageType === "success" ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-amber-600 hover:bg-amber-500 text-stone-900 font-bold py-3 rounded-xl transition shadow-lg mt-4"
          >
            Masuk
          </button>
        </form>

        <p className="text-center text-sm text-stone-400 mt-6">
          Belum punya akun?{" "}
          <Link to="/register" className="text-amber-500 hover:text-amber-400 font-bold transition">
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
