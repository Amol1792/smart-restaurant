import StaffShell from "@/components/staff-shell";
import StaffManager from "@/components/staff-manager";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  const { userId } = await requireRole(["admin"]);
  return (
    <StaffShell allow={["admin"]}>
      <StaffManager currentUserId={userId} canCreate={!!process.env.SUPABASE_SERVICE_ROLE_KEY} />
    </StaffShell>
  );
}
