export const RETURN_CONDITION_OPTIONS = [
  { value: "good", label: "Baik & Lengkap" },
  { value: "minor_issue", label: "Ada Kekurangan / Kendala Ringan" },
  { value: "damaged", label: "Rusak / Masalah Serius" },
];

export function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
}

export function formatBookingDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getReturnConditionLabel(condition) {
  return (
    RETURN_CONDITION_OPTIONS.find((item) => item.value === condition)?.label ||
    condition ||
    "—"
  );
}

export function getBookingStatusMeta(status) {
  const normalized = String(status || "booked").toLowerCase();
  switch (normalized) {
    case "active":
      return {
        label: "Sedang Disewa",
        badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
        adminBadgeClass: "bg-sky-500/20 text-sky-300",
      };
    case "return_requested":
      return {
        label: "Pengajuan Pengembalian",
        badgeClass: "border-orange-500/40 bg-orange-500/15 text-orange-300",
        adminBadgeClass: "bg-orange-500/20 text-orange-300",
      };
    case "completed":
      return {
        label: "Selesai / Dikembalikan",
        badgeClass: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
        adminBadgeClass: "bg-emerald-500/20 text-emerald-300",
      };
    case "cancelled":
    case "canceled":
    case "expired":
      return {
        label: normalized === "expired" ? "Kedaluwarsa" : "Dibatalkan",
        badgeClass: "border-red-500/35 bg-red-500/15 text-red-300",
        adminBadgeClass: "bg-red-500/20 text-red-400",
      };
    default:
      return {
        label: "Terjadwal",
        badgeClass: "border-amber-500/35 bg-amber-500/15 text-amber-300",
        adminBadgeClass: "bg-amber-500/20 text-amber-300",
      };
  }
}

export function getPaymentStatusMeta(status) {
  const normalized = String(status || "pending").toLowerCase();
  if (normalized === "paid" || normalized === "completed") {
    return {
      label: "Lunas",
      badgeClass: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
      adminBadgeClass: "bg-emerald-500/20 text-emerald-300",
    };
  }
  if (normalized === "failed") {
    return {
      label: "Gagal / Batal",
      badgeClass: "border-red-500/35 bg-red-500/15 text-red-300",
      adminBadgeClass: "bg-red-500/20 text-red-400",
    };
  }
  return {
    label: "Menunggu Pembayaran",
    badgeClass: "border-amber-500/35 bg-amber-500/15 text-amber-300",
    adminBadgeClass: "bg-amber-500/20 text-amber-300",
  };
}
