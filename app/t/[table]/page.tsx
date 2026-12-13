import CustomerOrder from "@/components/customer-order";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";

export default async function TablePage({
  params,
  searchParams,
}: {
  params: Promise<{ table: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { table } = await params;
  const { k } = await searchParams;
  const tableNumber = Number(table);

  if (!Number.isInteger(tableNumber) || tableNumber < 1 || !k) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 text-center">
        <p className="text-stone-600">Invalid QR code. Please scan the QR code on your table again.</p>
      </main>
    );
  }

  const supabase = await createClient();
  const [settings, { data: menu }] = await Promise.all([
    getSettings(),
    supabase
      .from("menu_items")
      .select("id,name,description,price,category,image_url")
      .eq("available", true)
      .order("category")
      .order("sort_order")
      .order("name"),
  ]);

  return <CustomerOrder table={tableNumber} token={k} menu={menu ?? []} settings={settings} />;
}
