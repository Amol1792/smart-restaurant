import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import StaffHeader from "@/components/staff-header";
import type { Role } from "@/lib/utils";

export default async function StaffShell({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { role, email, name } = await requireRole(allow);
  const settings = await getSettings();
  return (
    <>
      <StaffHeader role={role} email={email} name={name} settings={settings} />
      {children}
    </>
  );
}
