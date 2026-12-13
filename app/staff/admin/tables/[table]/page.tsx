import StaffShell from "@/components/staff-shell";
import TableDetail from "@/components/table-detail";
import { getSettings } from "@/lib/settings";

export default async function Page({ params }: { params: Promise<{ table: string }> }) {
  const { table } = await params;
  const settings = await getSettings();
  return (
    <StaffShell allow={["admin"]}>
      <TableDetail table={Number(table)} settings={settings} />
    </StaffShell>
  );
}
