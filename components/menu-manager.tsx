"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { money } from "@/lib/utils";

type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  available: boolean;
};

export default function MenuManager() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "", price: "", category: "Main" });

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("menu_items")
      .select("id,name,description,price,category,available")
      .order("category")
      .order("sort_order")
      .order("name");
    if (error) setError(error.message);
    else setItems(data as MenuItem[]);
  }, []);

  usePolling(load, 15000);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await createClient().from("menu_items").insert({
      name: form.name.trim(),
      description: form.description.trim() || null,
      price: Number(form.price),
      category: form.category.trim() || "Main",
    });
    if (error) return setError(error.message);
    setForm({ name: "", description: "", price: "", category: form.category });
    setError(null);
    load();
  }

  async function update(id: string, patch: Partial<MenuItem>) {
    const { error } = await createClient().from("menu_items").update(patch).eq("id", id);
    if (error) setError(error.message);
    load();
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Delete "${name}"? Past orders keep their record.`)) return;
    const { error } = await createClient().from("menu_items").delete().eq("id", id);
    if (error) setError(error.message);
    load();
  }

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">Menu</h1>
      {error && <p className="rounded bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      <form onSubmit={add} className="bg-white border rounded-2xl p-4 grid gap-3 sm:grid-cols-5">
        <input required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sm:col-span-2 rounded-lg border px-3 py-2" />
        <input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-lg border px-3 py-2" />
        <input required type="number" min="0" step="0.01" placeholder="Price" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="rounded-lg border px-3 py-2" />
        <button className="rounded-lg bg-orange-500 text-white font-medium">Add item</button>
        <input placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-5 rounded-lg border px-3 py-2" />
      </form>

      <div className="bg-white border rounded-2xl divide-y">
        {items.map((it) => (
          <div key={it.id} className="p-3 flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-[160px]">
              <p className="font-medium">{it.name}</p>
              <p className="text-xs text-stone-500">{it.category}</p>
            </div>
            <input
              key={it.price}
              type="number"
              min="0"
              step="0.01"
              defaultValue={it.price}
              onBlur={(e) => Number(e.target.value) !== Number(it.price) && update(it.id, { price: Number(e.target.value) })}
              className="w-24 rounded-lg border px-2 py-1 text-right"
              aria-label={`Price for ${it.name} (currently ${money(it.price)})`}
            />
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={it.available} onChange={(e) => update(it.id, { available: e.target.checked })} />
              Available
            </label>
            <button onClick={() => remove(it.id, it.name)} className="text-sm text-red-600 hover:underline">
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
