import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor } from "@/lib/auth";
import type { Role } from "@/lib/utils";

export default async function StaffIndex() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", id).single();
  const role = (profile?.role ?? "none") as Role;
  if (role === "none") redirect("/login?error=no-role");
  redirect(homeFor(role));
}
