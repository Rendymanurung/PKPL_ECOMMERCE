import express from "express";
import cors from "cors";

import authRoutes from "./routes/authRoutes.js";
import vehicleRoutes from "./routes/vehicleRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import gameAccountRoutes from "./routes/gameAccountRoutes.js";

const app = express();

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://satwa-rental.vercel.app",
  "https://satwarental.vercel.app",
];

const corsOptions = {
  origin: (origin, callback) => {
    // Izinkan request tanpa origin (akses langsung/Postman) atau yang terdaftar
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} tidak diizinkan oleh CORS`));
    }
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  credentials: true,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions)); // aman untuk Express 4 maupun Express 5

app.use(express.json());

// ROUTES
app.get("/", (req, res) => {
  res.send("SatwaRental API is running...");
});
app.use("/api/auth", authRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/users", userRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/game-accounts", gameAccountRoutes);

// Hanya jalankan app.listen saat di lokal
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Local API running at http://localhost:${PORT}`));
}

export default app;
