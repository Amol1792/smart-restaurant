import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/types";

// Never throws: if the settings table is missing or empty the defaults are used.
export async function getSettings(): Promise<Settings> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
    if (!data) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...data, tax_percent: Number(data.tax_percent ?? 0) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
