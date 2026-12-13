import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/utils";

export async function requireRole(allowed: Role[]) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  type Profile = { role: string; email: string | null; full_name?: string | null; active?: boolean | null };
  let profile: Profile | null = null;

  const full = await supabase.from("profiles").select("role,email,full_name,active").eq("id", userId).single();
  if (!full.error) {
    profile = full.data as Profile;
  } else {
    // Columns from migration_v2.sql may not exist yet: fall back to the basic columns.
    const basic = await supabase.from("profiles").select("role,email").eq("id", userId).single();
    if (basic.error) redirect("/login?error=db&msg=" + encodeURIComponent(basic.error.message));
    profile = basic.data as Profile;
  }

  const role = (profile && profile.active !== false ? profile.role : "none") as Role;
  if (role === "none") redirect("/login?error=no-role");
  if (!allowed.includes(role)) redirect(homeFor(role));
  return { role, email: profile?.email ?? undefined, name: profile?.full_name ?? undefined, userId };
}

export function homeFor(role: Role) {
  return role === "admin" ? "/staff/admin" : role === "kitchen" ? "/staff/kitchen" : "/staff/waiter";
}
