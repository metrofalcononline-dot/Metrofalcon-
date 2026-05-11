import { MessageCircle } from "lucide-react";
import { CONFIG } from "@/lib/menu-types";
import { formatWhatsAppLink } from "@/lib/utils";
import { useSettings } from "@/lib/menu-store";

export function FloatingWhatsApp() {
  const settings = useSettings();
  const message =
    "Hi! 👋 Welcome to Metrofalcon Restaurant.\n\nPlease share your order or ask for our menu. We're open 24/7!";
  const href = formatWhatsAppLink(settings.whatsapp || CONFIG.whatsappNumber, message);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp to order"
      className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[hsl(142_70%_45%)] text-white shadow-[var(--shadow-elevated)] transition-transform hover:scale-110 active:scale-95"
    >
      <MessageCircle className="h-7 w-7" fill="currentColor" />
      <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-[hsl(142_70%_45%)] opacity-30" />
    </a>
  );
}
