import { UtensilsCrossed } from "lucide-react";
import type { Settings } from "@/lib/types";

export default function Brand({ settings, size = "md" }: { settings: Pick<Settings, "restaurant_name" | "logo_url" | "tagline">; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-14 w-14" : "h-10 w-10";
  return (
    <div className="flex items-center gap-3 min-w-0">
      {settings.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={settings.logo_url} alt="" className={`${box} rounded-xl object-cover shrink-0`} />
      ) : (
        <div className={`${box} rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0`}>
          <UtensilsCrossed className="h-1/2 w-1/2" />
        </div>
      )}
      <div className="min-w-0">
        <p className={`font-serif font-bold leading-tight truncate ${size === "lg" ? "text-2xl" : "text-lg"}`}>
          {settings.restaurant_name}
        </p>
        {settings.tagline && <p className="text-xs text-stone-500 truncate">{settings.tagline}</p>}
      </div>
    </div>
  );
}
