// routes/bookingRoutes.js
import express from "express";
import {
  createBooking,
  checkAvailability,
  getMyBookings,
  getAllBookings,
  markPaid,
  requestReturn,
  updateBookingStatus,
  cancelMyBooking,
  getActiveBookings,
} from "../controllers/bookingController.js";
import { authMiddleware, adminOnly } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/active", getActiveBookings);        // public
router.get("/availability", checkAvailability);  // public schedule/stock check
router.post("/", authMiddleware, createBooking);
router.get("/me", authMiddleware, getMyBookings);
router.get("/all", authMiddleware, adminOnly, getAllBookings);
router.patch("/:id/pay", authMiddleware, markPaid);
router.patch("/:id/return-request", authMiddleware, requestReturn);
router.patch("/:id/status", authMiddleware, adminOnly, updateBookingStatus);
router.patch("/:id/cancel", authMiddleware, cancelMyBooking);

export default router;
