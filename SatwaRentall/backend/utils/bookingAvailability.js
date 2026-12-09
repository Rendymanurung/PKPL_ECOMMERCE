/**
 * Utilitas validasi jadwal dan pengecekan bentrok/stok booking (Iterasi 2 — Syarat TC-02).
 * Dirancang modular agar mudah diuji dan mudah diintegrasikan dengan fitur Keranjang Belanja
 * serta perhitungan total_price sisi server.
 */

export const ACTIVE_BOOKING_STATUSES = ["booked", "active", "return_requested"];

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Mengembalikan tanggal hari ini dalam format YYYY-MM-DD (zona waktu WIB / Asia/Jakarta).
 */
export function getTodayDateWIB(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Memeriksa apakah string adalah tanggal kalender valid dengan format ketat YYYY-MM-DD.
 */
export function isValidIsoDate(dateStr) {
  if (typeof dateStr !== "string" || !ISO_DATE_REGEX.test(dateStr)) {
    return false;
  }

  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Memvalidasi rentang tanggal sewa (start_date dan end_date) serta menghitung durasi inklusif (hari).
 */
export function validateDateRange(startDate, endDate, options = {}) {
  const { allowPastDate = false, today = getTodayDateWIB() } = options;

  if (!startDate || !endDate) {
    return {
      valid: false,
      status: 400,
      msg: "Tanggal mulai dan tanggal selesai wajib diisi.",
    };
  }

  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return {
      valid: false,
      status: 400,
      msg: "Format tanggal tidak valid. Gunakan format YYYY-MM-DD.",
    };
  }

  if (endDate < startDate) {
    return {
      valid: false,
      status: 400,
      msg: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
    };
  }

  if (!allowPastDate && startDate < today) {
    return {
      valid: false,
      status: 400,
      msg: "Tanggal mulai sewa tidak boleh di masa lalu.",
    };
  }

  const startUtc = Date.parse(`${startDate}T00:00:00Z`);
  const endUtc = Date.parse(`${endDate}T00:00:00Z`);
  const durationDays = Math.round((endUtc - startUtc) / (1000 * 60 * 60 * 24)) + 1;

  return {
    valid: true,
    startDate,
    endDate,
    durationDays,
  };
}

/**
 * Memvalidasi target item sewa: harus tepat satu antara vehicle_id atau game_account_id.
 */
export function validateBookingTarget({ vehicle_id, game_account_id }) {
  const hasVehicle =
    vehicle_id !== undefined && vehicle_id !== null && String(vehicle_id).trim() !== "";
  const hasGameAccount =
    game_account_id !== undefined &&
    game_account_id !== null &&
    String(game_account_id).trim() !== "";

  if (!hasVehicle && !hasGameAccount) {
    return {
      valid: false,
      status: 400,
      msg: "Pilih barang/kendaraan atau akun game yang ingin disewa.",
    };
  }

  if (hasVehicle && hasGameAccount) {
    return {
      valid: false,
      status: 400,
      msg: "Satu transaksi booking hanya boleh memilih salah satu: barang/kendaraan atau akun game.",
    };
  }

  if (hasVehicle) {
    const parsedId = Number(vehicle_id);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return {
        valid: false,
        status: 400,
        msg: "ID barang/kendaraan tidak valid.",
      };
    }
    return {
      valid: true,
      itemType: "vehicle",
      tableName: "vehicles",
      fkColumn: "vehicle_id",
      itemId: parsedId,
    };
  }

  return {
    valid: true,
    itemType: "game_account",
    tableName: "game_accounts",
    fkColumn: "game_account_id",
    itemId: String(game_account_id).trim(),
  };
}

/**
 * Mengecek apakah dua rentang tanggal inklusif [startA, endA] dan [startB, endB] saling beririsan (overlap).
 */
export function isDateRangeOverlap(startA, endA, startB, endB) {
  return startA <= endB && endA >= startB;
}

/**
 * Mendeteksi bentrok jadwal antar-item di dalam satu payload keranjang (multi-item checkout)
 * sebelum dikirim ke database.
 */
export function findBatchSelfConflicts(items) {
  const selfConflicts = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];

      const sameVehicle =
        a.vehicle_id != null &&
        b.vehicle_id != null &&
        String(a.vehicle_id) === String(b.vehicle_id);
      const sameGame =
        a.game_account_id != null &&
        b.game_account_id != null &&
        String(a.game_account_id) === String(b.game_account_id);

      if ((sameVehicle || sameGame) && isDateRangeOverlap(a.start_date, a.end_date, b.start_date, b.end_date)) {
        selfConflicts.push({
          firstIndex: i,
          secondIndex: j,
          vehicle_id: a.vehicle_id || null,
          game_account_id: a.game_account_id || null,
          firstRange: { start_date: a.start_date, end_date: a.end_date },
          secondRange: { start_date: b.start_date, end_date: b.end_date },
        });
      }
    }
  }

  return selfConflicts;
}

/**
 * Memeriksa ketersediaan jadwal & stok sebuah unit/akun di Supabase untuk rentang tanggal tertentu.
 *
 * - Mendukung tabel `vehicles` (ID integer) dan `game_accounts` (ID UUID).
 * - Mendukung kolom `stock` bila suatu saat ditambahkan di DB (default = 1 unit unik).
 * - Mengabaikan booking berstatus `completed`/`cancelled` dan pembayaran `failed`.
 */
export async function checkItemAvailability(
  supabaseClient,
  { vehicle_id, game_account_id, start_date, end_date, excludeBookingId = null, allowPastDate = false, today }
) {
  const target = validateBookingTarget({ vehicle_id, game_account_id });
  if (!target.valid) {
    return { available: false, status: target.status, msg: target.msg };
  }

  const dateCheck = validateDateRange(start_date, end_date, { allowPastDate, today });
  if (!dateCheck.valid) {
    return { available: false, status: dateCheck.status, msg: dateCheck.msg };
  }

  // 1. Pastikan item ada di database dan ambil info harga & stok (jika kolom stock tersedia)
  const { data: item, error: itemError } = await supabaseClient
    .from(target.tableName)
    .select("*")
    .eq("id", target.itemId)
    .maybeSingle();

  if (itemError) {
    return {
      available: false,
      status: 500,
      msg: "Gagal memeriksa data barang atau akun game.",
    };
  }

  if (!item) {
    return {
      available: false,
      status: 404,
      msg:
        target.itemType === "vehicle"
          ? "Barang/kendaraan tidak ditemukan."
          : "Akun game tidak ditemukan.",
    };
  }

  const maxStock = Number.isInteger(item.stock) ? item.stock : 1;
  if (maxStock <= 0) {
    return {
      available: false,
      status: 409,
      msg: `Stok "${item.name}" saat ini habis dan tidak dapat disewa.`,
      maxStock: 0,
      bookedCount: 0,
      remainingStock: 0,
    };
  }

  // 2. Cari semua booking aktif yang jadwalnya beririsan:
  //    existing.start_date <= requested.end_date AND existing.end_date >= requested.start_date
  let bookingQuery = supabaseClient
    .from("bookings")
    .select("id, booking_code, start_date, end_date, booking_status, payment_status")
    .eq(target.fkColumn, target.itemId)
    .in("booking_status", ACTIVE_BOOKING_STATUSES)
    .or("payment_status.is.null,payment_status.neq.failed")
    .lte("start_date", end_date)
    .gte("end_date", start_date);

  if (excludeBookingId !== null && excludeBookingId !== undefined) {
    bookingQuery = bookingQuery.neq("id", excludeBookingId);
  }

  const { data: overlappingBookings, error: conflictError } = await bookingQuery;

  if (conflictError) {
    return {
      available: false,
      status: 500,
      msg: "Gagal memeriksa ketersediaan jadwal sewa.",
    };
  }

  const conflicts = overlappingBookings || [];

  if (conflicts.length >= maxStock) {
    return {
      available: false,
      status: 409,
      msg: `"${item.name}" sudah disewa pada rentang tanggal ${start_date} s.d. ${end_date}. Silakan pilih tanggal atau unit lain.`,
      conflicts: conflicts.map((c) => ({
        booking_code: c.booking_code,
        start_date: c.start_date,
        end_date: c.end_date,
        booking_status: c.booking_status,
      })),
      maxStock,
      bookedCount: conflicts.length,
      remainingStock: 0,
    };
  }

  return {
    available: true,
    status: 200,
    item,
    itemType: target.itemType,
    target,
    durationDays: dateCheck.durationDays,
    maxStock,
    bookedCount: conflicts.length,
    remainingStock: maxStock - conflicts.length,
  };
}

/**
 * Menghitung ringkasan status pengembalian, keterlambatan (hari), dan estimasi denda keterlambatan.
 */
export function computeReturnSummary(booking, options = {}) {
  const { today = getTodayDateWIB() } = options;
  const bookingStatus = String(booking?.booking_status || "booked").toLowerCase();
  const paymentStatus = String(booking?.payment_status || "pending").toLowerCase();

  const dailyRate = Number(
    booking?.vehicles?.price_per_day ?? booking?.game_accounts?.price_per_day ?? 0
  );
  const endDate = isValidIsoDate(booking?.end_date) ? booking.end_date : null;
  const referenceDate =
    bookingStatus === "completed" && typeof booking?.returned_at === "string"
      ? booking.returned_at.slice(0, 10)
      : bookingStatus === "completed" || bookingStatus === "cancelled"
        ? null
        : today;

  let lateDays = 0;
  if (endDate && referenceDate && isValidIsoDate(referenceDate) && referenceDate > endDate) {
    const endUtc = Date.parse(`${endDate}T00:00:00Z`);
    const refUtc = Date.parse(`${referenceDate}T00:00:00Z`);
    lateDays = Math.max(0, Math.round((refUtc - endUtc) / 86400000));
  }

  const estimatedLateFee =
    booking?.late_fee != null
      ? Number(booking.late_fee) || 0
      : lateDays > 0 && Number.isFinite(dailyRate) && dailyRate > 0
        ? lateDays * dailyRate
        : 0;

  return {
    is_late: lateDays > 0,
    late_days: lateDays,
    estimated_late_fee: estimatedLateFee,
    damage_fee: Number(booking?.damage_fee || 0),
    can_request_return:
      paymentStatus === "paid" && ["booked", "active"].includes(bookingStatus),
    can_cancel: paymentStatus === "pending" && bookingStatus === "booked",
  };
}
