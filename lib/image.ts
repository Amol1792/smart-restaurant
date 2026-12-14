import { createClient } from "@/lib/supabase/client";

// Every uploaded picture is centre-cropped and resized to the same fixed size,
// whatever the original shape or resolution, so the menu always looks tidy.
export const IMAGE_SIZE = { items: 800, logo: 400 } as const; // square, in pixels

async function fitSquare(file: File, size: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height); // biggest centred square
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  return await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read image"))), "image/jpeg", 0.85),
  );
}

export async function uploadImage(file: File, folder: "items" | "logo"): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  const blob = await fitSquare(file, IMAGE_SIZE[folder]);
  const supabase = createClient();
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("menu-images").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return supabase.storage.from("menu-images").getPublicUrl(path).data.publicUrl;
}
