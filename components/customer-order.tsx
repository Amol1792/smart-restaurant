"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Heart, Minus, Phone, Plus, ShoppingBag, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { STATUS_COLOR, STATUS_LABEL, type OrderStatus } from "@/lib/utils";
import type { MenuItem, Settings } from "@/lib/types";
import Brand from "@/components/brand";
import MenuList from "@/components/menu-list";

type MyOrder = {
  id: string;
  status: OrderStatus;
  created_at: string;
  items: { name: string; qty: number; status: "active" | "rejected" | "returned" }[];
};

const STEPS: { key: OrderStatus[]; label: string }[] = [
  { key: ["pending"], label: "Received" },
  { key: ["approved"], label: "Confirmed" },
  { key: ["preparing"], label: "Cooking" },
  { key: ["ready"], label: "On its way" },
  { key: ["served"], label: "Served" },
];

function Progress({ status }: { status: OrderStatus }) {
  if (status === "rejected") return null;
  const current = STEPS.findIndex((s) => s.key.includes(status));
  return (
    <div className="flex items-center gap-1 pt-1" aria-label={`Status: ${STATUS_LABEL[status]}`}>
      {STEPS.map((s, i) => (
        <div key={s.label} className="flex-1">
          <div className={`h-1.5 rounded-full ${i <= current ? "bg-orange-500" : "bg-stone-200"}`} />
          <p className={`mt-1 text-[10px] text-center ${i === current ? "font-semibold text-orange-600" : "text-stone-400"}`}>
            {s.label}
          </p>
        </div>
      ))}
    </div>
  );
}

function readSaved(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export default function CustomerOrder({
  table,
  token,
  menu,
  settings,
}: {
  table: number;
  token: string;
  menu: MenuItem[];
  settings: Settings;
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [sheet, setSheet] = useState(false);
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  // "ended" = the bill for this visit was paid. The phone must scan the QR again to order.
  const [ended, setEnded] = useState(false);
  const sidRef = useRef<string | null>(null); // which visit (table session) this phone belongs to
  const endedRef = useRef(false);
  const sidKey = `sr_sid_${table}`;

  // remember name/phone on this phone so re-orders need no typing
  useEffect(() => {
    // localStorage only exists in the browser, so it must be read after the first render
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(readSaved("sr_name"));
    setPhone(readSaved("sr_phone"));
    sidRef.current = readSaved(sidKey) || null;
  }, [sidKey]);

  const endVisit = useCallback(() => {
    endedRef.current = true;
    sidRef.current = null;
    try {
      localStorage.removeItem(sidKey); // next time this page opens (a new scan) it starts a fresh visit
    } catch {}
    // Remove the secret key from the address bar: a refresh now lands on "please scan the QR code".
    try {
      window.history.replaceState(null, "", `/t/${table}`);
    } catch {}
    setEnded(true);
    setOrders([]);
    setCart({});
    setSheet(false);
    setError(null);
  }, [sidKey, table]);

  const load = useCallback(async () => {
    if (endedRef.current) return;
    const { data, error } = await createClient().rpc("get_table_orders", {
      p_table: table,
      p_token: token,
      p_session: sidRef.current,
    });
    if (error) return setError(error.message);
    if (data.closed) return endVisit();
    if (data.session_id && data.session_id !== sidRef.current) {
      sidRef.current = data.session_id;
      try {
        localStorage.setItem(sidKey, data.session_id);
      } catch {}
    }
    setOrders(data.orders ?? []);
  }, [table, token, sidKey, endVisit]);

  usePolling(load, 5000);

  const lines = menu.filter((m) => cart[m.id] > 0);
  const count = lines.reduce((a, m) => a + cart[m.id], 0);

  const setQty = (id: string, delta: number) =>
    setCart((c) => {
      const next = Math.max(0, Math.min(20, (c[id] ?? 0) + delta));
      const copy = { ...c };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });

  async function placeOrder() {
    setPlacing(true);
    setError(null);
    const { error } = await createClient().rpc("place_order", {
      p_table: table,
      p_token: token,
      p_items: lines.map((m) => ({ id: m.id, qty: cart[m.id] })),
      p_note: note,
      p_phone: phone,
      p_name: name,
      p_session: sidRef.current,
    });
    setPlacing(false);
    if (error) {
      if (error.message.includes("VISIT_ENDED")) return endVisit();
      return setError(error.message);
    }
    try {
      localStorage.setItem("sr_name", name);
      localStorage.setItem("sr_phone", phone);
    } catch {}
    setCart({});
    setNote("");
    setSheet(false);
    setFlash("Order sent! We'll confirm it in a moment.");
    setTimeout(() => setFlash(null), 6000);
    load();
  }

  if (ended) {
    return (
      <main className="max-w-xl mx-auto min-h-screen">
        <header className="bg-white border-b px-4 py-3">
          <Brand settings={settings} />
        </header>
        <div className="p-8 text-center space-y-4">
          <div className="mx-auto h-16 w-16 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center">
            <Heart className="h-8 w-8" />
          </div>
          <h1 className="font-serif text-3xl font-bold">Thank you for visiting!</h1>
          <p className="text-stone-600">
            We hope you enjoyed your meal at {settings.restaurant_name}. Visit again soon 🙏
          </p>
          <p className="text-sm text-stone-500 rounded-xl bg-stone-100 p-3">
            Want to order something else? Please scan the QR code on your table again.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-xl mx-auto pb-32 min-h-screen">
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b px-4 py-3 flex items-center justify-between gap-3">
        <Brand settings={settings} />
        <span className="shrink-0 rounded-full bg-orange-100 text-orange-700 text-sm font-semibold px-3 py-1">
          Table {table}
        </span>
      </header>

      {flash && (
        <p className="m-4 rounded-xl bg-emerald-50 text-emerald-800 text-sm p-3 flex items-center gap-2">
          <Check className="h-4 w-4" /> {flash}
        </p>
      )}
      {error && <p className="m-4 rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      {orders.length > 0 && (
        <section className="p-4 space-y-3">
          <h2 className="font-serif text-xl font-bold">Your orders</h2>
          {orders.map((o) => (
            <div key={o.id} className="bg-white border rounded-2xl p-3 space-y-2 shadow-sm">
              <div className="flex justify-between items-center">
                <span className="text-xs text-stone-400">
                  {new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className={`text-xs rounded-full px-2 py-1 ${STATUS_COLOR[o.status]}`}>{STATUS_LABEL[o.status]}</span>
              </div>
              <ul className="text-sm space-y-0.5">
                {o.items.map((it, i) => (
                  <li key={i} className={it.status !== "active" ? "text-stone-400 line-through" : ""}>
                    {it.qty} × {it.name}
                    {it.status === "rejected" && <span className="no-underline ml-2 text-xs font-semibold text-red-600">Item removed</span>}
                    {it.status === "returned" && <span className="no-underline ml-2 text-xs font-semibold text-red-600">Item removed</span>}
                  </li>
                ))}
              </ul>
              <Progress status={o.status} />
            </div>
          ))}
        </section>
      )}

      <MenuList menu={menu} qty={cart} onQty={setQty} />

      {count > 0 && !sheet && (
        <div className="fixed bottom-0 inset-x-0 p-4 bg-gradient-to-t from-white via-white to-transparent">
          <button
            onClick={() => setSheet(true)}
            className="max-w-xl mx-auto w-full rounded-2xl bg-orange-500 text-white py-3.5 font-semibold flex items-center justify-center gap-2 shadow-lg"
          >
            <ShoppingBag className="h-5 w-5" /> Review order · {count} item{count > 1 ? "s" : ""}
          </button>
        </div>
      )}

      {sheet && (
        <div className="fixed inset-0 z-20 bg-black/40 flex items-end" onClick={() => setSheet(false)}>
          <div className="w-full max-w-xl mx-auto bg-white rounded-t-3xl p-5 space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold">Your selection</h2>
              <button onClick={() => setSheet(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>

            <ul className="divide-y">
              {lines.map((m) => (
                <li key={m.id} className="py-2 flex items-center justify-between gap-3">
                  <span className="font-medium">{m.name}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setQty(m.id, -1)} className="h-7 w-7 rounded-full border flex items-center justify-center" aria-label="Less"><Minus className="h-3.5 w-3.5" /></button>
                    <span className="w-5 text-center font-semibold">{cart[m.id]}</span>
                    <button onClick={() => setQty(m.id, 1)} className="h-7 w-7 rounded-full bg-orange-500 text-white flex items-center justify-center" aria-label="More"><Plus className="h-3.5 w-3.5" /></button>
                  </div>
                </li>
              ))}
            </ul>

            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="Anything we should know? (less spicy, no onion…)"
              className="w-full rounded-xl border px-3 py-2.5 text-sm"
            />

            <div className="rounded-2xl bg-orange-50 border border-orange-100 p-3 space-y-2">
              <p className="text-sm font-medium flex items-center gap-2">
                <Phone className="h-4 w-4 text-orange-600" /> Get a thank-you note on WhatsApp <span className="text-stone-400 font-normal">(optional)</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" className="rounded-xl border bg-white px-3 py-2.5 text-sm" />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile number" inputMode="tel" autoComplete="tel" className="rounded-xl border bg-white px-3 py-2.5 text-sm" />
              </div>
              <p className="text-[11px] text-stone-500">Only used by {settings.restaurant_name} to say thanks. Never shared. You can skip this.</p>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              onClick={placeOrder}
              disabled={placing}
              className="w-full rounded-2xl bg-orange-500 text-white py-3.5 font-semibold disabled:opacity-60"
            >
              {placing ? "Sending…" : "Place order"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
