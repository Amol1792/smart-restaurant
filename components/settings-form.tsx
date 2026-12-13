"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { uploadImage } from "@/lib/image";
import type { Settings } from "@/lib/types";
import Brand from "@/components/brand";

export default function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [s, setS] = useState<Settings>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  async function logo(file: File | undefined) {
    if (!file) return;
    try {
      setBusy(true);
      set("logo_url", await uploadImage(file, "logo"));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    const { error } = await createClient()
      .from("settings")
      .upsert({
        id: 1,
        restaurant_name: s.restaurant_name.trim() || "Smart Restaurant",
        tagline: s.tagline?.trim() || null,
        logo_url: s.logo_url,
        address: s.address?.trim() || null,
        phone: s.phone?.trim() || null,
        tax_percent: Number(s.tax_percent) || 0,
        thank_you_template: s.thank_you_template,
      });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: "Saved." });
    router.refresh();
  }

  const input = "w-full rounded-lg border px-3 py-2 text-sm bg-white";

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <h1 className="font-serif text-2xl font-bold">Restaurant settings</h1>
      <div className="bg-white border rounded-2xl p-4">
        <p className="text-xs text-stone-500 mb-2">Preview</p>
        <Brand settings={s} size="lg" />
      </div>
      <div className="bg-white border rounded-2xl p-4 space-y-3">
        <label className="block text-sm">Restaurant name
          <input className={input} value={s.restaurant_name} onChange={(e) => set("restaurant_name", e.target.value)} />
        </label>
        <label className="block text-sm">Tagline (optional)
          <input className={input} value={s.tagline ?? ""} onChange={(e) => set("tagline", e.target.value)} placeholder="Fresh food, served with love" />
        </label>
        <label className="block text-sm">Logo
          <input type="file" accept="image/*" className="block mt-1 text-sm" onChange={(e) => logo(e.target.files?.[0])} />
        </label>
        {s.logo_url && (
          <button onClick={() => set("logo_url", null)} className="text-xs text-red-600 underline">Remove logo</button>
        )}
        <label className="block text-sm">Address (printed on bill)
          <input className={input} value={s.address ?? ""} onChange={(e) => set("address", e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Phone (printed on bill)
            <input className={input} value={s.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
          </label>
          <label className="block text-sm">Tax / GST %
            <input className={input} type="number" min={0} max={50} step="0.5" value={s.tax_percent} onChange={(e) => set("tax_percent", Number(e.target.value))} />
          </label>
        </div>
        <label className="block text-sm">Thank-you message
          <textarea className={input} rows={3} value={s.thank_you_template} onChange={(e) => set("thank_you_template", e.target.value)} />
          <span className="text-xs text-stone-500">You can use {"{restaurant}"}, {"{name}"} and {"{amount}"}.</span>
        </label>
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
        <button onClick={save} disabled={busy} className="rounded-xl bg-orange-500 text-white px-5 py-2.5 font-semibold disabled:opacity-50">
          {busy ? "Please wait…" : "Save settings"}
        </button>
      </div>
    </div>
  );
}
