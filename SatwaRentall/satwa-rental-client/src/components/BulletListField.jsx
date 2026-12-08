import React from "react";
import { Plus, Trash2 } from "lucide-react";

export default function BulletListField({
  label,
  helperText,
  items = [],
  onChange,
  draft = "",
  onDraftChange,
  placeholder = "Ketik poin baru...",
  addButtonLabel = "Tambah",
  accent = "amber",
  isImageList = false
}) {
  const accentStyles =
    accent === "orange"
      ? {
          ring: "focus:ring-orange-500",
          button: "bg-orange-600 hover:bg-orange-500 text-white",
          bullet: "bg-orange-500",
          badge: "bg-orange-500/15 text-orange-400 border-orange-500/30"
        }
      : {
          ring: "focus:ring-amber-500",
          button: "bg-amber-600 hover:bg-amber-500 text-stone-950",
          bullet: "bg-amber-500",
          badge: "bg-amber-500/15 text-amber-400 border-amber-500/30"
        };

  const handleAdd = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    onDraftChange("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAdd();
    }
  };

  const handleUpdateItem = (index, value) => {
    const next = items.map((item, i) => (i === index ? value : item));
    onChange(next);
  };

  const handleRemoveItem = (index) => {
    onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-stone-300">{label}</label>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${accentStyles.badge}`}
        >
          {items.length} item
        </span>
      </div>

      {helperText && <p className="text-xs text-stone-400">{helperText}</p>}

      {/* Input + Add Button */}
      <div className="flex gap-2">
        <input
          type={isImageList ? "url" : "text"}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`flex-1 rounded-xl border border-stone-700 bg-stone-900 px-4 py-2.5 text-sm text-stone-200 outline-none focus:ring-2 ${accentStyles.ring}`}
        />
        <button
          type="button"
          onClick={handleAdd}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition ${accentStyles.button}`}
        >
          <Plus className="h-4 w-4" />
          <span>{addButtonLabel}</span>
        </button>
      </div>

      {/* Bullet List */}
      {items.length > 0 ? (
        <ul className="space-y-2 rounded-xl border border-stone-700/80 bg-stone-900/60 p-3">
          {items.map((item, index) => (
            <li
              key={`${index}-${isImageList ? "img" : "spec"}`}
              className="flex items-center gap-3 rounded-lg border border-stone-700/60 bg-stone-800/80 px-3 py-2"
            >
              {isImageList ? (
                <img
                  src={item}
                  alt={`Foto ${index + 1}`}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="h-9 w-12 shrink-0 rounded-md border border-stone-700 object-cover bg-stone-900"
                />
              ) : (
                <span className={`h-2 w-2 shrink-0 rounded-full ${accentStyles.bullet}`} />
              )}

              <input
                type="text"
                value={item}
                onChange={(e) => handleUpdateItem(index, e.target.value)}
                className="flex-1 bg-transparent text-sm text-stone-200 outline-none focus:text-white"
              />

              <button
                type="button"
                onClick={() => handleRemoveItem(index)}
                title="Hapus poin"
                className="rounded-lg p-1.5 text-stone-400 transition hover:bg-red-500/20 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed border-stone-700 bg-stone-900/40 px-4 py-3 text-center text-xs text-stone-500">
          Belum ada poin. Ketik di kolom atas lalu klik <strong>+ {addButtonLabel}</strong>.
        </div>
      )}
    </div>
  );
}
