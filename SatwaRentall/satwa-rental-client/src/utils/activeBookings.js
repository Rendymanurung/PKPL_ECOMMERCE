export async function fetchActiveBookings(apiBase, signal) {
  try {
    const base = (apiBase || "http://localhost:5000").replace(/\/$/, "");
    const res = await fetch(`${base}/api/bookings/active`, { signal });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (err?.name !== "AbortError") {
      console.warn("Gagal memuat daftar booking aktif:", err);
    }
    return [];
  }
}

export function findActiveBookingForItem(activeBookings, itemType, itemId) {
  if (!Array.isArray(activeBookings) || itemId == null) return null;
  const targetId = String(itemId);

  return (
    activeBookings.find((booking) => {
      if (!booking) return false;
      if (itemType === "vehicle") {
        const bookedId = booking.vehicle_id ?? booking.vehicle?.id;
        return bookedId != null && String(bookedId) === targetId;
      }
      if (itemType === "game_account") {
        const bookedId = booking.game_account_id ?? booking.game_account?.id;
        return bookedId != null && String(bookedId) === targetId;
      }
      return false;
    }) || null
  );
}
