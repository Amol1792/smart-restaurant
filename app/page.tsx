import Link from "next/link";
import { QrCode, ChefHat } from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-6">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-orange-500 text-white flex items-center justify-center">
          <QrCode className="h-8 w-8" />
        </div>
        <h1 className="text-3xl font-bold">Welcome to Smart Restaurant</h1>
        <p className="text-stone-600">
          Please scan the QR code on your table with your phone camera to see the menu and place your order.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-stone-900 underline"
        >
          <ChefHat className="h-4 w-4" /> Staff login
        </Link>
      </div>
    </main>
  );
}
