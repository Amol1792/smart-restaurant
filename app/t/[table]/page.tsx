import CustomerOrder from "@/components/customer-order";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import Brand from "@/components/brand";
import { QrCode } from "lucide-react";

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
    const settings = await getSettings();
    return (
      <main className="max-w-xl mx-auto min-h-screen">
        <header className="bg-white border-b px-4 py-3">
          <Brand settings={settings} />
        </header>
        <div className="p-8 text-center space-y-4">
          <div className="mx-auto h-16 w-16 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center">
            <QrCode className="h-8 w-8" />
          </div>
          <h1 className="font-serif text-2xl font-bold">Please scan the QR code</h1>
          <p className="text-stone-600">
            Scan the QR code on your table with your phone camera to see the menu and place an order at {settings.restaurant_name}.
          </p>
        </div>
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
