"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Role } from "@/lib/utils";

export default function StaffHeader({ role, email }: { role: Role; email?: string }) {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="bg-white border-b sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-4 flex-wrap">
        <span className="font-bold text-orange-600">Smart Restaurant</span>
        <span className="text-xs uppercase tracking-wide bg-stone-100 rounded px-2 py-1">{role}</span>
        {role === "admin" && (
          <nav className="flex gap-3 text-sm">
            <Link href="/staff/admin" className="hover:underline">Orders</Link>
            <Link href="/staff/admin/tables" className="hover:underline">Tables &amp; bills</Link>
            <Link href="/staff/admin/menu" className="hover:underline">Menu</Link>
            <Link href="/staff/kitchen" className="hover:underline">Kitchen view</Link>
            <Link href="/staff/waiter" className="hover:underline">Waiter view</Link>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3 text-sm text-stone-500">
          <span className="hidden sm:inline">{email}</span>
          <button onClick={signOut} className="flex items-center gap-1 hover:text-stone-900">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
