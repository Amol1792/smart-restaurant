import { createClient } from "@/lib/supabase/client";

// Shrinks a photo in the browser (max 900px, JPEG) so uploads are fast and storage stays small.
async function shrink(file: File, maxDim = 900): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read image"))), "image/jpeg", 0.85),
  );
}

export async function uploadImage(file: File, folder: "items" | "logo"): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  const blob = await shrink(file);
  const supabase = createClient();
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("menu-images").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return supabase.storage.from("menu-images").getPublicUrl(path).data.publicUrl;
}
