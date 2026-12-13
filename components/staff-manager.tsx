"use client";

import { useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/use-polling";
import { createStaff } from "@/app/staff/admin/staff/actions";

type Profile = { id: string; email: string | null; full_name: string | null; role: "admin" | "kitchen" | "waiter" | "none"; active: boolean };
type Ev = { id: number; table_number: number | null; user_id: string | null; action: string; detail: string | null; created_at: string };

const ROLES = ["admin", "kitchen", "waiter", "none"] as const;
const BADGE: Record<string, string> = {
  admin: "bg-purple-100 text-purple-800",
  kitchen: "bg-amber-100 text-amber-800",
  waiter: "bg-sky-100 text-sky-800",
  none: "bg-stone-100 text-stone-600",
};

export default function StaffManager({ currentUserId, canCreate }: { currentUserId: string; canCreate: boolean }) {
  const [people, setPeople] = useState<Profile[]>([]);
  const [events, setEvents] = useState<Ev[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ email: string; password: string; fullName: string; role: "admin" | "kitchen" | "waiter" } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [p, e] = await Promise.all([
      supabase.from("profiles").select("id,email,full_name,role,active").order("role").order("full_name"),
      supabase.from("order_events").select("id,table_number,user_id,action,detail,created_at").order("created_at", { ascending: false }).limit(30),
    ]);
    if (p.error) setError(p.error.message);
    else {
      setError(null);
      setPeople(p.data as Profile[]);
    }
    if (!e.error) setEvents(e.data as Ev[]);
  }, []);
  usePolling(load, 10000);

  async function update(id: string, patch: Partial<Pick<Profile, "role" | "active" | "full_name">>) {
    const { error } = await createClient().from("profiles").update(patch).eq("id", id);
    setError(error?.message ?? null);
    await load();
  }

  async function add() {
    if (!form) return;
    setBusy(true);
    const r = await createStaff(form);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setError(null);
    setForm(null);
    await load();
  }

  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.full_name ?? people.find((p) => p.id === id)?.email ?? "—";
  const count = (r: string) => people.filter((p) => p.role === r && p.active).length;
  const shown = people.filter((p) => filter === "all" || p.role === filter);
  const input = "rounded-lg border px-3 py-2 text-sm bg-white w-full";

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="font-serif text-2xl font-bold">Staff</h1>
        {canCreate && (
          <button onClick={() => setForm({ email: "", password: "", fullName: "", role: "waiter" })} className="rounded-xl bg-orange-500 text-white px-4 py-2 text-sm font-medium">
            + Add staff
          </button>
        )}
      </div>
      {!canCreate && (
        <p className="rounded-xl bg-amber-50 text-amber-800 text-sm p-3">
          To create logins from this page, add <code>SUPABASE_SERVICE_ROLE_KEY</code> in Netlify (see README). Until then, create the user in Supabase → Authentication, then set their role here.
        </p>
      )}
      {error && <p className="rounded-xl bg-red-50 text-red-700 text-sm p-3">{error}</p>}

      <div className="flex gap-2 flex-wrap text-sm">
        {(["all", "admin", "kitchen", "waiter"] as const).map((r) => (
          <button key={r} onClick={() => setFilter(r)} className={`rounded-full px-3 py-1 border ${filter === r ? "bg-stone-900 text-white" : "bg-white"}`}>
            {r === "all" ? `All (${people.filter((p) => p.active).length})` : `${r[0].toUpperCase() + r.slice(1)} (${count(r)})`}
          </button>
        ))}
      </div>

      {form && (
        <section className="bg-white border rounded-2xl p-4 space-y-3">
          <h2 className="font-semibold">New staff login</h2>
          <div className="grid sm:grid-cols-2 gap-2">
            <input className={input} placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}>
              <option value="waiter">Waiter</option>
              <option value="kitchen">Kitchen</option>
              <option value="admin">Admin</option>
            </select>
            <input className={input} type="email" placeholder="Email (used to log in)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className={input} type="text" placeholder="Password (min 8 characters)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="flex gap-2">
            <button onClick={add} disabled={busy} className="rounded-xl bg-orange-500 text-white px-5 py-2 font-medium disabled:opacity-50">{busy ? "Creating…" : "Create login"}</button>
            <button onClick={() => setForm(null)} className="rounded-xl border px-5 py-2">Cancel</button>
          </div>
          <p className="text-xs text-stone-500">Share the email and password with the staff member. They can log in straight away.</p>
        </section>
      )}

      <div className="space-y-2">
        {shown.map((p) => {
          const me = p.id === currentUserId;
          return (
            <div key={p.id} className={`bg-white border rounded-xl p-3 flex items-center gap-3 flex-wrap ${p.active ? "" : "opacity-60"}`}>
              <div className="flex-1 min-w-[180px]">
                <input
                  defaultValue={p.full_name ?? ""}
                  placeholder="Name"
                  onBlur={(e) => e.target.value !== (p.full_name ?? "") && update(p.id, { full_name: e.target.value })}
                  className="font-medium bg-transparent w-full outline-none focus:underline"
                />
                <p className="text-xs text-stone-500 truncate">{p.email}{me && " · you"}</p>
              </div>
              <span className={`text-xs rounded-full px-2 py-1 ${BADGE[p.role]}`}>{p.role}</span>
              <select
                value={p.role}
                disabled={me}
                onChange={(e) => update(p.id, { role: e.target.value as Profile["role"] })}
                className="rounded-lg border px-2 py-1 text-sm bg-white disabled:opacity-50"
              >
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <button
                disabled={me}
                onClick={() => update(p.id, { active: !p.active })}
                className="rounded-lg border px-2.5 py-1 text-sm hover:bg-stone-50 disabled:opacity-40"
              >
                {p.active ? "Deactivate" : "Reactivate"}
              </button>
            </div>
          );
        })}
        {shown.length === 0 && <p className="text-sm text-stone-500">No staff in this group.</p>}
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Recent activity</h2>
        {events.length === 0 && <p className="text-sm text-stone-500">Nothing yet.</p>}
        <ul className="bg-white border rounded-xl divide-y text-sm">
          {events.map((e) => (
            <li key={e.id} className="p-2.5 flex justify-between gap-3">
              <span>
                <b>{nameOf(e.user_id)}</b> · {e.action.replaceAll("_", " ")}
                {e.table_number ? ` · Table ${e.table_number}` : ""}
                {e.detail ? ` · ${e.detail}` : ""}
              </span>
              <span className="text-stone-400 shrink-0">{new Date(e.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
