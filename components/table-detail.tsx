"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { buildBill } from "@/lib/billing";
import { STATUS_COLOR, STATUS_LABEL, money, type OrderStatus } from "@/lib/utils";
import type { MenuItem, OrderRow, Settings } from "@/lib/types";
import ItemRows, { useItemActions } from "@/components/item-rows";
import MenuList from "@/components/menu-list";

type Session = {
  id: string;
  customer_name: string | null;
  customer_phone: string | null;
  opened_at: string;
  orders: OrderRow[];
};

const NEXT: Partial<Record<OrderStatus, { label: string; to: OrderStatus; danger?: boolean }[]>> = {
  pending: [
    { label: "Approve → Kitchen", to: "approved" },
    { label: "Reject order", to: "rejected", danger: true },
  ],
  approved: [
    { label: "Mark ready", to: "ready" },
    { label: "Reject order", to: "rejected", danger: true },
  ],
  preparing: [{ label: "Mark ready", to: "ready" }],
  ready: [{ label: "Mark served", to: "served" }],
};

export default function TableDetail({ table, settings }: { table: number; settings: Settings }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "place order on behalf of customer" panel
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [panel, setPanel] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [placing, setPlacing] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("table_sessions")
      .select(
        "id,customer_name,customer_phone,opened_at,orders(id,table_number,status,note,created_at,order_items(id,name,qty,price,status,reject_reason))",
      )
      .eq("table_number", table)
      .is("closed_at", null)
      .maybeSingle();
    if (error) setError(error.message);
    else {
      setError(null);
      setSession(data as unknown as Session | null);
    }
    setLoaded(true);
  }, [table]);

  usePolling(load, 4000);
  const itemActions = useItemActions(load, setError);

  async function openPanel() {
    setPanel(true);
    if (menu.length === 0) {
      const { data } = await createClient()
        .from("menu_items")
        .select("id,name,description,price,category,image_url")
        .eq("available", true)
        .order("category")
        .order("sort_order")
        .order("name");
      setMenu((data ?? []) as MenuItem[]);
    }
  }

  const setQty = (id: string, delta: number) =>
    setCart((c) => {
      const next = Math.max(0, Math.min(50, (c[id] ?? 0) + delta));
      const copy = { ...c };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });

  const cartLines = menu.filter((m) => cart[m.id] > 0);
  const cartCount = cartLines.reduce((a, m) => a + cart[m.id], 0);
  const cartTotal = cartLines.reduce((a, m) => a + cart[m.id] * Number(m.price), 0);

  async function placeForCustomer() {
    setPlacing(true);
    const { error } = await createClient().rpc("admin_place_order", {
      p_table: table,
      p_items: cartLines.map((m) => ({ id: m.id, qty: cart[m.id] })),
      p_note: note,
      p_phone: phone,
      p_name: name,
    });
    setPlacing(false);
    if (error) return setError(error.message);
    setCart({});
    setNote("");
    setPanel(false);
    await load();
  }

  async function change(id: string, to: OrderStatus) {
    const { error } = await createClient().rpc("set_order_status", { p_order: id, p_status: to });
    setError(error ? error.message : null);
    await load();
  }

  async function closeBill() {
    if (!session) return;
    const live = session.orders.filter((o) => o.status !== "rejected");
    const notServed = live.filter((o) => o.status !== "served").length;
    const bill = buildBill(session.orders, settings.tax_percent);
    let force = false;
    if (notServed > 0) {
      if (!confirm(`${notServed} order(s) are not served yet. Close the bill anyway?`)) return;
      force = true;
    } else if (!confirm(`Bill for Table ${table}: ${money(bill.total)}. Mark as paid and reset the table?`)) return;
    const { error } = await createClient().rpc("close_table_bill", { p_table: table, p_force: force });
    if (error) return setError(error.message);
    router.push(`/staff/admin/bill/${session.id}`);
  }

  const orders = [...(session?.orders ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const bill = buildBill(session?.orders ?? [], settings.tax_percent);

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <Link href="/staff/admin/tables" className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
        <ArrowLeft className="h-4 w-4" /> All tables
      </Link>
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold">Table {table}</h1>
          {session ? (
            <p className="text-sm text-stone-500">
              Seated since {new Date(session.opened_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              {session.customer_name && ` · ${session.customer_name}`}
              {session.customer_phone && ` · ${session.customer_phone}`}
            </p>
          ) : (
            loaded && <p className="text-sm text-stone-500">Table is free.</p>
          )}
        </div>
        <button onClick={openPanel} className="inline-flex items-center gap-1 rounded-xl bg-orange-500 text-white px-4 py-2 text-sm font-medium">
          <Plus className="h-4 w-4" /> Place order for this table
        </button>
      </div>

      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      {panel && (
        <section className="bg-white border rounded-2xl overflow-hidden">
          <div className="p-3 flex items-center justify-between border-b">
            <h2 className="font-semibold">New order for Table {table} (goes straight to the kitchen)</h2>
            <button onClick={() => setPanel(false)} className="text-sm text-stone-500">Close</button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            <MenuList menu={menu} qty={cart} onQty={setQty} />
          </div>
          <div className="p-3 border-t space-y-2 bg-stone-50">
            <div className="grid sm:grid-cols-3 gap-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Guest name (optional)" className="rounded-lg border px-3 py-2 text-sm bg-white" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile (optional)" inputMode="tel" className="rounded-lg border px-3 py-2 text-sm bg-white" />
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for kitchen" className="rounded-lg border px-3 py-2 text-sm bg-white" />
            </div>
            <button
              disabled={cartCount === 0 || placing}
              onClick={placeForCustomer}
              className="w-full rounded-xl bg-orange-500 text-white py-2.5 font-semibold disabled:opacity-50"
            >
              {placing ? "Placing…" : `Place order · ${cartCount} item${cartCount === 1 ? "" : "s"} · ${money(cartTotal)}`}
            </button>
          </div>
        </section>
      )}

      {session && (
        <>
          <section className="space-y-3">
            <h2 className="font-semibold">Orders</h2>
            {orders.length === 0 && <p className="text-stone-500 text-sm">No orders yet.</p>}
            {orders.map((o) => (
              <div key={o.id} className="bg-white border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-400">
                    {new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span className={`text-xs rounded-full px-2 py-1 ${STATUS_COLOR[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                </div>
                <ItemRows items={o.order_items} mode="admin" orderStatus={o.status} actions={itemActions} />
                {o.note && <p className="text-sm bg-amber-50 rounded-lg p-2">Note: {o.note}</p>}
                <div className="flex gap-2 flex-wrap">
                  {(NEXT[o.status] ?? []).map((a) => (
                    <button
                      key={a.to}
                      onClick={() => change(o.id, a.to)}
                      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${a.danger ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-orange-500 text-white hover:bg-orange-600"}`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section className="bg-white border rounded-2xl p-4 space-y-3">
            <h2 className="font-semibold">Bill so far</h2>
            <ul className="text-sm space-y-1">
              {bill.lines.map((l) => (
                <li key={l.name + l.price} className="flex justify-between">
                  <span>{l.qty} × {l.name}</span>
                  <span>{money(l.qty * l.price)}</span>
                </li>
              ))}
            </ul>
            <div className="border-t pt-2 text-sm space-y-1">
              <p className="flex justify-between"><span>Subtotal</span><span>{money(bill.subtotal)}</span></p>
              {settings.tax_percent > 0 && (
                <p className="flex justify-between"><span>Tax ({settings.tax_percent}%)</span><span>{money(bill.tax)}</span></p>
              )}
              <p className="flex justify-between text-lg font-bold"><span>Total</span><span>{money(bill.total)}</span></p>
            </div>
            <div className="flex gap-2">
              <Link href={`/staff/admin/bill/${session.id}`} className="flex-1 text-center rounded-xl border py-2.5 text-sm font-medium hover:bg-stone-50">
                Preview / print bill
              </Link>
              <button onClick={closeBill} className="flex-1 rounded-xl bg-orange-500 text-white py-2.5 text-sm font-semibold">
                Close bill &amp; reset table
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
