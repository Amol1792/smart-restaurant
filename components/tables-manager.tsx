"use client";

import { useCallback, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { money } from "@/lib/utils";

type TableRow = { number: number; token: string };
type SessionRow = {
  id: string;
  table_number: number;
  orders: { status: string; order_items: { price: number; qty: number }[] }[];
};

export default function TablesManager() {
  const [tables, setTables] = useState<TableRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [origin, setOrigin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [t, s] = await Promise.all([
      supabase.from("restaurant_tables").select("number,token").order("number"),
      supabase
        .from("table_sessions")
        .select("id,table_number,orders(status,order_items(price,qty))")
        .is("closed_at", null),
    ]);
    if (t.error || s.error) setError((t.error ?? s.error)!.message);
    else {
      setError(null);
      setTables(t.data as TableRow[]);
      setSessions(s.data as unknown as SessionRow[]);
    }
    setOrigin(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
  }, []);

  usePolling(load, 5000);

  function summary(n: number) {
    const s = sessions.find((x) => x.table_number === n);
    if (!s) return { open: false, total: 0, pending: 0 };
    const live = s.orders.filter((o) => o.status !== "rejected");
    const total = live.reduce((a, o) => a + o.order_items.reduce((b, i) => b + Number(i.price) * i.qty, 0), 0);
    const pending = live.filter((o) => o.status !== "served").length;
    return { open: true, total, pending };
  }

  async function closeBill(n: number) {
    const { total, pending } = summary(n);
    let force = false;
    if (pending > 0) {
      if (!confirm(`Table ${n} still has ${pending} unserved order(s). Close the bill anyway?`)) return;
      force = true;
    } else if (!confirm(`Bill for Table ${n}: ${money(total)}. Mark as paid and reset the table?`)) return;
    const { error } = await createClient().rpc("close_table_bill", { p_table: n, p_force: force });
    if (error) setError(error.message);
    await load();
  }

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold">Tables &amp; bills</h1>
        <button
          onClick={() => setShowQr((v) => !v)}
          className="rounded-lg bg-stone-900 text-white px-3 py-2 text-sm"
        >
          {showQr ? "Hide QR codes" : "Show QR codes"}
        </button>
      </div>
      {error && <p className="rounded bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((t) => {
          const s = summary(t.number);
          return (
            <div key={t.number} className="bg-white rounded-2xl border shadow-sm p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold">Table {t.number}</span>
                <span
                  className={`text-xs rounded-full px-2 py-1 ${
                    s.open ? "bg-orange-100 text-orange-800" : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {s.open ? "Occupied" : "Free"}
                </span>
              </div>
              {s.open && (
                <>
                  <p className="text-2xl font-semibold">{money(s.total)}</p>
                  <p className="text-xs text-stone-500">{s.pending} order(s) not served yet</p>
                  <button
                    onClick={() => closeBill(t.number)}
                    className="w-full rounded-lg bg-orange-500 text-white py-2 text-sm font-medium hover:bg-orange-600"
                  >
                    Close bill &amp; reset table
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {showQr && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Table QR codes</h2>
            <button onClick={() => window.print()} className="text-sm underline">
              Print
            </button>
          </div>
          <p className="text-sm text-stone-500">
            Print these and stick one on each table. Each code opens that table&apos;s menu on {origin}.
          </p>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {tables.map((t) => {
              const url = `${origin}/t/${t.number}?k=${t.token}`;
              return (
                <div key={t.number} className="bg-white border rounded-xl p-3 text-center break-inside-avoid">
                  <QRCodeSVG value={url} size={140} className="mx-auto" />
                  <p className="mt-2 font-bold">Table {t.number}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
