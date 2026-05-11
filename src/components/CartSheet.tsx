import { useEffect, useState } from "react";
import { X, Plus, Minus, MapPin, Loader2, MessageCircle } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCart, cart, cartTotal } from "@/lib/cart-store";
import { useSettings } from "@/lib/menu-store";
import { createOrder } from "@/lib/orders-store";
import { normalizePhone, setCustomer, getCustomerName, getCustomerPhone, getDeliveryAddress, saveDeliveryAddress, getCustomerAddress } from "@/lib/customer-store";
import { CONFIG } from "@/lib/menu-types";
import { toast } from "sonner";
import logo from "@/assets/metrofalcon-logo.png";
import { formatWhatsAppLink } from "@/lib/utils";

type OrderType = "delivery" | "takeaway";

export function CartSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const lines = useCart();
  const settings = useSettings();
  const total = cartTotal(lines);
  const [stage, setStage] = useState<"cart" | "checkout">("cart");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [street, setStreet] = useState("");
  const [apartment, setApartment] = useState("");
  const [notes, setNotes] = useState("");
  const [orderType, setOrderType] = useState<OrderType>("delivery");
  const [locating, setLocating] = useState(false);

  // Prefill from saved customer profile when cart opens
  useEffect(() => {
    if (!open) return;
    const savedName = getCustomerName();
    const savedPhone = getCustomerPhone();
    const addr = getDeliveryAddress();
    const profileAddr = getCustomerAddress();
    setName((n) => n || savedName || "");
    setPhone((p) => p || savedPhone || "");
    setStreet((s) => s || addr.street || profileAddr || "");
    setApartment((a) => a || addr.apartment || "");
    setLocation((l) => l || addr.location || "");
  }, [open]);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation not supported");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocation(`https://maps.google.com/?q=${latitude},${longitude}`);
        setLocating(false);
        toast.success("Location detected");
      },
      () => {
        setLocating(false);
        toast.error("Could not get location");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const sendWhatsApp = async () => {
    if (!name.trim() || !phone.trim()) {
      toast.error("Please enter name and phone");
      return;
    }
    if (orderType === "delivery" && !apartment.trim()) {
      toast.error("Please enter apartment/building name");
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    const orderAddress = orderType === "delivery" ? `${apartment.trim()} ${street.trim()}`.trim() : "";
    
    // Remember this customer so their order history is accessible
    setCustomer(
      normalizedPhone,
      name.trim() || undefined,
      orderAddress || undefined
    );
    if (orderType === "delivery") {
      saveDeliveryAddress({ street: street.trim(), apartment: apartment.trim(), location: location.trim() });
    }

    try {
      await createOrder({
        customer_name: name.trim(),
        customer_phone: normalizedPhone,
        order_type: orderType,
        street: street.trim(),
        apartment: apartment.trim(),
        location_url: location.trim(),
        notes: notes.trim(),
        lines,
        total,
        currency: CONFIG.currency,
      });
    } catch (e) {
      console.error(e);
      toast.error("Could not save order, but opening WhatsApp anyway");
    }

    const lineItems = lines
      .map((l) => {
        const sz = l.sizeLabel ? ` (${l.sizeLabel})` : "";
        return `• ${l.name}${sz} × ${l.qty} — ${(l.unitPrice * l.qty).toFixed(0)} ${CONFIG.currency}`;
      })
      .join("\n");

    const addressLines = [
      street.trim() && `*Street:* ${street.trim()}`,
      apartment.trim() && `*Apartment:* ${apartment.trim()}`,
      location.trim() && `*Location:* ${location.trim()}`,
    ]
      .filter(Boolean)
      .join("\n");

    const msg =
      `🍽️ *${CONFIG.restaurantName}* — ${CONFIG.city}\n` +
      `_New Order_\n\n` +
      `*Customer:* ${name}\n` +
      `*Phone:* ${phone}\n` +
      `*Type:* ${orderType === "delivery" ? "Delivery 🛵" : "Takeaway 🥡"}\n` +
      (orderType === "delivery" && addressLines ? `${addressLines}\n` : "") +
      `\n*Items:*\n${lineItems}\n\n` +
      `*Total: ${total.toFixed(0)} ${CONFIG.currency}*\n` +
      (notes.trim() ? `\n*Notes:* ${notes.trim()}\n` : "") +
      `\n———\n` +
      `📍 ${settings.address}\n` +
      `📞 ${settings.phone}`;

    const waNumber = settings.whatsapp || CONFIG.whatsappNumber;
    const url = formatWhatsAppLink(waNumber, msg);
    window.open(url, "_blank");
    cart.clear();
    onOpenChange(false);
    setStage("cart");
    setName("");
    setPhone("");
    setLocation("");
    setStreet("");
    setApartment("");
    setNotes("");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="flex h-[92vh] flex-col rounded-t-3xl p-0">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="text-left text-lg">
            {stage === "cart" ? "Your Order" : "Checkout"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {stage === "cart" ? (
            lines.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Your cart is empty.</p>
            ) : (
              <ul className="space-y-3">
                {lines.map((l) => (
                  <li
                    key={l.key}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{l.name}</p>
                      {l.sizeLabel && <p className="text-xs text-muted-foreground">{l.sizeLabel}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {l.unitPrice} {CONFIG.currency} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-full border border-border">
                      <button
                        onClick={() => cart.dec(l.key)}
                        className="flex h-7 w-7 items-center justify-center"
                        aria-label="Decrease"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-semibold">{l.qty}</span>
                      <button
                        onClick={() => cart.inc(l.key)}
                        className="flex h-7 w-7 items-center justify-center"
                        aria-label="Increase"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      onClick={() => cart.remove(l.key)}
                      className="text-muted-foreground"
                      aria-label="Remove"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="John Doe" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setPhone(normalizePhone(phone))} placeholder="971 50 000 0000" className="mt-1" />
              </div>
              <div>
                <Label>Order type</Label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {(["delivery", "takeaway"] as OrderType[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => setOrderType(t)}
                      className={
                        "rounded-xl border px-3 py-3 text-sm font-medium capitalize transition-colors " +
                        (orderType === t
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground")
                      }
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              {orderType === "delivery" && (
                <>
                  <div>
                    <Label htmlFor="street">Street no. <span className="text-xs text-muted-foreground">(optional)</span></Label>
                    <Input id="street" value={street} onChange={(e) => setStreet(e.target.value)} placeholder="e.g. Street 12" className="mt-1" />
                  </div>
                  <div>
                    <Label htmlFor="apt">Apartment / Building name</Label>
                    <Input id="apt" value={apartment} onChange={(e) => setApartment(e.target.value)} placeholder="e.g. Al Falah Tower, Apt 502" className="mt-1" />
                  </div>
                  <div>
                    <Label htmlFor="loc">Maps link <span className="text-xs text-muted-foreground">(optional)</span></Label>
                    <div className="mt-1 flex gap-2">
                      <Input id="loc" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Google Maps link" />
                      <Button type="button" variant="outline" onClick={detectLocation} disabled={locating} className="shrink-0">
                        {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </>
              )}
              <div>
                <Label htmlFor="notes">Additional comments <span className="text-xs text-muted-foreground">(optional)</span></Label>
                <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any special requests or notes for your order" className="mt-1 min-h-[80px]" />
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border bg-background px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-xl font-bold text-primary">
              {total.toFixed(0)} {CONFIG.currency}
            </span>
          </div>
          {stage === "cart" ? (
            <Button
              className="h-12 w-full rounded-full bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/90"
              disabled={lines.length === 0}
              onClick={() => setStage("checkout")}
            >
              Checkout
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button variant="outline" className="h-12 rounded-full" onClick={() => setStage("cart")}>
                Back
              </Button>
              <Button
                className="h-12 flex-1 gap-2 rounded-full bg-[#25D366] text-base font-semibold text-white hover:bg-[#1ebe57]"
                onClick={sendWhatsApp}
              >
                <img src={logo} alt="" className="h-5 w-5 rounded-full bg-white p-0.5 object-contain" />
                <MessageCircle className="h-5 w-5" />
                Send via WhatsApp
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
