"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { STATUS_COLOR, STATUS_LABEL, type OrderStatus } from "@/lib/utils";
import type { OrderRow } from "@/lib/types";
import ItemRows, { useItemActions, type Mode } from "@/components/item-rows";

type Action = { label: string; to: OrderStatus; tone: "primary" | "danger" | "neutral" };

const CONFIG: Record<Mode, { title: string; hint: string; statuses: OrderStatus[]; actions: Partial<Record<OrderStatus, Action[]>>; empty: string }> = {
  admin: {
    title: "Orders",
    hint: "New orders wait here for your approval. Approved orders go to the kitchen.",
    statuses: ["pending", "approved", "preparing", "ready"],
    actions: {
      pending: [
        { label: "Approve → Kitchen", to: "approved", tone: "primary" },
        { label: "Reject order", to: "rejected", tone: "danger" },
      ],
      approved: [
        { label: "Mark ready", to: "ready", tone: "neutral" },
        { label: "Reject order", to: "rejected", tone: "danger" },
      ],
      preparing: [{ label: "Mark ready", to: "ready", tone: "neutral" }],
      ready: [{ label: "Mark served", to: "served", tone: "primary" }],
    },
    empty: "No active orders.",
  },
  kitchen: {
    title: "Kitchen",
    hint: "Orders approved by the admin. Mark ready when the food is done.",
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
    hint: "Take these to the table, then mark served.",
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
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("orders")
      .select("id,table_number,status,note,created_at,order_items(id,name,qty,price,status,reject_reason)")
      .in("status", cfg.statuses)
      .order("created_at", { ascending: true });
    if (error) setError(error.message);
    else {
      setError(null);
      setOrders((data ?? []) as unknown as OrderRow[]);
    }
    setLoaded(true);
  }, [cfg.statuses]);

  usePolling(load, 4000);
  const itemActions = useItemActions(load, setError);

  async function change(id: string, to: OrderStatus) {
    setBusy(id);
    const { error } = await createClient().rpc("set_order_status", { p_order: id, p_status: to });
    setError(error ? error.message : null);
    await load();
    setBusy(null);
  }

  const requests = orders.flatMap((o) => o.order_items).filter((i) => i.status === "reject_requested").length;

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold">{cfg.title}</h1>
        <p className="text-sm text-stone-500">{cfg.hint}</p>
      </div>
      {mode === "admin" && requests > 0 && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3">
          {requests} item rejection request{requests > 1 ? "s" : ""} from the kitchen need your decision (highlighted below).
        </p>
      )}
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}
      {loaded && orders.length === 0 && <p className="text-stone-500">{cfg.empty}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {orders.map((o) => (
          <div key={o.id} className="bg-white rounded-2xl shadow-sm border p-4 space-y-3">
            <div className="flex items-center justify-between">
              {mode === "admin" ? (
                <Link href={`/staff/admin/tables/${o.table_number}`} className="text-lg font-bold hover:underline">
                  Table {o.table_number}
                </Link>
              ) : (
                <span className="text-lg font-bold">Table {o.table_number}</span>
              )}
              <span className={`text-xs rounded-full px-2 py-1 ${STATUS_COLOR[o.status]}`}>{STATUS_LABEL[o.status]}</span>
            </div>
            <ItemRows items={o.order_items} mode={mode} orderStatus={o.status} actions={itemActions} />
            {o.note && <p className="text-sm bg-amber-50 rounded-lg p-2">Note: {o.note}</p>}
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
