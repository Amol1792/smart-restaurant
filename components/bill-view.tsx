"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buildBill } from "@/lib/billing";
import { money } from "@/lib/utils";
import type { Settings } from "@/lib/types";
import Brand from "@/components/brand";

type Session = {
  id: string;
  table_number: number;
  customer_name: string | null;
  opened_at: string;
  closed_at: string | null;
  orders: { status: "pending" | "approved" | "preparing" | "ready" | "served" | "rejected"; order_items: { name: string; price: number; qty: number; status: string }[] }[];
};

export default function BillView({ sessionId, settings }: { sessionId: string; settings: Settings }) {
  const [s, setS] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    createClient()
      .from("table_sessions")
      .select("id,table_number,customer_name,opened_at,closed_at,orders(status,order_items(name,price,qty,status))")
      .eq("id", sessionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else if (!data) setError("Bill not found");
        else setS(data as unknown as Session);
      });
  }, [sessionId]);

  if (error) return <p className="p-6 text-red-700">{error}</p>;
  if (!s) return <p className="p-6 text-stone-500">Loading bill…</p>;

  const bill = buildBill(s.orders, settings.tax_percent);
  const when = new Date(s.closed_at ?? now);

  return (
    <div className="max-w-md mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href={s.closed_at ? "/staff/admin/bills" : `/staff/admin/tables/${s.table_number}`} className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <button onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg bg-orange-500 text-white px-4 py-2 text-sm font-medium">
          <Printer className="h-4 w-4" /> Print bill
        </button>
      </div>
      {!s.closed_at && (
        <p className="rounded-xl bg-amber-50 text-amber-800 text-sm p-3 print:hidden">
          Preview only — the table is still open, so this bill may change.
        </p>
      )}

      <div className="bg-white border rounded-2xl p-6 space-y-4 print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-col items-center text-center gap-1">
          <Brand settings={settings} size="lg" />
          {settings.address && <p className="text-xs text-stone-500">{settings.address}</p>}
          {settings.phone && <p className="text-xs text-stone-500">Tel: {settings.phone}</p>}
        </div>
        <div className="border-t border-dashed pt-3 text-sm flex justify-between">
          <span>Table {s.table_number}{s.customer_name ? ` · ${s.customer_name}` : ""}</span>
          <span>{when.toLocaleDateString("en-IN")} {when.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-stone-500 border-b">
              <th className="py-1 font-normal">Item</th>
              <th className="py-1 font-normal text-right">Qty</th>
              <th className="py-1 font-normal text-right">Rate</th>
              <th className="py-1 font-normal text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((l) => (
              <tr key={l.name + l.price}>
                <td className="py-1">{l.name}</td>
                <td className="py-1 text-right">{l.qty}</td>
                <td className="py-1 text-right">{money(l.price)}</td>
                <td className="py-1 text-right">{money(l.price * l.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="border-t border-dashed pt-3 text-sm space-y-1">
          <p className="flex justify-between"><span>Subtotal</span><span>{money(bill.subtotal)}</span></p>
          {settings.tax_percent > 0 && (
            <p className="flex justify-between"><span>Tax ({settings.tax_percent}%)</span><span>{money(bill.tax)}</span></p>
          )}
          <p className="flex justify-between text-lg font-bold pt-1"><span>Total</span><span>{money(bill.total)}</span></p>
        </div>
        <p className="text-center text-sm text-stone-500 pt-2">Thank you for visiting! 🙏</p>
      </div>
    </div>
  );
}
