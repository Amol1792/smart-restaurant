"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { whatsappLink } from "@/lib/phone";
import { money } from "@/lib/utils";
import type { Settings } from "@/lib/types";

type Row = {
  id: string;
  table_number: number;
  customer_name: string | null;
  customer_phone: string | null;
  total: number | null;
  closed_at: string;
  thanked: boolean;
};

export default function BillsHistory({ settings }: { settings: Settings }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("table_sessions")
      .select("id,table_number,customer_name,customer_phone,total,closed_at,thanked")
      .not("closed_at", "is", null)
      .order("closed_at", { ascending: false })
      .limit(100);
    if (error) setError(error.message);
    else {
      setError(null);
      setRows(data as Row[]);
    }
  }, []);
  usePolling(load, 10000);

  function message(r: Row) {
    return settings.thank_you_template
      .replaceAll("{restaurant}", settings.restaurant_name)
      .replaceAll("{name}", r.customer_name || "there")
      .replaceAll("{amount}", money(Number(r.total ?? 0)));
  }

  async function thanked(id: string) {
    await createClient().rpc("mark_thanked", { p_session: id });
    await load();
  }

  const todayTotal = rows
    .filter((r) => new Date(r.closed_at).toDateString() === new Date().toDateString())
    .reduce((a, r) => a + Number(r.total ?? 0), 0);

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <h1 className="font-serif text-2xl font-bold">Paid bills</h1>
        <p className="text-sm text-stone-500">Today&apos;s sales: <b className="text-stone-900">{money(todayTotal)}</b></p>
      </div>
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}
      {rows.length === 0 && <p className="text-stone-500 text-sm">No closed bills yet.</p>}
      <div className="space-y-2">
        {rows.map((r) => {
          const wa = r.customer_phone ? whatsappLink(r.customer_phone, message(r)) : null;
          return (
            <div key={r.id} className="bg-white border rounded-xl p-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-sm">
                <p className="font-semibold">Table {r.table_number} · {money(Number(r.total ?? 0))}</p>
                <p className="text-stone-500">
                  {new Date(r.closed_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  {r.customer_name && ` · ${r.customer_name}`}
                  {r.customer_phone && ` · ${r.customer_phone}`}
                </p>
              </div>
              <div className="flex gap-2 items-center">
                <Link href={`/staff/admin/bill/${r.id}`} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-stone-50">View / print</Link>
                {wa ? (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => thanked(r.id)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium ${r.thanked ? "bg-stone-100 text-stone-500" : "bg-emerald-600 text-white"}`}
                  >
                    {r.thanked ? "Thanked ✓ (send again)" : "Send thank-you (WhatsApp)"}
                  </a>
                ) : (
                  <span className="text-xs text-stone-400">No mobile number</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
