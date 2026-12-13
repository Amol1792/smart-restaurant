"use server";

import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type CreateStaffResult = { ok: true } | { ok: false; error: string };

export async function createStaff(input: {
  email: string;
  password: string;
  fullName: string;
  role: "admin" | "kitchen" | "waiter";
}): Promise<CreateStaffResult> {
  await requireRole(["admin"]); // only a logged-in admin may create accounts

  const email = input.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Enter a valid email" };
  if (input.password.length < 8) return { ok: false, error: "Password must be at least 8 characters" };
  if (!["admin", "kitchen", "waiter"].includes(input.role)) return { ok: false, error: "Choose a role" };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY is not set on the server" };

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
  });
  if (error || !data.user) return { ok: false, error: error?.message ?? "Could not create user" };

  // the trigger already created a 'none' profile; upsert in case it did not
  const { error: pErr } = await admin.from("profiles").upsert({
    id: data.user.id,
    email,
    role: input.role,
    full_name: input.fullName.trim() || email.split("@")[0],
    active: true,
  });
  if (pErr) return { ok: false, error: pErr.message };
  return { ok: true };
}
