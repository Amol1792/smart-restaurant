import { UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

export default function FoodImage({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src) {
    return (
      <div className={cn("flex items-center justify-center bg-gradient-to-br from-amber-100 to-orange-200 text-orange-400", className)}>
        <UtensilsCrossed className="h-1/3 w-1/3" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className={cn("object-cover", className)} />;
}
