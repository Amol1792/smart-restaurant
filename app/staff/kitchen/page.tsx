import { requireRole } from "@/lib/auth";
import StaffHeader from "@/components/staff-header";
import StaffBoard from "@/components/staff-board";

export default async function KitchenPage() {
  const { role, email } = await requireRole(["kitchen", "admin"]);
  return (
    <>
      <StaffHeader role={role} email={email} />
      <StaffBoard mode="kitchen" />
    </>
  );
}
