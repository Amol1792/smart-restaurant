"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { STATUS_COLOR, STATUS_LABEL, type OrderStatus } from "@/lib/utils";

type Item = { name: string; qty: number; price: number };
type Order = {
  id: string;
  table_number: number;
  status: OrderStatus;
  note: string | null;
  created_at: string;
  order_items: Item[];
};

type Action = { label: string; to: OrderStatus; tone: "primary" | "danger" | "neutral" };
type Mode = "admin" | "kitchen" | "waiter";

const CONFIG: Record<Mode, { title: string; statuses: OrderStatus[]; actions: Partial<Record<OrderStatus, Action[]>>; empty: string }> = {
  admin: {
    title: "Orders",
    statuses: ["pending", "approved", "preparing", "ready"],
    actions: {
      pending: [
        { label: "Approve → Kitchen", to: "approved", tone: "primary" },
        { label: "Reject", to: "rejected", tone: "danger" },
      ],
      approved: [{ label: "Reject", to: "rejected", tone: "danger" }],
    },
    empty: "No active orders.",
  },
  kitchen: {
    title: "Kitchen",
    statuses: ["approved", "preparing"],
    actions: {
      approved: [
        { label: "Start preparing", to: "preparing", tone: "neutral" },
        { label: "Mark ready", to: "ready", tone: "primary" },
      ],
      preparing: [{ label: "Mark ready", to: "ready", tone: "primary" }],
    },
    empty: "No orders to prepare.",
  },
  waiter: {
    title: "Ready to serve",
    statuses: ["ready"],
    actions: { ready: [{ label: "Mark served", to: "served", tone: "primary" }] },
    empty: "Nothing ready to serve.",
  },
};

const TONE = {
  primary: "bg-orange-500 text-white hover:bg-orange-600",
  danger: "bg-red-50 text-red-700 hover:bg-red-100",
  neutral: "bg-stone-100 text-stone-800 hover:bg-stone-200",
};

export default function StaffBoard({ mode }: { mode: Mode }) {
  const cfg = CONFIG[mode];
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("orders")
      .select("id,table_number,status,note,created_at,order_items(name,qty,price)")
      .in("status", cfg.statuses)
      .order("created_at", { ascending: true });
    if (error) setError(error.message);
    else {
      setError(null);
      setOrders((data ?? []) as unknown as Order[]);
    }
    setLoaded(true);
  }, [cfg.statuses]);

  usePolling(load, 4000);

  async function change(id: string, to: OrderStatus) {
    setBusy(id);
    const { error } = await createClient().rpc("set_order_status", { p_order: id, p_status: to });
    if (error) setError(error.message);
    await load();
    setBusy(null);
  }

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <h1 className="text-2xl font-bold">{cfg.title}</h1>
      {error && <p className="rounded bg-red-50 text-red-700 text-sm p-3">{error}</p>}
      {loaded && orders.length === 0 && <p className="text-stone-500">{cfg.empty}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {orders.map((o) => (
          <div key={o.id} className="bg-white rounded-2xl shadow-sm border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-lg font-bold">Table {o.table_number}</span>
              <span className={`text-xs rounded-full px-2 py-1 ${STATUS_COLOR[o.status]}`}>
                {STATUS_LABEL[o.status]}
              </span>
            </div>
            <ul className="text-sm space-y-1">
              {o.order_items.map((it, i) => (
                <li key={i} className="flex justify-between">
                  <span>{it.name}</span>
                  <span className="font-medium">× {it.qty}</span>
                </li>
              ))}
            </ul>
            {o.note && <p className="text-sm bg-amber-50 rounded p-2">Note: {o.note}</p>}
            <p className="text-xs text-stone-400">
              {new Date(o.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
            <div className="flex gap-2 flex-wrap">
              {(cfg.actions[o.status] ?? []).map((a) => (
                <button
                  key={a.to}
                  disabled={busy === o.id}
                  onClick={() => change(o.id, a.to)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50 ${TONE[a.tone]}`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
