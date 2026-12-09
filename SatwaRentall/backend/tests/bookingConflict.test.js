import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidIsoDate,
  validateDateRange,
  validateBookingTarget,
  isDateRangeOverlap,
  findBatchSelfConflicts,
  checkItemAvailability,
  computeReturnSummary,
} from "../utils/bookingAvailability.js";
import {
  createBookingHandler,
  checkAvailabilityHandler,
  getMyBookingsHandler,
  getAllBookingsHandler,
  markPaidHandler,
  requestReturnHandler,
  updateBookingStatusHandler,
  cancelMyBookingHandler,
  getActiveBookingsHandler,
} from "../controllers/bookingController.js";

/**
 * Mock in-memory Supabase client yang meniru chain query PostgREST
 * untuk menguji logika bentrok jadwal & stok secara terisolasi tanpa mengubah DB live.
 */
function createMockSupabase({ vehicles = [], game_accounts = [], bookings = [], users = [] } = {}) {
  const store = {
    vehicles: vehicles.map((v) => ({ ...v })),
    game_accounts: game_accounts.map((g) => ({ ...g })),
    bookings: bookings.map((b) => ({ ...b })),
    users: users.map((u) => ({ ...u })),
  };
  let nextBookingId = 100;

  function buildTable(tableName) {
    const filters = [];
    let pendingInsert = null;
    let pendingUpdate = null;
    let orderSpec = null;
    let limitCount = null;
    let expectSingle = false;
    let expectMaybeSingle = false;

    const api = {
      select() {
        return api;
      },
      eq(col, val) {
        filters.push((row) => String(row[col]) === String(val));
        return api;
      },
      neq(col, val) {
        filters.push((row) => row[col] !== null && String(row[col]) !== String(val));
        return api;
      },
      in(col, vals) {
        filters.push((row) => vals.includes(row[col]));
        return api;
      },
      lte(col, val) {
        filters.push((row) => row[col] <= val);
        return api;
      },
      gte(col, val) {
        filters.push((row) => row[col] >= val);
        return api;
      },
      order(col, { ascending = true } = {}) {
        orderSpec = { col, ascending };
        return api;
      },
      limit(n) {
        limitCount = n;
        return api;
      },
      or(expr) {
        // Mendukung pola "payment_status.is.null,payment_status.neq.failed"
        if (expr === "payment_status.is.null,payment_status.neq.failed") {
          filters.push((row) => row.payment_status == null || row.payment_status !== "failed");
        }
        return api;
      },
      insert(rows) {
        pendingInsert = rows.map((r) => ({
          id: nextBookingId++,
          created_at: new Date().toISOString(),
          ...r,
        }));
        store[tableName].push(...pendingInsert);
        return api;
      },
      update(patch) {
        pendingUpdate = patch;
        return api;
      },
      single() {
        expectSingle = true;
        return api.execute();
      },
      maybeSingle() {
        expectMaybeSingle = true;
        return api.execute();
      },
      execute() {
        if (pendingInsert) {
          if (expectSingle) return Promise.resolve({ data: pendingInsert[0], error: null });
          return Promise.resolve({ data: pendingInsert, error: null });
        }

        const matched = (store[tableName] || []).filter((row) =>
          filters.every((fn) => fn(row))
        );

        if (pendingUpdate) {
          const updated = matched.map((row) => Object.assign(row, pendingUpdate));
          if (expectSingle) {
            if (updated.length === 0) return Promise.resolve({ data: null, error: { message: "Row not found" } });
            return Promise.resolve({ data: { ...updated[0] }, error: null });
          }
          return Promise.resolve({ data: updated.map((r) => ({ ...r })), error: null });
        }

        let result = matched;
        if (orderSpec) {
          const { col, ascending } = orderSpec;
          result = [...result].sort((a, b) => {
            if (a[col] === b[col]) return 0;
            return ascending ? (a[col] > b[col] ? 1 : -1) : (a[col] < b[col] ? 1 : -1);
          });
        }
        if (typeof limitCount === "number") {
          result = result.slice(0, limitCount);
        }

        if (expectSingle) {
          if (result.length === 0) {
            return Promise.resolve({ data: null, error: { message: "Row not found" } });
          }
          return Promise.resolve({ data: result[0], error: null });
        }
        if (expectMaybeSingle) {
          return Promise.resolve({ data: result[0] || null, error: null });
        }
        return Promise.resolve({ data: result, error: null });
      },
      then(resolve, reject) {
        return api.execute().then(resolve, reject);
      },
    };

    return api;
  }

  return {
    store,
    from: (tableName) => buildTable(tableName),
  };
}

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test("Booking satu item dan keranjang selalu memakai tarif katalog", async () => {
  const db = createMockSupabase({
    vehicles: [{ id: 1, name: "Motor", price_per_day: 50000 }],
    game_accounts: [{ id: "game-1", name: "Valorant", price_per_day: 30000 }],
  });
  const book = createBookingHandler(db);
  const user = { id: 1 };
  const single = createMockRes();
  await book({ user, body: {
    vehicle_id: 1, start_date: "2099-01-01", end_date: "2099-01-02", total_price: 1,
  } }, single);
  assert.equal(single.statusCode, 201);
  assert.equal(single.body.booking.total_price, 100000);

  const dates = { start_date: "2099-02-01", end_date: "2099-02-03" };
  const batch = createMockRes();
  await book({ user, body: { items: [
    { ...dates, vehicle_id: 1 },
    { ...dates, game_account_id: "game-1", total_price: -1 },
  ] } }, batch);
  assert.equal(batch.statusCode, 201);
  assert.deepEqual(batch.body.bookings.map((item) => item.total_price), [150000, 90000]);
  assert.deepEqual(db.store.bookings.map((item) => item.total_price), [100000, 150000, 90000]);
});

// =========================================================================
// 1. UNIT TEST: VALIDASI TANGGAL & OVERLAP MATRIX
// =========================================================================
test("isValidIsoDate memvalidasi format YYYY-MM-DD dan tanggal kalender nyata", () => {
  assert.equal(isValidIsoDate("2026-12-20"), true);
  assert.equal(isValidIsoDate("2028-02-29"), true); // tahun kabisat
  assert.equal(isValidIsoDate("2026-02-29"), false); // bukan kabisat
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(isValidIsoDate("20-12-2026"), false);
  assert.equal(isValidIsoDate(""), false);
});

test("validateDateRange menolak tanggal terbalik, tanggal lampau, dan menghitung durasi inklusif", () => {
  const today = "2026-12-10";

  const okSameDay = validateDateRange("2026-12-10", "2026-12-10", { today });
  assert.equal(okSameDay.valid, true);
  assert.equal(okSameDay.durationDays, 1);

  const okThreeDays = validateDateRange("2026-12-15", "2026-12-17", { today });
  assert.equal(okThreeDays.valid, true);
  assert.equal(okThreeDays.durationDays, 3);

  const reversed = validateDateRange("2026-12-18", "2026-12-15", { today });
  assert.equal(reversed.valid, false);
  assert.equal(reversed.status, 400);

  const past = validateDateRange("2026-12-09", "2026-12-12", { today });
  assert.equal(past.valid, false);
  assert.equal(past.status, 400);
});

test("isDateRangeOverlap mencakup seluruh 6 kasus matriks irisan jadwal", () => {
  // Existing: 2026-12-10 s.d. 2026-12-12
  assert.equal(isDateRangeOverlap("2026-12-10", "2026-12-12", "2026-12-10", "2026-12-12"), true); // persis sama
  assert.equal(isDateRangeOverlap("2026-12-10", "2026-12-12", "2026-12-08", "2026-12-10"), true); // overlap awal
  assert.equal(isDateRangeOverlap("2026-12-10", "2026-12-12", "2026-12-12", "2026-12-15"), true); // overlap akhir
  assert.equal(isDateRangeOverlap("2026-12-10", "2026-12-15", "2026-12-11", "2026-12-13"), true); // di dalam existing
  assert.equal(isDateRangeOverlap("2026-12-11", "2026-12-13", "2026-12-10", "2026-12-15"), true); // membungkus existing
  assert.equal(isDateRangeOverlap("2026-12-10", "2026-12-12", "2026-12-13", "2026-12-15"), false); // aman sesudah
  assert.equal(isDateRangeOverlap("2026-12-10", "2026-12-12", "2026-12-07", "2026-12-09"), false); // aman sebelum
});

test("validateBookingTarget mewajibkan tepat satu target (vehicle_id atau game_account_id)", () => {
  assert.equal(validateBookingTarget({}).valid, false);
  assert.equal(validateBookingTarget({ vehicle_id: 1, game_account_id: "uuid-1" }).valid, false);
  assert.equal(validateBookingTarget({ vehicle_id: "abc" }).valid, false);

  const v = validateBookingTarget({ vehicle_id: 7 });
  assert.equal(v.valid, true);
  assert.equal(v.itemType, "vehicle");
  assert.equal(v.itemId, 7);

  const g = validateBookingTarget({ game_account_id: "d53355c2-134f-4c08-b802-f76992d9185d" });
  assert.equal(g.valid, true);
  assert.equal(g.itemType, "game_account");
});

// =========================================================================
// 2. SKENARIO TC-02: CEK BENTROK JADWAL & STOK PADA createBooking
// =========================================================================
test("TC-02: Kendaraan yang sama tidak bisa disewa ganda di tanggal sama atau beririsan", async () => {
  const mockDb = createMockSupabase({
    vehicles: [{ id: 10, name: "Toyota Avanza 1.5 G TSS", price_per_day: 350000 }],
    bookings: [],
  });
  const createBooking = createBookingHandler(mockDb);

  // Booking 1: 2099-01-10 s.d. 2099-01-12 -> harus 201 Created
  const res1 = createMockRes();
  await createBooking(
    {
      user: { id: 1, role: "user" },
      body: {
        vehicle_id: 10,
        start_date: "2099-01-10",
        end_date: "2099-01-12",
        total_price: 1050000,
      },
    },
    res1
  );
  assert.equal(res1.statusCode, 201);
  assert.equal(mockDb.store.bookings.length, 1);

  // Booking 2 (tanggal persis sama) -> harus 409 Conflict
  const res2 = createMockRes();
  await createBooking(
    {
      user: { id: 2, role: "user" },
      body: {
        vehicle_id: 10,
        start_date: "2099-01-10",
        end_date: "2099-01-12",
        total_price: 1050000,
      },
    },
    res2
  );
  assert.equal(res2.statusCode, 409);
  assert.ok(res2.body.msg.includes("sudah disewa"));
  assert.equal(res2.body.conflicts.length, 1);

  // Booking 3 (overlap sebagian: 2099-01-12 s.d. 2099-01-14) -> harus 409 Conflict
  const res3 = createMockRes();
  await createBooking(
    {
      user: { id: 2, role: "user" },
      body: {
        vehicle_id: 10,
        start_date: "2099-01-12",
        end_date: "2099-01-14",
        total_price: 1050000,
      },
    },
    res3
  );
  assert.equal(res3.statusCode, 409);

  // Booking 4 (tanggal aman tidak overlap: 2099-01-13 s.d. 2099-01-15) -> harus 201 Created
  const res4 = createMockRes();
  await createBooking(
    {
      user: { id: 2, role: "user" },
      body: {
        vehicle_id: 10,
        start_date: "2099-01-13",
        end_date: "2099-01-15",
        total_price: 1050000,
      },
    },
    res4
  );
  assert.equal(res4.statusCode, 201);
  assert.equal(mockDb.store.bookings.length, 2);
});

test("TC-02: Akun Game yang sama tidak bisa disewa ganda di tanggal yang sama", async () => {
  const gameId = "d53355c2-134f-4c08-b802-f76992d9185d";
  const mockDb = createMockSupabase({
    game_accounts: [{ id: gameId, name: "PLATINUM II", game: "Valorant", price_per_day: 60000 }],
    bookings: [],
  });
  const createBooking = createBookingHandler(mockDb);

  const res1 = createMockRes();
  await createBooking(
    {
      user: { id: 1, role: "user" },
      body: {
        game_account_id: gameId,
        start_date: "2099-02-01",
        end_date: "2099-02-03",
        total_price: 180000,
      },
    },
    res1
  );
  assert.equal(res1.statusCode, 201);

  const res2 = createMockRes();
  await createBooking(
    {
      user: { id: 2, role: "user" },
      body: {
        game_account_id: gameId,
        start_date: "2099-02-02",
        end_date: "2099-02-04",
        total_price: 180000,
      },
    },
    res2
  );
  assert.equal(res2.statusCode, 409);
  assert.ok(res2.body.msg.includes("PLATINUM II"));
});

test("Booking dengan status cancelled, completed, atau payment failed tidak memblokir sewa baru", async () => {
  const mockDb = createMockSupabase({
    vehicles: [{ id: 5, name: "PlayStation 5 Slim + 2 Stik", price_per_day: 150000 }],
    bookings: [
      {
        id: 1,
        booking_code: "BK-OLD-1",
        vehicle_id: 5,
        start_date: "2099-03-10",
        end_date: "2099-03-12",
        booking_status: "cancelled",
        payment_status: "pending",
      },
      {
        id: 2,
        booking_code: "BK-OLD-2",
        vehicle_id: 5,
        start_date: "2099-03-10",
        end_date: "2099-03-12",
        booking_status: "completed",
        payment_status: "paid",
      },
      {
        id: 3,
        booking_code: "BK-OLD-3",
        vehicle_id: 5,
        start_date: "2099-03-10",
        end_date: "2099-03-12",
        booking_status: "booked",
        payment_status: "failed",
      },
    ],
  });

  const result = await checkItemAvailability(mockDb, {
    vehicle_id: 5,
    start_date: "2099-03-10",
    end_date: "2099-03-12",
    today: "2099-03-01",
  });

  assert.equal(result.available, true);
  assert.equal(result.remainingStock, 1);
});

test("Dukungan multi-stok: unit dengan stock=2 mengizinkan 2 booking overlap dan menolak booking ke-3", async () => {
  const mockDb = createMockSupabase({
    vehicles: [{ id: 8, name: "DualSense PS5", price_per_day: 50000, stock: 2 }],
    bookings: [
      {
        id: 1,
        booking_code: "BK-STK-1",
        vehicle_id: 8,
        start_date: "2099-04-01",
        end_date: "2099-04-03",
        booking_status: "booked",
        payment_status: "paid",
      },
    ],
  });

  // Baru 1 dari 2 stok dipakai -> harus tersedia (sisa 1)
  const check1 = await checkItemAvailability(mockDb, {
    vehicle_id: 8,
    start_date: "2099-04-01",
    end_date: "2099-04-03",
    today: "2099-03-20",
  });
  assert.equal(check1.available, true);
  assert.equal(check1.remainingStock, 1);

  // Tambah booking ke-2 -> stok habis -> booking ke-3 harus ditolak 409
  mockDb.store.bookings.push({
    id: 2,
    booking_code: "BK-STK-2",
    vehicle_id: 8,
    start_date: "2099-04-02",
    end_date: "2099-04-04",
    booking_status: "active",
    payment_status: "paid",
  });

  const check2 = await checkItemAvailability(mockDb, {
    vehicle_id: 8,
    start_date: "2099-04-02",
    end_date: "2099-04-03",
    today: "2099-03-20",
  });
  assert.equal(check2.available, false);
  assert.equal(check2.status, 409);
  assert.equal(check2.remainingStock, 0);
});

test("Item tidak ditemukan mengembalikan 404 Not Found", async () => {
  const mockDb = createMockSupabase({ vehicles: [] });
  const createBooking = createBookingHandler(mockDb);

  const res = createMockRes();
  await createBooking(
    {
      user: { id: 1, role: "user" },
      body: {
        vehicle_id: 9999,
        start_date: "2099-05-01",
        end_date: "2099-05-02",
        total_price: 100000,
      },
    },
    res
  );
  assert.equal(res.statusCode, 404);
});

test("Mode multi-item keranjang menolak keranjang kosong (400) dan bentrok internal keranjang (409)", async () => {
  const mockDb = createMockSupabase({
    vehicles: [{ id: 1, name: "Honda Vario 150 eSP", price_per_day: 90000 }],
    bookings: [],
  });
  const createBooking = createBookingHandler(mockDb);

  // Keranjang kosong -> 400
  const resEmpty = createMockRes();
  await createBooking(
    { user: { id: 1, role: "user" }, body: { items: [] } },
    resEmpty
  );
  assert.equal(resEmpty.statusCode, 400);

  // Bentrok sesama item di 1 keranjang -> 409
  const conflicts = findBatchSelfConflicts([
    { vehicle_id: 1, start_date: "2099-06-01", end_date: "2099-06-03" },
    { vehicle_id: 1, start_date: "2099-06-03", end_date: "2099-06-05" },
  ]);
  assert.equal(conflicts.length, 1);

  const resSelfConflict = createMockRes();
  await createBooking(
    {
      user: { id: 1, role: "user" },
      body: {
        items: [
          { vehicle_id: 1, start_date: "2099-06-01", end_date: "2099-06-03" },
          { vehicle_id: 1, start_date: "2099-06-03", end_date: "2099-06-05" },
        ],
      },
    },
    resSelfConflict
  );
  assert.equal(resSelfConflict.statusCode, 409);
  assert.equal(mockDb.store.bookings.length, 0);
});

test("Endpoint checkAvailability mengembalikan 200 saat tersedia dan 409 saat jadwal bentrok", async () => {
  const mockDb = createMockSupabase({
    vehicles: [{ id: 11, name: "Yamaha NMAX 155 Connected", price_per_day: 120000 }],
    bookings: [
      {
        id: 1,
        booking_code: "BK-NMAX-1",
        vehicle_id: 11,
        start_date: "2099-07-10",
        end_date: "2099-07-12",
        booking_status: "booked",
        payment_status: "pending",
      },
    ],
  });
  const checkAvailability = checkAvailabilityHandler(mockDb);

  const resConflict = createMockRes();
  await checkAvailability(
    {
      query: {
        vehicle_id: "11",
        start_date: "2099-07-11",
        end_date: "2099-07-13",
      },
    },
    resConflict
  );
  assert.equal(resConflict.statusCode, 409);
  assert.equal(resConflict.body.available, false);

  const resFree = createMockRes();
  await checkAvailability(
    {
      query: {
        vehicle_id: "11",
        start_date: "2099-07-13",
        end_date: "2099-07-15",
      },
    },
    resFree
  );
  assert.equal(resFree.statusCode, 200);
  assert.equal(resFree.body.available, true);
  assert.equal(resFree.body.duration_days, 3);
  assert.equal(resFree.body.price_per_day, 120000);
});

// =========================================================================
// 3. RETRIEVAL & PAYMENT FLOW TESTS (PGRST200-SAFE ENRICHMENT + MARK PAID)
// =========================================================================
test("getMyBookings dan getAllBookings memperkaya data vehicles, game_accounts, dan users tanpa FK join", async () => {
  const gameId = "74ff0ef9-7128-409c-90e7-16512b0b39cf";
  const mockDb = createMockSupabase({
    users: [
      { id: 10, username: "rendy", email: "rendy@example.com", role: "user" },
      { id: 20, username: "budi", email: "budi@example.com", role: "user" },
    ],
    vehicles: [{ id: 2, name: "Laptop Acer Aspire 7", price_per_day: 80000, image_url: "laptop.jpg" }],
    game_accounts: [{ id: gameId, name: "Phasmophobia Prestige XII", game: "Phasmophobia", price_per_day: 25000, image_url: "phas.jpg" }],
    bookings: [
      {
        id: 1,
        user_id: 10,
        vehicle_id: null,
        game_account_id: gameId,
        booking_code: "BK-20261208-0001",
        start_date: "2099-08-01",
        end_date: "2099-08-02",
        total_price: 50000,
        payment_status: "pending",
        booking_status: "booked",
        created_at: "2026-12-08T10:00:00Z",
      },
      {
        id: 2,
        user_id: 20,
        vehicle_id: 2,
        game_account_id: null,
        booking_code: "BK-20261208-0002",
        start_date: "2099-08-03",
        end_date: "2099-08-04",
        total_price: 160000,
        payment_status: "paid",
        booking_status: "booked",
        created_at: "2026-12-08T11:00:00Z",
      },
    ],
  });

  const getMyBookings = getMyBookingsHandler(mockDb);
  const myRes = createMockRes();
  await getMyBookings({ user: { id: 10, role: "user" } }, myRes);
  assert.equal(myRes.statusCode, 200);
  assert.equal(myRes.body.length, 1);
  assert.equal(myRes.body[0].game_accounts.name, "Phasmophobia Prestige XII");
  assert.equal(myRes.body[0].vehicles, null);

  const getAllBookings = getAllBookingsHandler(mockDb);
  const deniedRes = createMockRes();
  await getAllBookings({ user: { id: 10, role: "user" } }, deniedRes);
  assert.equal(deniedRes.statusCode, 403);

  const adminRes = createMockRes();
  await getAllBookings({ user: { id: 1, role: "admin" } }, adminRes);
  assert.equal(adminRes.statusCode, 200);
  assert.equal(adminRes.body.length, 2);
  assert.equal(adminRes.body[0].users.username, "budi");
  assert.equal(adminRes.body[0].vehicles.name, "Laptop Acer Aspire 7");
  assert.equal(adminRes.body[1].users.username, "rendy");
  assert.equal(adminRes.body[1].game_accounts.name, "Phasmophobia Prestige XII");

  const getActive = getActiveBookingsHandler(mockDb);
  const activeRes = createMockRes();
  await getActive({}, activeRes);
  assert.equal(activeRes.statusCode, 200);
  assert.equal(activeRes.body.length, 2);
  assert.equal(activeRes.body[0].game_account.name, "Phasmophobia Prestige XII");
  assert.equal(activeRes.body[1].vehicle.name, "Laptop Acer Aspire 7");
});

test("markPaid memperbarui status pembayaran pemilik dan status selesai oleh admin", async () => {
  const mockDb = createMockSupabase({
    bookings: [
      { id: 55, user_id: 10, payment_status: "pending", booking_status: "booked", payment_method: null },
    ],
  });
  const markPaid = markPaidHandler(mockDb);

  // User lain ditolak 403
  const otherRes = createMockRes();
  await markPaid({ params: { id: 55 }, user: { id: 99, role: "user" }, body: { payment_method: "qris" } }, otherRes);
  assert.equal(otherRes.statusCode, 403);

  // Pemilik berhasil konfirmasi QRIS -> paid
  const payRes = createMockRes();
  await markPaid(
    { params: { id: 55 }, user: { id: 10, role: "user" }, body: { payment_method: "qris", set_status_to: "paid" } },
    payRes
  );
  assert.equal(payRes.statusCode, 200);
  assert.equal(payRes.body.booking.payment_status, "paid");
  assert.equal(payRes.body.booking.payment_method, "qris");
  assert.equal(payRes.body.booking.booking_status, "booked");

  // User biasa tidak boleh menandai completed
  const userCompleteRes = createMockRes();
  await markPaid(
    { params: { id: 55 }, user: { id: 10, role: "user" }, body: { set_status_to: "completed" } },
    userCompleteRes
  );
  assert.equal(userCompleteRes.statusCode, 403);

  // Admin menandai completed -> booking_status menjadi completed
  const adminCompleteRes = createMockRes();
  await markPaid(
    { params: { id: 55 }, user: { id: 1, role: "admin" }, body: { payment_method: "admin_update", set_status_to: "completed" } },
    adminCompleteRes
  );
  assert.equal(adminCompleteRes.statusCode, 200);
  assert.equal(adminCompleteRes.body.booking.booking_status, "completed");
  assert.equal(adminCompleteRes.body.booking.payment_status, "paid");
});

// =========================================================================
// 4. RETURN FLOW, LATE FEE, FALLBACK SCHEMA, AND CANCEL TESTS
// =========================================================================
test("computeReturnSummary menghitung keterlambatan, estimasi denda, dan hak aksi dengan tepat", () => {
  const onTime = computeReturnSummary(
    {
      end_date: "2026-12-10",
      booking_status: "active",
      payment_status: "paid",
      vehicles: { price_per_day: 100000 },
    },
    { today: "2026-12-10" }
  );
  assert.equal(onTime.is_late, false);
  assert.equal(onTime.late_days, 0);
  assert.equal(onTime.estimated_late_fee, 0);
  assert.equal(onTime.can_request_return, true);
  assert.equal(onTime.can_cancel, false);

  const late = computeReturnSummary(
    {
      end_date: "2026-12-10",
      booking_status: "booked",
      payment_status: "paid",
      vehicles: { price_per_day: 100000 },
    },
    { today: "2026-12-13" }
  );
  assert.equal(late.is_late, true);
  assert.equal(late.late_days, 3);
  assert.equal(late.estimated_late_fee, 300000);
  assert.equal(late.can_request_return, true);

  const unpaid = computeReturnSummary(
    {
      end_date: "2026-12-10",
      booking_status: "booked",
      payment_status: "pending",
      vehicles: { price_per_day: 100000 },
    },
    { today: "2026-12-12" }
  );
  assert.equal(unpaid.can_request_return, false);
  assert.equal(unpaid.can_cancel, true);
});

test("Flow pengembalian barang penuh: ajukan pengembalian, kunci item tetap aktif, verifikasi admin & buka stok kembali", async () => {
  const mockDb = createMockSupabase({
    users: [{ id: 10, username: "rendy", email: "rendy@example.com", role: "user" }],
    vehicles: [{ id: 7, name: "Kamera Sony A7 III", price_per_day: 150000 }],
    bookings: [
      {
        id: 77,
        user_id: 10,
        vehicle_id: 7,
        game_account_id: null,
        booking_code: "BK-RET-77",
        start_date: "2099-09-10",
        end_date: "2099-09-12",
        total_price: 450000,
        pickup_location: "Jl. Dr. Mansyur No. 5",
        dropoff_location: "",
        payment_status: "pending",
        booking_status: "booked",
      },
    ],
  });

  const requestReturn = requestReturnHandler(mockDb);
  const updateStatus = updateBookingStatusHandler(mockDb);

  // 1. User lain tidak bisa mengajukan pengembalian (403)
  const wrongUserRes = createMockRes();
  await requestReturn(
    { params: { id: 77 }, user: { id: 99, role: "user" }, body: { dropoff_location: "Medan" } },
    wrongUserRes
  );
  assert.equal(wrongUserRes.statusCode, 403);

  // 2. Pesanan belum lunas tidak bisa diajukan pengembalian (400)
  const unpaidRes = createMockRes();
  await requestReturn(
    { params: { id: 77 }, user: { id: 10, role: "user" }, body: { dropoff_location: "Medan" } },
    unpaidRes
  );
  assert.equal(unpaidRes.statusCode, 400);

  // Tandai lunas
  mockDb.store.bookings[0].payment_status = "paid";

  // 3. Barang fisik wajib memiliki dropoff_location (400)
  const noDropoffRes = createMockRes();
  await requestReturn(
    { params: { id: 77 }, user: { id: 10, role: "user" }, body: { return_condition: "good" } },
    noDropoffRes
  );
  assert.equal(noDropoffRes.statusCode, 400);

  // 4. Pengajuan pengembalian sukses -> booking_status = return_requested
  const okReturnRes = createMockRes();
  await requestReturn(
    {
      params: { id: 77 },
      user: { id: 10, role: "user" },
      body: {
        return_condition: "good",
        return_note: "Lensa, baterai, dan tas lengkap.",
        dropoff_location: "Jl. Dr. Mansyur No. 5",
      },
    },
    okReturnRes
  );
  assert.equal(okReturnRes.statusCode, 200);
  assert.equal(okReturnRes.body.booking.booking_status, "return_requested");
  assert.equal(okReturnRes.body.booking.dropoff_location, "Jl. Dr. Mansyur No. 5");

  // 5. Selama return_requested, item tetap terkunci untuk penyewa lain (409)
  const lockedCheck = await checkItemAvailability(mockDb, {
    vehicle_id: 7,
    start_date: "2099-09-10",
    end_date: "2099-09-12",
    today: "2099-09-01",
  });
  assert.equal(lockedCheck.available, false);
  assert.equal(lockedCheck.status, 409);

  // 6. Pengajuan ganda ditolak (400)
  const dupRes = createMockRes();
  await requestReturn(
    { params: { id: 77 }, user: { id: 10, role: "user" }, body: { dropoff_location: "Medan" } },
    dupRes
  );
  assert.equal(dupRes.statusCode, 400);

  // 7. User biasa ditolak mengubah status di endpoint admin (403)
  const nonAdminRes = createMockRes();
  await updateStatus(
    { params: { id: 77 }, user: { id: 10, role: "user" }, body: { booking_status: "completed" } },
    nonAdminRes
  );
  assert.equal(nonAdminRes.statusCode, 403);

  // 8. Admin tolak pengembalian -> kembali ke active, lalu verifikasi -> completed
  const rejectRes = createMockRes();
  await updateStatus(
    {
      params: { id: 77 },
      user: { id: 1, role: "admin" },
      body: { booking_status: "active", return_note: "Belum sampai di pos" },
    },
    rejectRes
  );
  assert.equal(rejectRes.statusCode, 200);
  assert.equal(rejectRes.body.booking.booking_status, "active");

  const confirmRes = createMockRes();
  await updateStatus(
    {
      params: { id: 77 },
      user: { id: 1, role: "admin" },
      body: {
        booking_status: "completed",
        return_condition: "good",
        return_note: "Dicek admin, kondisi mulus",
        damage_fee: 0,
      },
    },
    confirmRes
  );
  assert.equal(confirmRes.statusCode, 200);
  assert.equal(confirmRes.body.booking.booking_status, "completed");

  // 9. Setelah completed, item langsung tersedia kembali
  const unlockedCheck = await checkItemAvailability(mockDb, {
    vehicle_id: 7,
    start_date: "2099-09-10",
    end_date: "2099-09-12",
    today: "2099-09-01",
  });
  assert.equal(unlockedCheck.available, true);
  assert.equal(unlockedCheck.remainingStock, 1);
});

test("Fallback PGRST204 tetap menuntaskan pengajuan dan konfirmasi pengembalian meski kolom opsional belum ada di DB", async () => {
  const baseDb = createMockSupabase({
    game_accounts: [{ id: "ga-9", name: "Valorant Immortal", price_per_day: 50000 }],
    bookings: [
      {
        id: 88,
        user_id: 10,
        vehicle_id: null,
        game_account_id: "ga-9",
        booking_code: "BK-FALLBACK-88",
        start_date: "2099-10-01",
        end_date: "2099-10-02",
        total_price: 100000,
        pickup_location: "WA 081234",
        payment_status: "paid",
        booking_status: "booked",
      },
    ],
  });

  // Bungkus update agar menolak kolom opsional dengan PGRST204 persis seperti PostgREST Supabase
  const strictSchemaDb = {
    store: baseDb.store,
    from(tableName) {
      const table = baseDb.from(tableName);
      if (tableName !== "bookings") return table;
      const origUpdate = table.update.bind(table);
      table.update = (patch) => {
        const hasExtraCol = Object.keys(patch).some((key) =>
          ["return_condition", "return_note", "return_requested_at", "returned_at", "late_fee", "damage_fee"].includes(key)
        );
        if (hasExtraCol) {
          const errorResult = {
            data: null,
            error: {
              code: "PGRST204",
              message: "Could not find the 'return_condition' column of 'bookings' in the schema cache",
            },
          };
          const errChain = {
            eq: () => errChain,
            select: () => errChain,
            single: () => Promise.resolve(errorResult),
          };
          return errChain;
        }
        return origUpdate(patch);
      };
      return table;
    },
  };

  const requestReturn = requestReturnHandler(strictSchemaDb);
  const updateStatus = updateBookingStatusHandler(strictSchemaDb);

  const reqRes = createMockRes();
  await requestReturn(
    {
      params: { id: 88 },
      user: { id: 10, role: "user" },
      body: { return_condition: "good", return_note: "Sudah logout" },
    },
    reqRes
  );
  assert.equal(reqRes.statusCode, 200);
  assert.equal(reqRes.body.booking.booking_status, "return_requested");

  const doneRes = createMockRes();
  await updateStatus(
    {
      params: { id: 88 },
      user: { id: 1, role: "admin" },
      body: { booking_status: "completed", return_condition: "good" },
    },
    doneRes
  );
  assert.equal(doneRes.statusCode, 200);
  assert.equal(doneRes.body.booking.booking_status, "completed");
});

test("cancelMyBooking membatalkan pesanan pending dan membuka stok item kembali", async () => {
  const mockDb = createMockSupabase({
    vehicles: [{ id: 15, name: "Honda PCX 160", price_per_day: 130000 }],
    bookings: [
      {
        id: 91,
        user_id: 10,
        vehicle_id: 15,
        booking_code: "BK-CXL-91",
        start_date: "2099-11-10",
        end_date: "2099-11-11",
        total_price: 260000,
        payment_status: "pending",
        booking_status: "booked",
      },
    ],
  });

  const cancelBooking = cancelMyBookingHandler(mockDb);

  const otherRes = createMockRes();
  await cancelBooking({ params: { id: 91 }, user: { id: 99, role: "user" } }, otherRes);
  assert.equal(otherRes.statusCode, 403);

  const okRes = createMockRes();
  await cancelBooking({ params: { id: 91 }, user: { id: 10, role: "user" } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.booking.booking_status, "cancelled");
  assert.equal(okRes.body.booking.payment_status, "failed");

  const avail = await checkItemAvailability(mockDb, {
    vehicle_id: 15,
    start_date: "2099-11-10",
    end_date: "2099-11-11",
    today: "2099-11-01",
  });
  assert.equal(avail.available, true);
});
