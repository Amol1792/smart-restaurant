import StaffShell from "@/components/staff-shell";
import MenuManager from "@/components/menu-manager";

export default function Page() {
  return (
    <StaffShell allow={["admin"]}>
      <MenuManager />
    </StaffShell>
  );
}
