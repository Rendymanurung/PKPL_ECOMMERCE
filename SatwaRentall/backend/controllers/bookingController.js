// controllers/bookingController.js
import supabase from "../config/supabase.js";
import {
  checkItemAvailability,
  findBatchSelfConflicts,
} from "../utils/bookingAvailability.js";

/**
 * generate booking code like BK-YYYYMMDD-XXXX
 */
function genBookingCode() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const random = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
  return `BK-${y}${m}${day}-${random}`;
}

/**
 * Factory handler untuk createBooking agar mendukung dependency injection saat unit testing.
 * Mendukung payload single-item (default) maupun multi-item keranjang ({ items: [...] }).
 */
export function createBookingHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      // req.user set by authMiddleware (decoded jwt => must include id and role)
      const user_id = Number(req.user?.id);
      if (!user_id) return res.status(401).json({ msg: "Unauthorized" });

      const body = req.body || {};
      const isCart = Array.isArray(body.items);
      const items = isCart ? body.items : [body];
      if (items.length === 0) {
        return res.status(400).json({ msg: "Keranjang belanja tidak boleh kosong." });
      }
      if (items.some((item) => !item || typeof item !== "object")) {
        return res.status(400).json({ msg: "Item sewa tidak valid." });
      }

      const conflicts = findBatchSelfConflicts(items);
      if (conflicts.length) {
        return res.status(409).json({
          msg: "Terdapat jadwal bentrok untuk unit/akun yang sama di dalam keranjang Anda.",
          conflicts,
        });
      }

      const rows = [];
      for (const item of items) {
        const { vehicle_id, game_account_id, start_date, end_date } = item;
        const availability = await checkItemAvailability(supabaseClient, {
          vehicle_id, game_account_id, start_date, end_date,
        });
        if (!availability.available) {
          return res.status(availability.status).json({
            msg: availability.msg,
            ...(availability.conflicts ? { conflicts: availability.conflicts } : {}),
          });
        }

        const totalPrice = availability.durationDays * Number(availability.item.price_per_day);
        if (!Number.isSafeInteger(totalPrice) || totalPrice <= 0) {
          return res.status(400).json({ msg: "Tarif sewa tidak tersedia." });
        }

        rows.push({
          user_id,
          vehicle_id: availability.itemType === "vehicle" ? availability.target.itemId : null,
          game_account_id: availability.itemType === "game_account" ? availability.target.itemId : null,
          booking_code: genBookingCode(),
          start_date,
          end_date,
          total_price: totalPrice,
          pickup_location: item.pickup_location || body.pickup_location || null,
          dropoff_location: item.dropoff_location || body.dropoff_location || null,
          payment_method: null,
          payment_status: "pending",
          booking_status: "booked",
        });
      }

      const { data, error } = await supabaseClient.from("bookings").insert(rows).select();
      if (error) return res.status(400).json({ msg: error.message });
      if (isCart) {
        return res.status(201).json({ msg: "Bookings created", bookings: data, booking: data[0] });
      }
      return res.status(201).json({ msg: "Booking created", booking: data[0] });
    } catch (err) {
      console.error("createBooking:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const createBooking = createBookingHandler(supabase);

/**
 * Endpoint publik untuk mengecek ketersediaan jadwal & stok sebuah unit/akun sebelum checkout.
 * Query params: ?vehicle_id=<id>&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * atau         ?game_account_id=<uuid>&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 */
export function checkAvailabilityHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      const { vehicle_id, game_account_id, start_date, end_date } = req.query;

      const availability = await checkItemAvailability(supabaseClient, {
        vehicle_id,
        game_account_id,
        start_date,
        end_date,
      });

      if (!availability.available) {
        return res.status(availability.status).json({
          available: false,
          msg: availability.msg,
          conflicts: availability.conflicts || [],
          remaining_stock: availability.remainingStock ?? 0,
        });
      }

      return res.status(200).json({
        available: true,
        msg: "Unit/akun tersedia untuk rentang tanggal yang dipilih.",
        duration_days: availability.durationDays,
        price_per_day: Number(availability.item.price_per_day || 0),
        max_stock: availability.maxStock,
        remaining_stock: availability.remainingStock,
      });
    } catch (err) {
      console.error("checkAvailability:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const checkAvailability = checkAvailabilityHandler(supabase);

/**
 * Memuat data vehicles, game_accounts, dan (opsional) users secara terpisah
 * agar endpoint tidak bergantung pada foreign key schema cache PostgREST (PGRST200).
 */
async function enrichBookings(supabaseClient, bookings, { includeUsers = false } = {}) {
  const rows = Array.isArray(bookings) ? bookings : [];
  if (rows.length === 0) return [];

  const vehicleIds = [...new Set(rows.map((r) => r.vehicle_id).filter((v) => v != null))];
  const gameAccountIds = [...new Set(rows.map((r) => r.game_account_id).filter(Boolean))];
  const userIds = includeUsers
    ? [...new Set(rows.map((r) => r.user_id).filter((u) => u != null))]
    : [];

  const [vehiclesRes, gameAccountsRes, usersRes] = await Promise.all([
    vehicleIds.length
      ? supabaseClient.from("vehicles").select("*").in("id", vehicleIds)
      : Promise.resolve({ data: [], error: null }),
    gameAccountIds.length
      ? supabaseClient.from("game_accounts").select("*").in("id", gameAccountIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? supabaseClient.from("users").select("id, username, email").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (vehiclesRes.error) throw vehiclesRes.error;
  if (gameAccountsRes.error) throw gameAccountsRes.error;
  if (usersRes.error) throw usersRes.error;

  const vehicleById = new Map((vehiclesRes.data || []).map((v) => [String(v.id), v]));
  const gameById = new Map((gameAccountsRes.data || []).map((g) => [String(g.id), g]));
  const userById = new Map((usersRes.data || []).map((u) => [String(u.id), u]));

  return rows.map((row) => {
    const enriched = {
      ...row,
      vehicles: row.vehicle_id != null ? vehicleById.get(String(row.vehicle_id)) || null : null,
      game_accounts: row.game_account_id ? gameById.get(String(row.game_account_id)) || null : null,
    };

    if (includeUsers) {
      const owner = row.user_id != null ? userById.get(String(row.user_id)) : null;
      enriched.users = owner ? { username: owner.username, email: owner.email } : null;
    }

    return enriched;
  });
}

export function getMyBookingsHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      const user_id = Number(req.user?.id);
      if (!user_id) return res.status(401).json({ msg: "Unauthorized" });

      const { data, error } = await supabaseClient
        .from("bookings")
        .select("*")
        .eq("user_id", user_id)
        .order("created_at", { ascending: false });

      if (error) return res.status(400).json({ msg: error.message });

      const enriched = await enrichBookings(supabaseClient, data);
      return res.json(enriched);
    } catch (err) {
      console.error("getMyBookings:", err);
      return res.status(500).json({ msg: err.message || "Server error" });
    }
  };
}

export const getMyBookings = getMyBookingsHandler(supabase);

export function getAllBookingsHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      // require admin
      if (req.user?.role !== "admin") return res.status(403).json({ msg: "Forbidden" });

      const { data, error } = await supabaseClient
        .from("bookings")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) return res.status(400).json({ msg: error.message });

      const enriched = await enrichBookings(supabaseClient, data, { includeUsers: true });
      return res.json(enriched);
    } catch (err) {
      console.error("getAllBookings:", err);
      return res.status(500).json({ msg: err.message || "Server error" });
    }
  };
}

export const getAllBookings = getAllBookingsHandler(supabase);

/**
 * Mark booking as paid (simulation) or update payment/completion status.
 * Body: { payment_method?: string, set_status_to?: 'paid'|'pending'|'failed'|'completed' }
 */
export function markPaidHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      const { id } = req.params;
      const { payment_method = "manual", set_status_to = "paid" } = req.body || {};

      const allowedStatuses = ["paid", "pending", "failed", "completed"];
      if (!allowedStatuses.includes(set_status_to)) {
        return res.status(400).json({ msg: "Status pembayaran tidak valid." });
      }

      // fetch booking owner
      const bookingQ = await supabaseClient
        .from("bookings")
        .select("user_id, payment_status")
        .eq("id", id)
        .single();
      if (bookingQ.error) return res.status(404).json({ msg: bookingQ.error.message });

      const isOwner = String(bookingQ.data.user_id) === String(req.user?.id);
      const isAdmin = req.user?.role === "admin";
      if (!isOwner && !isAdmin) return res.status(403).json({ msg: "Forbidden" });
      if (set_status_to === "completed" && !isAdmin) {
        return res.status(403).json({ msg: "Forbidden" });
      }

      const updates =
        set_status_to === "completed"
          ? {
              booking_status: "completed",
              payment_status: bookingQ.data.payment_status === "failed" ? "failed" : "paid",
              payment_method,
              updated_at: new Date().toISOString(),
            }
          : {
              payment_status: set_status_to,
              payment_method,
              booking_status: "booked",
              updated_at: new Date().toISOString(),
            };

      const { data, error } = await supabaseClient
        .from("bookings")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) return res.status(400).json({ msg: error.message });

      return res.json({ msg: "Booking updated", booking: data });
    } catch (err) {
      console.error("markPaid:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const markPaid = markPaidHandler(supabase);

export function getActiveBookingsHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      // ambil booking yang sedang 'booked' atau 'active'
      const { data, error } = await supabaseClient
        .from("bookings")
        .select("id, booking_code, user_id, vehicle_id, game_account_id, start_date, end_date, total_price, booking_status, payment_status")
        .in("booking_status", ["booked", "active"])
        .order("start_date", { ascending: true })
        .limit(200);

      if (error) return res.status(400).json({ msg: error.message });

      const activeRows = (data || []).filter((r) => r.payment_status !== "failed");
      const enriched = await enrichBookings(supabaseClient, activeRows, { includeUsers: true });
      // kembalikan minimal fields (aman untuk publik)
      const publicData = enriched.map((r) => ({
        id: r.id,
        booking_code: r.booking_code,
        vehicle_id: r.vehicle_id,
        game_account_id: r.game_account_id,
        start_date: r.start_date,
        end_date: r.end_date,
        booking_status: r.booking_status,
        vehicle: r.vehicles ? { id: r.vehicles.id, name: r.vehicles.name, image_url: r.vehicles.image_url } : null,
        game_account: r.game_accounts
          ? { id: r.game_accounts.id, name: r.game_accounts.name, image_url: r.game_accounts.image_url }
          : null,
        renter: r.users?.username ? { username: r.users.username } : null,
      }));
      return res.json(publicData);
    } catch (err) {
      console.error("getActiveBookings:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const getActiveBookings = getActiveBookingsHandler(supabase);
