import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/utils";

export async function requireRole(allowed: Role[]) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("role,email").eq("id", userId).single();
  const role = (profile?.role ?? "none") as Role;
  if (role === "none") redirect("/login?error=no-role");
  if (!allowed.includes(role)) redirect(homeFor(role));
  return { role, email: profile?.email as string | undefined };
}

export function homeFor(role: Role) {
  return role === "admin" ? "/staff/admin" : role === "kitchen" ? "/staff/kitchen" : "/staff/waiter";
}
