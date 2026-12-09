import supabase from "../config/supabase.js";

// ===============================
// GET ALL VEHICLES
// ===============================
export async function getVehicles(req, res) {
  const { data, error } = await supabase.from("vehicles").select("*");

  if (error) return res.status(500).json({ msg: error.message });

  res.json(data);
}

// ===============================
// GET VEHICLE BY ID
// ===============================
export async function getVehicleById(req, res) {
  const { id } = req.params;

  const { data, error } = await supabase
    .from("vehicles")
    .select("*")
    .eq("id", id)
    .single();

  if (error) return res.status(404).json({ msg: "Vehicle not found" });

  res.json(data);
}

// ===============================
// CREATE VEHICLE  (✔ includes specification)
// ===============================
export async function createVehicle(req, res) {
  const { name, type, price_per_day, image_url, specification, images } = req.body || {};
  const numericPrice = Number(price_per_day);
  if (typeof name !== "string" || !name.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ msg: "Nama barang dan harga per hari lebih dari 0 wajib diisi." });
  }

  const { data, error } = await supabase
    .from("vehicles")
    .insert([
      {
        name: name.trim(),
        type: typeof type === "string" ? type.trim() : type,
        price_per_day: numericPrice,
        image_url,
        specification: specification || [],
        images: images || []
      }
    ])
    .select();

  if (error) return res.status(500).json({ msg: error.message });

  res.json({ msg: "Vehicle created", data });
}

// ===============================
// UPDATE VEHICLE (✔ includes specification)
// ===============================
export async function updateVehicle(req, res) {
  const { id } = req.params;
  const { name, type, price_per_day, image_url, specification, images } = req.body || {};
  const numericPrice = Number(price_per_day);
  if (typeof name !== "string" || !name.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ msg: "Nama barang dan harga per hari lebih dari 0 wajib diisi." });
  }

  const { error } = await supabase
    .from("vehicles")
    .update({
      name: name.trim(),
      type: typeof type === "string" ? type.trim() : type,
      price_per_day: numericPrice,
      image_url,
      specification: specification || [],
      images: images || []
    })
    .eq("id", id);

  if (error) return res.status(500).json({ msg: error.message });

  res.json({ msg: "Vehicle updated" });
}

// ===============================
// DELETE VEHICLE
// ===============================
export async function deleteVehicle(req, res) {
  const { id } = req.params;

  const { error } = await supabase
    .from("vehicles")
    .delete()
    .eq("id", id);

  if (error) return res.status(500).json({ msg: error.message });

  res.json({ msg: "Vehicle deleted" });
}
