import StaffShell from "@/components/staff-shell";
import TablesManager from "@/components/tables-manager";
import { getSettings } from "@/lib/settings";

export default async function Page() {
  const settings = await getSettings();
  return (
    <StaffShell allow={["admin"]}>
      <TablesManager taxPercent={settings.tax_percent} />
    </StaffShell>
  );
}
