import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/utils";

export async function requireRole(allowed: Role[]) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role,email,full_name,active")
    .eq("id", userId)
    .single();
  const role = (profile && profile.active !== false ? profile.role : "none") as Role;
  if (role === "none") redirect("/login?error=no-role");
  if (!allowed.includes(role)) redirect(homeFor(role));
  return { role, email: profile?.email as string | undefined, name: (profile?.full_name as string | null) ?? undefined, userId };
}

export function homeFor(role: Role) {
  return role === "admin" ? "/staff/admin" : role === "kitchen" ? "/staff/kitchen" : "/staff/waiter";
}
