import StaffShell from "@/components/staff-shell";
import SettingsForm from "@/components/settings-form";
import { getSettings } from "@/lib/settings";

export default async function Page() {
  const settings = await getSettings();
  return (
    <StaffShell allow={["admin"]}>
      <SettingsForm initial={settings} />
    </StaffShell>
  );
}
