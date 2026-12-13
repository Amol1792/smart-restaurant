import StaffShell from "@/components/staff-shell";
import BillsHistory from "@/components/bills-history";
import { getSettings } from "@/lib/settings";

export default async function Page() {
  const settings = await getSettings();
  return (
    <StaffShell allow={["admin"]}>
      <BillsHistory settings={settings} />
    </StaffShell>
  );
}
