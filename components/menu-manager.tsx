"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { uploadImage } from "@/lib/image";
import { money } from "@/lib/utils";
import type { MenuItem } from "@/lib/types";
import FoodImage from "@/components/food-image";

type Draft = { id?: string; name: string; description: string; category: string; price: string; image_url: string | null };
const EMPTY: Draft = { name: "", description: "", category: "Main", price: "", image_url: null };

export default function MenuManager() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("menu_items")
      .select("id,name,description,price,category,image_url,available")
      .order("category")
      .order("sort_order")
      .order("name");
    if (error) setError(error.message);
    else setItems(data as MenuItem[]);
  }, []);
  usePolling(load, 15000);

  async function pick(file: File | undefined) {
    if (!file || !draft) return;
    try {
      setBusy(true);
      const url = await uploadImage(file, "items");
      setDraft((d) => (d ? { ...d, image_url: url } : d));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    const price = Number(draft.price);
    if (!draft.name.trim() || !Number.isFinite(price) || price < 0) return setError("Enter a name and a valid price");
    setBusy(true);
    const row = {
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      category: draft.category.trim() || "Main",
      price,
      image_url: draft.image_url,
    };
    const q = createClient().from("menu_items");
    const { error } = draft.id ? await q.update(row).eq("id", draft.id) : await q.insert(row);
    setBusy(false);
    if (error) return setError(error.message);
    setError(null);
    setDraft(null);
    await load();
  }

  async function toggle(m: MenuItem) {
    const { error } = await createClient().from("menu_items").update({ available: !m.available }).eq("id", m.id);
    setError(error?.message ?? null);
    await load();
  }

  async function remove(m: MenuItem) {
    if (!confirm(`Delete "${m.name}"? Old bills keep their record. (Use Hide if you only want it off the menu for now.)`)) return;
    const { error } = await createClient().from("menu_items").delete().eq("id", m.id);
    setError(error?.message ?? null);
    await load();
  }

  const categories = [...new Set(items.map((i) => i.category))];
  const input = "w-full rounded-lg border px-3 py-2 text-sm bg-white";

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl font-bold">Menu</h1>
        <button onClick={() => setDraft({ ...EMPTY })} className="rounded-xl bg-orange-500 text-white px-4 py-2 text-sm font-medium">+ Add item</button>
      </div>
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      {draft && (
        <section className="bg-white border rounded-2xl p-4 space-y-3">
          <h2 className="font-semibold">{draft.id ? "Edit item" : "New item"}</h2>
          <div className="flex gap-4 flex-wrap">
            <div className="space-y-2">
              <FoodImage src={draft.image_url} alt={draft.name} className="h-28 w-28 rounded-xl" />
              <input type="file" accept="image/*" className="block text-xs w-28" onChange={(e) => pick(e.target.files?.[0])} />
              <p className="text-[11px] text-stone-500 w-28">Any size is fine. It is cropped to a square automatically.</p>
              {draft.image_url && (
                <button onClick={() => setDraft({ ...draft, image_url: null })} className="text-xs text-red-600 underline">Remove picture</button>
              )}
            </div>
            <div className="flex-1 min-w-[220px] space-y-2">
              <input className={input} placeholder="Item name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <input className={input} placeholder="Short description (optional)" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <input className={input} list="cats" placeholder="Category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
                <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                <input className={input} type="number" min={0} step="0.5" placeholder="Price ₹" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={save} disabled={busy} className="rounded-xl bg-orange-500 text-white px-5 py-2 font-medium disabled:opacity-50">{busy ? "Please wait…" : "Save"}</button>
            <button onClick={() => setDraft(null)} className="rounded-xl border px-5 py-2">Cancel</button>
          </div>
        </section>
      )}

      {categories.map((c) => (
        <section key={c} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">{c}</h2>
          {items.filter((i) => i.category === c).map((m) => (
            <div key={m.id} className={`bg-white border rounded-xl p-3 flex items-center gap-3 ${m.available ? "" : "opacity-60"}`}>
              <FoodImage src={m.image_url} alt={m.name} className="h-16 w-16 rounded-lg shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{m.name}</p>
                <p className="text-sm text-stone-500">{money(Number(m.price))}{!m.available && " · Hidden"}</p>
              </div>
              <div className="flex gap-1 text-sm">
                <button onClick={() => setDraft({ id: m.id, name: m.name, description: m.description ?? "", category: m.category, price: String(m.price), image_url: m.image_url })} className="rounded-lg border px-2.5 py-1 hover:bg-stone-50">Edit</button>
                <button onClick={() => toggle(m)} className="rounded-lg border px-2.5 py-1 hover:bg-stone-50">{m.available ? "Hide" : "Show"}</button>
                <button onClick={() => remove(m)} className="rounded-lg border border-red-200 text-red-700 px-2.5 py-1 hover:bg-red-50">Delete</button>
              </div>
            </div>
          ))}
        </section>
      ))}
      {items.length === 0 && !error && <p className="text-stone-500 text-sm">No items yet — click “Add item”.</p>}
    </div>
  );
}
