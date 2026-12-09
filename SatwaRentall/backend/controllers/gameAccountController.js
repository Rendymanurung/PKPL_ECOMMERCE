import supabase from "../config/supabase.js";

// ===============================
// GET ALL GAME ACCOUNTS
// ===============================
export async function getGameAccounts(req, res) {
  const { data, error } = await supabase.from("game_accounts").select("*");

  if (error) return res.status(500).json({ msg: error.message });

  res.json(data);
}

// ===============================
// GET GAME ACCOUNT BY ID
// ===============================
export async function getGameAccountById(req, res) {
  const { id } = req.params;

  const { data, error } = await supabase
    .from("game_accounts")
    .select("*")
    .eq("id", id)
    .single();

  if (error) return res.status(404).json({ msg: "Game account not found" });

  res.json(data);
}

// ===============================
// CREATE GAME ACCOUNT (admin only)
// ===============================
export async function createGameAccount(req, res) {
  const { name, game, price_per_day, image_url, description, specification, images } = req.body || {};
  const numericPrice = Number(price_per_day);
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof game !== "string" ||
    !game.trim() ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0
  ) {
    return res.status(400).json({ msg: "Nama akun, nama game, dan harga per hari lebih dari 0 wajib diisi." });
  }

  const { data, error } = await supabase
    .from("game_accounts")
    .insert([
      {
        name: name.trim(),
        game: game.trim(),
        price_per_day: numericPrice,
        image_url,
        description,
        specification: specification || [],
        images: images || []
      }
    ])
    .select();

  if (error) return res.status(500).json({ msg: error.message });

  res.json({ msg: "Game account created", data });
}

// ===============================
// UPDATE GAME ACCOUNT (admin only)
// ===============================
export async function updateGameAccount(req, res) {
  const { id } = req.params;
  const { name, game, price_per_day, image_url, description, specification, images } = req.body || {};
  const numericPrice = Number(price_per_day);
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof game !== "string" ||
    !game.trim() ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0
  ) {
    return res.status(400).json({ msg: "Nama akun, nama game, dan harga per hari lebih dari 0 wajib diisi." });
  }

  const { error } = await supabase
    .from("game_accounts")
    .update({
      name: name.trim(),
      game: game.trim(),
      price_per_day: numericPrice,
      image_url,
      description,
      specification: specification || [],
      images: images || [],
      updated_at: new Date().toISOString()
    })
    .eq("id", id);

  if (error) return res.status(500).json({ msg: error.message });

  res.json({ msg: "Game account updated" });
}

// ===============================
// DELETE GAME ACCOUNT (admin only)
// ===============================
export async function deleteGameAccount(req, res) {
  const { id } = req.params;

  const { error } = await supabase
    .from("game_accounts")
    .delete()
    .eq("id", id);

  if (error) return res.status(500).json({ msg: error.message });

  res.json({ msg: "Game account deleted" });
}
