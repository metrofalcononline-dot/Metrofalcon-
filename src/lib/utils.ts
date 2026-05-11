import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Ensure WhatsApp link always includes country code to avoid lookup errors
export function formatWhatsAppLink(phone: string, msg?: string): string {
  let clean = (phone || "").replace(/\D+/g, "");
  // UAE local number starting with 05 (10 digits) -> 9715...
  if (clean.startsWith("05") && clean.length === 10) {
    clean = "971" + clean.substring(1);
  } else if (clean.startsWith("5") && clean.length === 9) {
    clean = "971" + clean;
  } else if (clean.startsWith("00971")) {
    clean = clean.substring(2); // remove 00
  }
  return msg ? `https://wa.me/${clean}?text=${encodeURIComponent(msg)}` : `https://wa.me/${clean}`;
}
