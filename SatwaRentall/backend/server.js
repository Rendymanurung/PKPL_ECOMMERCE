import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/authRoutes.js";
import vehicleRoutes from "./routes/vehicleRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import gameAccountRoutes from "./routes/gameAccountRoutes.js";

const app = express();

const DEFAULT_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://satwa-rental.vercel.app",
  "https://satwarental.vercel.app",
];

function getAllowedOrigins() {
  const extraOrigins = [process.env.FRONTEND_URL, process.env.CORS_ORIGINS]
    .filter(Boolean)
    .join(",")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return new Set([...DEFAULT_ORIGINS, ...extraOrigins]);
}

const allowedOrigins = getAllowedOrigins();

const corsOptions = {
  origin: (origin, callback) => {
    // Izinkan request tanpa origin (healthcheck Railway/akses langsung/Postman) atau yang terdaftar
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, "");
    const allowPreview =
      process.env.ALLOW_VERCEL_PREVIEWS === "true" &&
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized);

    if (allowedOrigins.has(normalized) || allowPreview) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-Requested-With"],
  credentials: true,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions)); // aman untuk Express 4 maupun Express 5

app.use(express.json());

// ROUTES
app.get("/", (req, res) => {
  res.send("SatwaRental API is running...");
});
app.get("/health", (req, res) => {
  res.status(200).json({ ok: true });
});
app.use("/api/auth", authRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/users", userRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/game-accounts", gameAccountRoutes);

// Jalankan server HTTP saat dieksekusi langsung (lokal maupun Railway),
// tetapi jangan saat di-import oleh test runner atau serverless Vercel.
const currentFilePath = fileURLToPath(import.meta.url);
const entryFilePath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isEntryPoint = (() => {
  if (!entryFilePath) return false;
  try {
    return fs.realpathSync(entryFilePath) === fs.realpathSync(currentFilePath);
  } catch {
    return entryFilePath === currentFilePath;
  }
})();

if (!process.env.VERCEL && isEntryPoint) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`API running on port ${PORT}`);
  });
}

export default app;
