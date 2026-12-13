"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Brand from "@/components/brand";
import { cn, type Role } from "@/lib/utils";
import type { Settings } from "@/lib/types";

const ADMIN_LINKS = [
  { href: "/staff/admin", label: "Orders" },
  { href: "/staff/admin/tables", label: "Tables" },
  { href: "/staff/admin/bills", label: "Bills" },
  { href: "/staff/admin/menu", label: "Menu" },
  { href: "/staff/admin/staff", label: "Staff" },
  { href: "/staff/admin/settings", label: "Settings" },
  { href: "/staff/kitchen", label: "Kitchen view" },
  { href: "/staff/waiter", label: "Waiter view" },
];

export default function StaffHeader({
  role,
  email,
  name,
  settings,
}: {
  role: Role;
  email?: string;
  name?: string;
  settings: Settings;
}) {
  const router = useRouter();
  const path = usePathname();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="bg-white border-b sticky top-0 z-10 print:hidden">
      <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center gap-4">
        <Brand settings={settings} />
        <span className="hidden sm:inline text-[10px] uppercase tracking-wider bg-stone-100 rounded px-2 py-1">{role}</span>
        <div className="ml-auto flex items-center gap-3 text-sm text-stone-500">
          <span className="hidden md:inline truncate max-w-[200px]">{name ?? email}</span>
          <button onClick={signOut} className="flex items-center gap-1 hover:text-stone-900">
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
      {role === "admin" && (
        <nav className="max-w-6xl mx-auto px-4 pb-2 flex gap-1 overflow-x-auto text-sm">
          {ADMIN_LINKS.map((l) => {
            const active = l.href === "/staff/admin" ? path === l.href : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5",
                  active ? "bg-orange-500 text-white" : "text-stone-600 hover:bg-stone-100",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
