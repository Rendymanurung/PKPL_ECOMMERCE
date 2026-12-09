import { createContext, useContext, useState, useEffect, useCallback } from "react";

import { API_BASE_URL as API } from "../api";
import { claimGuestCart } from "../utils/cartStorage";

function isTokenExpired(token) {
  if (!token || typeof token !== "string") return true;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join("")
    );
    const payload = JSON.parse(jsonPayload);
    return typeof payload.exp === "number" && Date.now() >= payload.exp * 1000;
  } catch {
    return false;
  }
}

function restoreCart(userId) {
  try {
    claimGuestCart(userId);
  } catch (error) {
    console.warn("Keranjang tamu belum bisa dipindahkan.", error);
  }
}

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const savedToken = localStorage.getItem("token");
    const savedUser = localStorage.getItem("user");

    if (savedToken && savedUser) {
      try {
        if (isTokenExpired(savedToken)) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        } else {
          const restoredUser = JSON.parse(savedUser);
          restoreCart(restoredUser.id);
          setToken(savedToken);
          setUser(restoredUser);
        }
      } catch (error) {
        console.error("Failed to restore saved session:", error);
        localStorage.removeItem("token");
        localStorage.removeItem("user");
      }
    }

    setAuthLoading(false);
  }, []);

  async function login({ email, password }) {
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) return { ok: false, message: data.msg };

      // SIMPAN DI LOCALSTORAGE
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      // SET STATE
      setUser(data.user);
      restoreCart(data.user.id);
      setToken(data.token);

      // WAJIB: kembalikan user & token
      return { ok: true, user: data.user, token: data.token };

    } catch {
      return { ok: false, message: "Server error" };
    }
  }

  async function register({ username, email, password }) {
    try {
      const res = await fetch(`${API}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password }),
      });

      const data = await res.json();
      if (!res.ok) return { ok: false, message: data.msg };

      return { ok: true };
    } catch {
      return { ok: false, message: "Server error" };
    }
  }

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setToken(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, authLoading, login, logout, register }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
