import { requireRole } from "@/lib/auth";
import StaffHeader from "@/components/staff-header";
import TablesManager from "@/components/tables-manager";

export default async function TablesPage() {
  const { role, email } = await requireRole(["admin"]);
  return (
    <>
      <StaffHeader role={role} email={email} />
      <TablesManager />
    </>
  );
}
