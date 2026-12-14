"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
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
  const [error, setError] = useState<string | null>(null); // page-level error
  const [formError, setFormError] = useState<string | null>(null); // error shown inside the pop-up
  const [highlight, setHighlight] = useState<string | null>(null);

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

  // Esc closes the pop-up; the page behind it does not scroll while it is open
  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && setDraft(null);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [draft, busy]);

  function openDraft(d: Draft) {
    setFormError(null);
    setDraft(d);
  }

  async function pick(file: File | undefined) {
    if (!file || !draft) return;
    try {
      setBusy(true);
      const url = await uploadImage(file, "items");
      setDraft((d) => (d ? { ...d, image_url: url } : d));
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    const price = Number(draft.price);
    if (!draft.name.trim() || draft.price === "" || !Number.isFinite(price) || price < 0) {
      return setFormError("Enter a name and a valid price");
    }
    setBusy(true);
    const row = {
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      category: draft.category.trim() || "Main",
      price,
      image_url: draft.image_url,
    };
    const q = createClient().from("menu_items");
    let savedId = draft.id;
    let err: string | undefined;
    if (draft.id) {
      err = (await q.update(row).eq("id", draft.id)).error?.message;
    } else {
      const r = await q.insert(row).select("id").single();
      err = r.error?.message;
      savedId = r.data?.id;
    }
    setBusy(false);
    if (err) return setFormError(err);

    setDraft(null);
    setError(null);
    await load();
    // show the item that was just saved: scroll to it and flash it
    if (savedId) {
      setHighlight(savedId);
      setTimeout(() => document.getElementById(`item-${savedId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
      setTimeout(() => setHighlight(null), 3500);
    }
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
        <button onClick={() => openDraft({ ...EMPTY })} className="rounded-xl bg-orange-500 text-white px-4 py-2 text-sm font-medium">+ Add item</button>
      </div>
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      {categories.map((c) => (
        <section key={c} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">{c}</h2>
          {items.filter((i) => i.category === c).map((m) => (
            <div
              key={m.id}
              id={`item-${m.id}`}
              className={`bg-white border rounded-xl p-3 flex items-center gap-3 transition-shadow ${m.available ? "" : "opacity-60"} ${highlight === m.id ? "ring-2 ring-orange-400 shadow-lg" : ""}`}
            >
              <FoodImage src={m.image_url} alt={m.name} className="h-16 w-16 rounded-lg shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{m.name}</p>
                <p className="text-sm text-stone-500">{money(Number(m.price))}{!m.available && " · Hidden"}</p>
              </div>
              <div className="flex gap-1 text-sm">
                <button onClick={() => openDraft({ id: m.id, name: m.name, description: m.description ?? "", category: m.category, price: String(m.price), image_url: m.image_url })} className="rounded-lg border px-2.5 py-1 hover:bg-stone-50">Edit</button>
                <button onClick={() => toggle(m)} className="rounded-lg border px-2.5 py-1 hover:bg-stone-50">{m.available ? "Hide" : "Show"}</button>
                <button onClick={() => remove(m)} className="rounded-lg border border-red-200 text-red-700 px-2.5 py-1 hover:bg-red-50">Delete</button>
              </div>
            </div>
          ))}
        </section>
      ))}
      {items.length === 0 && !error && <p className="text-stone-500 text-sm">No items yet — click “Add item”.</p>}

      {draft && (
        <div className="fixed inset-0 z-30 bg-black/50 flex items-center justify-center p-4" onClick={() => !busy && setDraft(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={draft.id ? "Edit item" : "New item"}
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white rounded-t-2xl">
              <h2 className="font-serif text-xl font-bold">{draft.id ? "Edit item" : "New item"}</h2>
              <button onClick={() => setDraft(null)} disabled={busy} aria-label="Close" className="p-1 rounded hover:bg-stone-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="flex gap-4 items-start">
                <div className="space-y-2 shrink-0">
                  <FoodImage src={draft.image_url} alt={draft.name} className="h-28 w-28 rounded-xl" />
                  <label className="block text-xs text-center rounded-lg border px-2 py-1.5 cursor-pointer hover:bg-stone-50">
                    {draft.image_url ? "Change picture" : "Add picture"}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
                  </label>
                  {draft.image_url && (
                    <button onClick={() => setDraft({ ...draft, image_url: null })} className="block mx-auto text-xs text-red-600 underline">Remove picture</button>
                  )}
                </div>
                <div className="flex-1 space-y-2 min-w-0">
                  <label className="block text-xs text-stone-500">Name
                    <input className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  </label>
                  <label className="block text-xs text-stone-500">Description (optional)
                    <input className={input} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs text-stone-500">Category
                  <input className={input} list="cats" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
                  <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                </label>
                <label className="block text-xs text-stone-500">Price (₹)
                  <input className={input} type="number" min={0} step="0.5" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
                </label>
              </div>
              <p className="text-[11px] text-stone-500">Pictures of any size are fine. They are cropped to a square automatically.</p>
              {formError && <p className="rounded-lg bg-red-50 text-red-700 text-sm p-2.5">{formError}</p>}
            </div>

            <div className="flex gap-2 p-4 border-t sticky bottom-0 bg-white rounded-b-2xl">
              <button onClick={save} disabled={busy} className="flex-1 rounded-xl bg-orange-500 text-white py-2.5 font-semibold disabled:opacity-60">
                {busy ? "Please wait…" : "Save"}
              </button>
              <button onClick={() => setDraft(null)} disabled={busy} className="flex-1 rounded-xl border py-2.5 font-medium disabled:opacity-60">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
