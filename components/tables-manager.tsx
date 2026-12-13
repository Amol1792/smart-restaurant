"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { buildBill } from "@/lib/billing";
import { STATUS_COLOR, STATUS_LABEL, money, type OrderStatus } from "@/lib/utils";

type TableRow = { number: number; token: string };
type SessionRow = {
  id: string;
  table_number: number;
  customer_name: string | null;
  orders: {
    id: string;
    status: OrderStatus;
    order_items: { name: string; price: number; qty: number; status: string }[];
  }[];
};

export default function TablesManager({ taxPercent }: { taxPercent: number }) {
  const router = useRouter();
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
        .select("id,table_number,customer_name,orders(id,status,order_items(name,price,qty,status))")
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
    if (!s) return null;
    const live = s.orders.filter((o) => o.status !== "rejected");
    const counts: Partial<Record<OrderStatus, number>> = {};
    live.forEach((o) => (counts[o.status] = (counts[o.status] ?? 0) + 1));
    return {
      id: s.id,
      name: s.customer_name,
      total: buildBill(s.orders, taxPercent).total,
      notServed: live.filter((o) => o.status !== "served").length,
      counts,
    };
  }

  async function closeBill(n: number) {
    const s = summary(n);
    if (!s) return;
    let force = false;
    if (s.notServed > 0) {
      if (!confirm(`Table ${n} still has ${s.notServed} unserved order(s). Close the bill anyway?`)) return;
      force = true;
    } else if (!confirm(`Bill for Table ${n}: ${money(s.total)}. Mark as paid and reset the table?`)) return;
    const { error } = await createClient().rpc("close_table_bill", { p_table: n, p_force: force });
    if (error) return setError(error.message);
    router.push(`/staff/admin/bill/${s.id}`);
  }

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="font-serif text-2xl font-bold">Tables</h1>
        <button onClick={() => setShowQr((v) => !v)} className="rounded-lg bg-stone-900 text-white px-3 py-2 text-sm">
          {showQr ? "Hide QR codes" : "Show QR codes"}
        </button>
      </div>
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        {tables.map((t) => {
          const s = summary(t.number);
          return (
            <div key={t.number} className="bg-white rounded-2xl border shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Link href={`/staff/admin/tables/${t.number}`} className="text-lg font-bold hover:underline">
                  Table {t.number}
                </Link>
                <span className={`text-xs rounded-full px-2 py-1 ${s ? "bg-orange-100 text-orange-800" : "bg-emerald-100 text-emerald-800"}`}>
                  {s ? "Occupied" : "Free"}
                </span>
              </div>
              {s ? (
                <>
                  {s.name && <p className="text-sm text-stone-500">Guest: {s.name}</p>}
                  <p className="text-2xl font-semibold">{money(s.total)}</p>
                  <div className="flex flex-wrap gap-1">
                    {(Object.keys(s.counts) as OrderStatus[]).map((st) => (
                      <span key={st} className={`text-xs rounded-full px-2 py-0.5 ${STATUS_COLOR[st]}`}>
                        {s.counts[st]} {STATUS_LABEL[st]}
                      </span>
                    ))}
                  </div>
                  <Link href={`/staff/admin/tables/${t.number}`} className="block text-sm text-orange-600 hover:underline">
                    {s.notServed > 0 ? `${s.notServed} order(s) not served yet — view orders →` : "All served — view orders →"}
                  </Link>
                  <div className="flex gap-2">
                    <Link href={`/staff/admin/bill/${s.id}`} className="flex-1 text-center rounded-lg border py-2 text-sm hover:bg-stone-50">
                      Preview bill
                    </Link>
                    <button onClick={() => closeBill(t.number)} className="flex-1 rounded-lg bg-orange-500 text-white py-2 text-sm font-medium hover:bg-orange-600">
                      Close bill
                    </button>
                  </div>
                </>
              ) : (
                <Link href={`/staff/admin/tables/${t.number}`} className="block text-sm text-stone-500 hover:underline">
                  Free — place an order for this table →
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {showQr && (
        <section className="space-y-3">
          <div className="flex items-center justify-between print:hidden">
            <h2 className="font-serif text-xl font-bold">Table QR codes</h2>
            <button onClick={() => window.print()} className="text-sm underline">Print</button>
          </div>
          <p className="text-sm text-stone-500 print:hidden">
            Stick one on each table. Each code opens that table&apos;s menu on {origin}. Always generate them from the live website address.
          </p>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {tables.map((t) => (
              <div key={t.number} className="bg-white border rounded-xl p-3 text-center break-inside-avoid">
                <QRCodeSVG value={`${origin}/t/${t.number}?k=${t.token}`} size={140} className="mx-auto" />
                <p className="mt-2 font-bold">Table {t.number}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
