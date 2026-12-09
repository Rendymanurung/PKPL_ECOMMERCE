// controllers/bookingController.js
import supabase from "../config/supabase.js";
import {
  ACTIVE_BOOKING_STATUSES,
  checkItemAvailability,
  computeReturnSummary,
  findBatchSelfConflicts,
} from "../utils/bookingAvailability.js";

const VALID_RETURN_CONDITIONS = ["good", "minor_issue", "damaged"];

function isMissingColumnError(error) {
  if (!error) return false;
  const code = String(error.code || "");
  const message = String(error.message || "");
  return (
    code === "PGRST204" ||
    /could not find .* column/i.test(message) ||
    /column .* does not exist/i.test(message)
  );
}

/**
 * Memperbarui baris booking dengan fallback ke kolom inti jika kolom audit pengembalian
 * belum ditambahkan pada tabel Supabase.
 */
async function updateBookingWithFallback(supabaseClient, id, coreUpdates, optionalUpdates = {}) {
  const cleanOptional = Object.fromEntries(
    Object.entries(optionalUpdates).filter(([, value]) => value !== undefined)
  );
  const hasOptional = Object.keys(cleanOptional).length > 0;

  if (hasOptional) {
    const attempt = await supabaseClient
      .from("bookings")
      .update({ ...coreUpdates, ...cleanOptional })
      .eq("id", id)
      .select()
      .single();

    if (!attempt.error || !isMissingColumnError(attempt.error)) {
      return attempt;
    }
  }

  return supabaseClient
    .from("bookings")
    .update(coreUpdates)
    .eq("id", id)
    .select()
    .single();
}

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
    const vehicles = row.vehicle_id != null ? vehicleById.get(String(row.vehicle_id)) || null : null;
    const game_accounts = row.game_account_id ? gameById.get(String(row.game_account_id)) || null : null;
    const enriched = {
      ...row,
      vehicles,
      game_accounts,
      return_summary: computeReturnSummary({ ...row, vehicles, game_accounts }),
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

/**
 * Penyewa (atau admin) mengajukan pengembalian barang / akun game yang sudah lunas.
 * Mengubah booking_status menjadi 'return_requested' sampai admin memverifikasi pengembalian.
 */
export function requestReturnHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      const userId = Number(req.user?.id);
      if (!userId) return res.status(401).json({ msg: "Unauthorized" });

      const { id } = req.params;
      const {
        return_condition = "good",
        return_note = "",
        dropoff_location,
      } = req.body || {};

      if (!VALID_RETURN_CONDITIONS.includes(return_condition)) {
        return res.status(400).json({ msg: "Kondisi pengembalian tidak valid." });
      }
      if (typeof return_note !== "string" || return_note.trim().length > 500) {
        return res.status(400).json({ msg: "Catatan pengembalian maksimal 500 karakter." });
      }

      const bookingQ = await supabaseClient
        .from("bookings")
        .select("*")
        .eq("id", id)
        .single();
      if (bookingQ.error || !bookingQ.data) {
        return res.status(404).json({ msg: bookingQ.error?.message || "Pesanan tidak ditemukan." });
      }

      const booking = bookingQ.data;
      const isOwner = String(booking.user_id) === String(userId);
      const isAdmin = req.user?.role === "admin";
      if (!isOwner && !isAdmin) return res.status(403).json({ msg: "Forbidden" });

      if (booking.booking_status === "completed") {
        return res.status(400).json({ msg: "Pesanan ini sudah selesai dan dikembalikan." });
      }
      if (booking.booking_status === "cancelled") {
        return res.status(400).json({ msg: "Pesanan yang dibatalkan tidak dapat dikembalikan." });
      }
      if (booking.booking_status === "return_requested") {
        return res.status(400).json({ msg: "Pengajuan pengembalian untuk pesanan ini sudah dikirim." });
      }
      if (booking.payment_status !== "paid") {
        return res.status(400).json({ msg: "Selesaikan pembayaran terlebih dahulu sebelum mengajukan pengembalian." });
      }

      const cleanDropoff =
        typeof dropoff_location === "string" ? dropoff_location.trim() : "";
      const isVehicleBooking = booking.vehicle_id != null && !booking.game_account_id;
      if (isVehicleBooking && !cleanDropoff && !String(booking.dropoff_location || "").trim()) {
        return res.status(400).json({ msg: "Lokasi pengembalian barang wajib diisi." });
      }

      const [enrichedBooking] = await enrichBookings(supabaseClient, [booking]);
      const summary = enrichedBooking?.return_summary || computeReturnSummary(booking);
      const nowIso = new Date().toISOString();
      const cleanNote = return_note.trim();

      const coreUpdates = {
        booking_status: "return_requested",
        updated_at: nowIso,
        ...(cleanDropoff ? { dropoff_location: cleanDropoff } : {}),
      };
      const optionalUpdates = {
        return_condition,
        return_note: cleanNote || null,
        return_requested_at: nowIso,
        late_fee: summary.estimated_late_fee,
      };

      const { data, error } = await updateBookingWithFallback(
        supabaseClient,
        id,
        coreUpdates,
        optionalUpdates
      );

      if (error) return res.status(400).json({ msg: error.message });

      const [finalBooking] = await enrichBookings(supabaseClient, [data]);
      return res.json({
        msg: "Pengajuan pengembalian berhasil dikirim dan menunggu konfirmasi admin.",
        booking: finalBooking || data,
      });
    } catch (err) {
      console.error("requestReturn:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const requestReturn = requestReturnHandler(supabase);

/**
 * Admin memperbarui status siklus sewa: 'active' (diserahkan/ditolak pengembaliannya),
 * 'completed' (pengembalian terverifikasi & item dibuka kembali), atau 'cancelled'.
 */
export function updateBookingStatusHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      if (req.user?.role !== "admin") return res.status(403).json({ msg: "Forbidden" });

      const { id } = req.params;
      const {
        booking_status,
        return_condition,
        return_note,
        damage_fee,
      } = req.body || {};

      const allowedTargets = ["active", "completed", "cancelled"];
      if (!allowedTargets.includes(booking_status)) {
        return res.status(400).json({ msg: "Status pesanan tidak valid." });
      }
      if (return_condition !== undefined && !VALID_RETURN_CONDITIONS.includes(return_condition)) {
        return res.status(400).json({ msg: "Kondisi pengembalian tidak valid." });
      }
      if (return_note !== undefined && (typeof return_note !== "string" || return_note.trim().length > 500)) {
        return res.status(400).json({ msg: "Catatan pengembalian maksimal 500 karakter." });
      }
      if (damage_fee !== undefined && (!Number.isFinite(Number(damage_fee)) || Number(damage_fee) < 0)) {
        return res.status(400).json({ msg: "Biaya kerusakan tidak valid." });
      }

      const bookingQ = await supabaseClient
        .from("bookings")
        .select("*")
        .eq("id", id)
        .single();
      if (bookingQ.error || !bookingQ.data) {
        return res.status(404).json({ msg: bookingQ.error?.message || "Pesanan tidak ditemukan." });
      }

      const booking = bookingQ.data;
      const nowIso = new Date().toISOString();

      if (booking_status === "completed") {
        if (booking.booking_status === "cancelled") {
          return res.status(400).json({ msg: "Pesanan yang sudah dibatalkan tidak dapat diselesaikan." });
        }
        if (booking.payment_status !== "paid") {
          return res.status(400).json({
            msg: "Pesanan belum lunas. Verifikasi pembayaran terlebih dahulu sebelum menyelesaikan pengembalian.",
          });
        }
      } else if (booking_status === "active") {
        if (["completed", "cancelled"].includes(booking.booking_status)) {
          return res.status(400).json({ msg: "Pesanan yang sudah selesai atau dibatalkan tidak dapat diaktifkan kembali." });
        }
        if (booking.payment_status !== "paid") {
          return res.status(400).json({ msg: "Pesanan belum lunas sehingga belum dapat dimulai." });
        }
      } else if (booking_status === "cancelled") {
        if (booking.booking_status === "completed") {
          return res.status(400).json({ msg: "Pesanan yang sudah selesai tidak dapat dibatalkan." });
        }
      }

      const [enrichedBooking] = await enrichBookings(supabaseClient, [booking]);
      const summary = enrichedBooking?.return_summary || computeReturnSummary(booking);

      const coreUpdates = {
        booking_status,
        updated_at: nowIso,
        ...(booking_status === "cancelled" && booking.payment_status === "pending"
          ? { payment_status: "failed" }
          : {}),
      };
      const optionalUpdates =
        booking_status === "completed"
          ? {
              returned_at: nowIso,
              late_fee: summary.estimated_late_fee,
              ...(return_condition !== undefined ? { return_condition } : {}),
              ...(return_note !== undefined ? { return_note: return_note.trim() || null } : {}),
              ...(damage_fee !== undefined ? { damage_fee: Math.round(Number(damage_fee)) } : {}),
            }
          : {
              ...(return_note !== undefined ? { return_note: return_note.trim() || null } : {}),
            };

      const { data, error } = await updateBookingWithFallback(
        supabaseClient,
        id,
        coreUpdates,
        optionalUpdates
      );

      if (error) return res.status(400).json({ msg: error.message });

      const [finalBooking] = await enrichBookings(supabaseClient, [data], { includeUsers: true });
      const messages = {
        active:
          booking.booking_status === "return_requested"
            ? "Pengajuan pengembalian dikembalikan ke status aktif (barang belum diterima)."
            : "Pesanan ditandai sedang berlangsung (barang/akun telah diserahkan).",
        completed: "Pengembalian berhasil dikonfirmasi dan item kini tersedia kembali.",
        cancelled: "Pesanan berhasil dibatalkan.",
      };

      return res.json({
        msg: messages[booking_status] || "Status pesanan diperbarui.",
        booking: finalBooking || data,
      });
    } catch (err) {
      console.error("updateBookingStatus:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const updateBookingStatus = updateBookingStatusHandler(supabase);

/**
 * Penyewa (atau admin) membatalkan pesanan yang masih pending dan belum dibayar.
 */
export function cancelMyBookingHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      const userId = Number(req.user?.id);
      if (!userId) return res.status(401).json({ msg: "Unauthorized" });

      const { id } = req.params;
      const bookingQ = await supabaseClient
        .from("bookings")
        .select("*")
        .eq("id", id)
        .single();
      if (bookingQ.error || !bookingQ.data) {
        return res.status(404).json({ msg: bookingQ.error?.message || "Pesanan tidak ditemukan." });
      }

      const booking = bookingQ.data;
      const isOwner = String(booking.user_id) === String(userId);
      const isAdmin = req.user?.role === "admin";
      if (!isOwner && !isAdmin) return res.status(403).json({ msg: "Forbidden" });

      if (booking.payment_status !== "pending" || booking.booking_status !== "booked") {
        return res.status(400).json({
          msg: "Hanya pesanan berstatus belum dibayar yang dapat dibatalkan.",
        });
      }

      const { data, error } = await supabaseClient
        .from("bookings")
        .update({
          booking_status: "cancelled",
          payment_status: "failed",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (error) return res.status(400).json({ msg: error.message });

      const [finalBooking] = await enrichBookings(supabaseClient, [data]);
      return res.json({
        msg: "Pesanan berhasil dibatalkan dan item kembali tersedia.",
        booking: finalBooking || data,
      });
    } catch (err) {
      console.error("cancelMyBooking:", err);
      return res.status(500).json({ msg: "Server error" });
    }
  };
}

export const cancelMyBooking = cancelMyBookingHandler(supabase);

export function getActiveBookingsHandler(supabaseClient = supabase) {
  return async (req, res) => {
    try {
      // ambil booking yang sedang 'booked', 'active', atau 'return_requested'
      const { data, error } = await supabaseClient
        .from("bookings")
        .select("id, booking_code, user_id, vehicle_id, game_account_id, start_date, end_date, total_price, booking_status, payment_status")
        .in("booking_status", ACTIVE_BOOKING_STATUSES)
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
