"use client";

import { useMemo } from "react";
import { Minus, Plus } from "lucide-react";
import FoodImage from "@/components/food-image";
import { money } from "@/lib/utils";
import type { MenuItem } from "@/lib/types";

export default function MenuList({
  menu,
  qty,
  onQty,
}: {
  menu: MenuItem[];
  qty: Record<string, number>;
  onQty: (id: string, delta: number) => void;
}) {
  const categories = useMemo(() => Array.from(new Set(menu.map((m) => m.category))), [menu]);

  return (
    <div>
      {categories.length > 1 && (
        <nav className="sticky top-[var(--sticky-top,0px)] z-[5] bg-stone-50/95 backdrop-blur px-4 py-2 flex gap-2 overflow-x-auto">
          {categories.map((c) => (
            <a
              key={c}
              href={`#cat-${encodeURIComponent(c)}`}
              className="shrink-0 rounded-full bg-white border px-3 py-1 text-sm text-stone-700 hover:bg-orange-50"
            >
              {c}
            </a>
          ))}
        </nav>
      )}
      {categories.map((cat) => (
        <section key={cat} id={`cat-${encodeURIComponent(cat)}`} className="px-4 pt-4 scroll-mt-14">
          <h2 className="font-serif text-xl font-bold mb-3">{cat}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {menu
              .filter((m) => m.category === cat)
              .map((m) => (
                <div key={m.id} className="bg-white rounded-2xl border shadow-sm overflow-hidden flex">
                  <FoodImage src={m.image_url} alt={m.name} className="h-28 w-28 sm:h-32 sm:w-32 shrink-0" />
                  <div className="flex-1 p-3 flex flex-col justify-between min-w-0">
                    <div>
                      <p className="font-semibold leading-snug">{m.name}</p>
                      {m.description && <p className="text-xs text-stone-500 line-clamp-2 mt-0.5">{m.description}</p>}
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="font-semibold text-orange-600">{money(m.price)}</span>
                      {qty[m.id] ? (
                        <div className="flex items-center gap-2">
                          <button onClick={() => onQty(m.id, -1)} className="h-8 w-8 rounded-full border flex items-center justify-center" aria-label={`Remove one ${m.name}`}>
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="w-5 text-center font-semibold">{qty[m.id]}</span>
                          <button onClick={() => onQty(m.id, 1)} className="h-8 w-8 rounded-full bg-orange-500 text-white flex items-center justify-center" aria-label={`Add one ${m.name}`}>
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => onQty(m.id, 1)} className="rounded-full bg-orange-500 text-white px-4 py-1.5 text-sm font-semibold hover:bg-orange-600">
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
      {menu.length === 0 && <p className="p-4 text-stone-500">The menu is empty right now.</p>}
    </div>
  );
}
