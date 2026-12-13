import StaffShell from "@/components/staff-shell";
import BillView from "@/components/bill-view";
import { getSettings } from "@/lib/settings";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const settings = await getSettings();
  return (
    <StaffShell allow={["admin"]}>
      <BillView sessionId={id} settings={settings} />
    </StaffShell>
  );
}
