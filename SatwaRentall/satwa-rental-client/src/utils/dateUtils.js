const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
});

const DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

/**
 * Mengembalikan tanggal hari ini dalam format YYYY-MM-DD sesuai zona waktu lokal.
 */
export function getToday() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  return new Date(today.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Mengurai string YYYY-MM-DD menjadi objek Date lokal, atau null jika tidak valid.
 */
export function parseIsoDate(isoDate) {
  if (typeof isoDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Membentuk string YYYY-MM-DD dari tahun, indeks bulan (0-11), dan tanggal.
 */
export function toIsoDate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

/**
 * Memformat YYYY-MM-DD menjadi teks tanggal Indonesia yang mudah dibaca.
 */
export function formatDisplayDate(isoDate) {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return "";
  return DISPLAY_DATE_FORMATTER.format(parsed);
}

/**
 * Memformat judul bulan dan tahun pada header kalender.
 */
export function formatMonthYear(year, monthIndex) {
  return MONTH_YEAR_FORMATTER.format(new Date(year, monthIndex, 1));
}

/**
 * Menambahkan sejumlah hari ke string YYYY-MM-DD dan mengembalikan YYYY-MM-DD.
 */
export function addDays(isoDate, daysToAdd) {
  const parsed = parseIsoDate(isoDate);
  if (!parsed || !Number.isFinite(Number(daysToAdd))) return "";
  const next = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate() + Number(daysToAdd));
  return toIsoDate(next.getFullYear(), next.getMonth(), next.getDate());
}

/**
 * Menghitung durasi sewa inklusif (dalam hari) antara startDate dan endDate.
 */
export function countRentalDays(startDate, endDate) {
  if (!startDate || !endDate || endDate < startDate) return 0;
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) return 0;
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.floor((utcEnd - utcStart) / 86400000) + 1;
}
