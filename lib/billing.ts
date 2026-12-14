import type { OrderRow } from "@/lib/types";

export type BillLine = { name: string; price: number; qty: number };

type MinOrder = Pick<OrderRow, "status"> & { order_items: { name: string; price: number; qty: number; status: string }[] };

// Rejected orders, rejected items and returned items are never billed.
export function buildBill(orders: MinOrder[], taxPercent: number) {
  const map = new Map<string, BillLine>();
  for (const o of orders) {
    if (o.status === "rejected") continue;
    for (const it of o.order_items) {
      if (it.status === "rejected" || it.status === "returned") continue;
      const key = `${it.name}|${it.price}`;
      const cur = map.get(key);
      if (cur) cur.qty += it.qty;
      else map.set(key, { name: it.name, price: Number(it.price), qty: it.qty });
    }
  }
  const lines = [...map.values()];
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const tax = Math.round(subtotal * taxPercent) / 100;
  return { lines, subtotal, tax, total: subtotal + tax };
}
