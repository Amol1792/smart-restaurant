import StaffShell from "@/components/staff-shell";
import StaffBoard from "@/components/staff-board";

export default function Page() {
  return (
    <StaffShell allow={["admin"]}>
      <StaffBoard mode="admin" />
    </StaffShell>
  );
}
