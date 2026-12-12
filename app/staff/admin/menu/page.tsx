import { requireRole } from "@/lib/auth";
import StaffHeader from "@/components/staff-header";
import MenuManager from "@/components/menu-manager";

export default async function MenuPage() {
  const { role, email } = await requireRole(["admin"]);
  return (
    <>
      <StaffHeader role={role} email={email} />
      <MenuManager />
    </>
  );
}
