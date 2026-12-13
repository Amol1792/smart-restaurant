// Indian mobile numbers: returns 10 digits or null.
export function cleanPhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d.length === 10 ? d : null;
}

export function whatsappLink(phone: string, message: string) {
  const p = cleanPhone(phone);
  if (!p) return null;
  return `https://wa.me/91${p}?text=${encodeURIComponent(message)}`;
}
