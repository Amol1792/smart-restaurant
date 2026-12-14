"use client";

import { createClient } from "@/lib/supabase/client";
import type { OrderItem } from "@/lib/types";
import type { OrderStatus } from "@/lib/utils";

export type Mode = "admin" | "kitchen" | "waiter";

// Calls set_item_status and reloads. Kitchen asks for a reason; admin decides.
export function useItemActions(reload: () => Promise<void>, setError: (m: string | null) => void) {
  async function call(id: string, status: string, reason?: string) {
    const { error } = await createClient().rpc("set_item_status", { p_item: id, p_status: status, p_reason: reason ?? null });
    setError(error ? error.message : null);
    await reload();
  }
  return {
    adminReject: (it: OrderItem) => {
      const reason = window.prompt(`Reject "${it.name}"? Reason (optional, shown nowhere to the customer):`, it.reject_reason ?? "");
      if (reason === null) return;
      return call(it.id, "rejected", reason);
    },
    adminReturn: (it: OrderItem) => {
      const reason = window.prompt(`Return "${it.name}" (already served)? It will be removed from the bill. Reason (optional):`, "");
      if (reason === null) return;
      return call(it.id, "returned", reason);
    },
    restore: (it: OrderItem) => call(it.id, "active"),
    kitchenRequest: (it: OrderItem) => {
      const reason = window.prompt(`Why can't you make "${it.name}"? (e.g. out of stock)`);
      if (!reason || !reason.trim()) return;
      return call(it.id, "reject_requested", reason);
    },
  };
}

const LIVE: OrderStatus[] = ["pending", "approved", "preparing", "ready"];

export default function ItemRows({
  items,
  mode,
  orderStatus,
  actions,
}: {
  items: OrderItem[];
  mode: Mode;
  orderStatus: OrderStatus;
  actions: ReturnType<typeof useItemActions>;
}) {
  const visible = mode === "admin" ? items : items.filter((i) => i.status !== "rejected" && i.status !== "returned");
  const btn = "text-xs rounded px-2 py-1";
  return (
    <ul className="text-sm space-y-1.5">
      {visible.map((it) => (
        <li key={it.id} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className={it.status === "rejected" || it.status === "returned" ? "line-through text-stone-400" : ""}>
              {it.name} <span className="font-semibold">× {it.qty}</span>
            </span>
            <span className="flex items-center gap-1">
              {mode === "admin" && it.status === "active" && LIVE.includes(orderStatus) && (
                <button onClick={() => actions.adminReject(it)} className={`${btn} bg-red-50 text-red-700 hover:bg-red-100`}>
                  Reject item
                </button>
              )}
              {mode === "admin" && it.status === "active" && orderStatus === "served" && (
                <button onClick={() => actions.adminReturn(it)} className={`${btn} bg-red-50 text-red-700 hover:bg-red-100`}>
                  Return item
                </button>
              )}
              {mode === "admin" && it.status === "returned" && (
                <button onClick={() => actions.restore(it)} className={`${btn} bg-stone-100 hover:bg-stone-200`}>
                  Undo return
                </button>
              )}
              {mode === "admin" && it.status === "rejected" && (
                <button onClick={() => actions.restore(it)} className={`${btn} bg-stone-100 hover:bg-stone-200`}>
                  Restore
                </button>
              )}
              {mode === "kitchen" && it.status === "active" && (orderStatus === "approved" || orderStatus === "preparing") && (
                <button onClick={() => actions.kitchenRequest(it)} className={`${btn} bg-stone-100 hover:bg-stone-200`}>
                  Can&apos;t make
                </button>
              )}
            </span>
          </div>
          {it.status === "reject_requested" && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-xs space-y-1.5">
              {mode === "admin" ? (
                <>
                  <p>
                    <b>Kitchen wants to reject this item:</b> {it.reject_reason}
                  </p>
                  <div className="flex gap-2">
                    <button onClick={() => actions.adminReject(it)} className={`${btn} bg-red-600 text-white`}>
                      Approve rejection
                    </button>
                    <button onClick={() => actions.restore(it)} className={`${btn} bg-white border`}>
                      Keep item
                    </button>
                  </div>
                </>
              ) : (
                <p>Waiting for admin to approve… ({it.reject_reason})</p>
              )}
            </div>
          )}
          {(it.status === "rejected" || it.status === "returned") && mode === "admin" && (
            <p className="text-xs text-stone-400">
              {it.status === "returned" ? "Returned (not billed)" : "Rejected"}
              {it.reject_reason ? `: ${it.reject_reason}` : ""}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
