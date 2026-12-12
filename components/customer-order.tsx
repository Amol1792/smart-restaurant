"use client";

import { useCallback, useMemo, useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { STATUS_COLOR, STATUS_LABEL, money, type OrderStatus } from "@/lib/utils";

type MenuItem = { id: string; name: string; description: string | null; price: number; category: string };
type MyOrder = {
  id: string;
  status: OrderStatus;
  note: string | null;
  created_at: string;
  items: { name: string; price: number; qty: number }[];
};

export default function CustomerOrder({ table, token, menu }: { table: number; token: string; menu: MenuItem[] }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("get_table_orders", { p_table: table, p_token: token });
    if (error) return setError(error.message);
    setOrders(data.orders ?? []);
    setTotal(Number(data.total ?? 0));
  }, [table, token]);

  usePolling(load, 5000);

  const categories = useMemo(() => Array.from(new Set(menu.map((m) => m.category))), [menu]);
  const cartLines = menu.filter((m) => cart[m.id] > 0);
  const cartCount = cartLines.reduce((a, m) => a + cart[m.id], 0);
  const cartTotal = cartLines.reduce((a, m) => a + cart[m.id] * Number(m.price), 0);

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
    const items = cartLines.map((m) => ({ id: m.id, qty: cart[m.id] }));
    const { error } = await createClient().rpc("place_order", {
      p_table: table,
      p_token: token,
      p_items: items,
      p_note: note,
    });
    setPlacing(false);
    if (error) return setError(error.message);
    setCart({});
    setNote("");
    setFlash("Order sent! The restaurant will confirm it shortly.");
    setTimeout(() => setFlash(null), 5000);
    load();
  }

  return (
    <main className="max-w-xl mx-auto pb-40">
      <header className="sticky top-0 bg-white/90 backdrop-blur border-b px-4 py-3 z-10">
        <h1 className="text-xl font-bold">Table {table}</h1>
        <p className="text-xs text-stone-500">Pick your dishes and send as many orders as you like.</p>
      </header>

      {flash && <p className="m-4 rounded-lg bg-emerald-50 text-emerald-800 text-sm p-3">{flash}</p>}
      {error && <p className="m-4 rounded-lg bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      {orders.length > 0 && (
        <section className="p-4 space-y-3">
          <h2 className="font-bold text-lg">Your orders</h2>
          {orders.map((o) => (
            <div key={o.id} className="bg-white border rounded-xl p-3 space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-xs text-stone-400">
                  {new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className={`text-xs rounded-full px-2 py-1 ${STATUS_COLOR[o.status]}`}>
                  {STATUS_LABEL[o.status]}
                </span>
              </div>
              <ul className="text-sm">
                {o.items.map((it, i) => (
                  <li key={i} className="flex justify-between">
                    <span>
                      {it.qty} × {it.name}
                    </span>
                    <span>{money(it.qty * it.price)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-right font-semibold">Bill so far: {money(total)}</p>
        </section>
      )}

      {categories.map((cat) => (
        <section key={cat} className="px-4 pt-4">
          <h2 className="font-bold text-lg mb-2">{cat}</h2>
          <div className="space-y-2">
            {menu
              .filter((m) => m.category === cat)
              .map((m) => (
                <div key={m.id} className="bg-white border rounded-xl p-3 flex items-center gap-3">
                  <div className="flex-1">
                    <p className="font-medium">{m.name}</p>
                    {m.description && <p className="text-xs text-stone-500">{m.description}</p>}
                    <p className="text-sm font-semibold mt-1">{money(m.price)}</p>
                  </div>
                  {cart[m.id] ? (
                    <div className="flex items-center gap-2">
                      <button onClick={() => setQty(m.id, -1)} className="h-8 w-8 rounded-full border flex items-center justify-center" aria-label="Remove one">
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-5 text-center font-medium">{cart[m.id]}</span>
                      <button onClick={() => setQty(m.id, 1)} className="h-8 w-8 rounded-full bg-orange-500 text-white flex items-center justify-center" aria-label="Add one">
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => setQty(m.id, 1)} className="rounded-full bg-orange-500 text-white px-4 py-1.5 text-sm font-medium">
                      Add
                    </button>
                  )}
                </div>
              ))}
          </div>
        </section>
      ))}
      {menu.length === 0 && <p className="p-4 text-stone-500">The menu is empty right now.</p>}

      {cartCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t shadow-lg p-4">
          <div className="max-w-xl mx-auto space-y-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="Any note for the kitchen? (optional)"
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <button
              onClick={placeOrder}
              disabled={placing}
              className="w-full rounded-xl bg-orange-500 text-white py-3 font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <ShoppingBag className="h-5 w-5" />
              {placing ? "Sending…" : `Place order · ${cartCount} item${cartCount > 1 ? "s" : ""} · ${money(cartTotal)}`}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
