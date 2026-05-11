import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import {
  ShoppingBag,
  ArrowRight,
  Star,
  MapPin,
  Phone,
  Clock,
  Instagram,
  Facebook,
  Bike,
  MessageCircle,
  Home,
  UtensilsCrossed,
  ShoppingCart,
  User,
  ChevronLeft,
  ChevronRight,
  Quote,
  LogOut,
  Receipt,
  Pencil,
  Check,
  X,

} from "lucide-react";
import { CONFIG } from "@/lib/menu-types";
import defaultMapImg from "@/assets/default-map.jpg";
import { useMenu, useSettings } from "@/lib/menu-store";
import { useBanners } from "@/lib/banners-store";
import { useCart, cartCount, cart as cartStore } from "@/lib/cart-store";
import { formatWhatsAppLink } from "@/lib/utils";
import {
  useCustomer,
  setCustomer,
  clearCustomer,
  updateCustomerProfile,
  fetchOrdersByPhone,
  normalizePhone,
  fetchCustomerFromDB,
} from "@/lib/customer-store";
import type { OrderRow } from "@/lib/orders-store";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CartSheet } from "@/components/CartSheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import logo from "@/assets/metrofalcon-logo.png";
import banner1 from "@/assets/banner-1.png";
import banner2 from "@/assets/banner-2.png";
import banner3 from "@/assets/banner-3.png";
import banner4 from "@/assets/banner-4.png";

const HERO_SLIDES = [
  { img: banner1 },
  { img: banner2 },
  { img: banner3 },
  { img: banner4 },
];

const REVIEWS = [
  { name: "Arjun R.", text: "Amazing taste and perfect packing. Biryani was just awesome!", rating: 5 },
  { name: "Sneha P.", text: "Loved the shawarma — fresh, tasty and very satisfying!", rating: 5 },
  { name: "Rahul M.", text: "Great portions, amazing flavors and excellent service.", rating: 5 },
  { name: "Fatima A.", text: "Open 24/7 and always consistent. My go-to place in Dubai!", rating: 5 },
];

const Landing = () => {
  const settings = useSettings();
  const data = useMenu();
  const cart = useCart();
  const cartQty = cartCount(cart);
  const { phone: customerPhone, name: customerName, address: customerAddress } = useCustomer();

  const [profileOpen, setProfileOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  // Always show top header first when navigating to home
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, []);

  // Hero slider — image-only banners (admin can override images)
  const adminBanners = useBanners().filter((b) => b.enabled);
  const heroSlides = useMemo(() => {
    return HERO_SLIDES.map((def, i) => {
      const b = adminBanners.find((x) => x.id === `banner-${i + 1}`);
      return {
        img: b?.imageUrl || def.img,
        linkUrl: b?.linkUrl || "/menu",
      };
    });
  }, [adminBanners]);
  const [heroIdx, setHeroIdx] = useState(0);
  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const id = setInterval(() => setHeroIdx((i) => (i + 1) % heroSlides.length), 4500);
    return () => clearInterval(id);
  }, [heroSlides.length]);
  const hero = heroSlides[heroIdx % heroSlides.length];

  // Reviews slider
  const [revIdx, setRevIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setRevIdx((i) => (i + 1) % REVIEWS.length), 5000);
    return () => clearInterval(id);
  }, []);
  const review = REVIEWS[revIdx];

  // All categories with a sample image from menu data
  const categories = useMemo(() => {
    return data.categories.map((c) => {
      const sample = data.items.find((i) => i.categoryId === c.id && i.imageUrl);
      return { id: c.id, name: c.name, img: sample?.imageUrl };
    });
  }, [data]);

  // Popular dishes — admin-controlled; fall back to first items with images
  const popular = useMemo(() => {
    const flagged = data.items.filter((i) => i.isPopular && i.imageUrl);
    if (flagged.length > 0) return flagged.slice(0, 12);
    return data.items.filter((i) => i.imageUrl).slice(0, 8);
  }, [data]);

  const priceOf = (it: (typeof popular)[number]) =>
    it.hasSizes && it.sizes?.length ? it.sizes[0].price : it.price;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-md bg-card pb-28 shadow-2xl">
        {/* HEADER — logo + name on the left */}
        <header className="flex items-center gap-2 px-3 pt-1 pb-0">
          <Link to="/" className="flex flex-1 items-center gap-1">
            <img src={logo} alt="MetroFalcon logo" className="h-[85px] w-[85px] shrink-0 object-contain" />
            <div className="leading-tight">
              <h1 className="text-lg font-black tracking-tight">
                <span className="text-foreground">METRO</span>{" "}
                <span className="text-primary">FALCON</span>
              </h1>
              <p className="font-serif text-[11px] italic text-muted-foreground">
                Good Food, Good Mood
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            <a
              href="https://www.instagram.com/metrofalcon"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-tr from-pink-500 via-fuchsia-500 to-amber-400 text-white shadow-sm transition-transform hover:scale-110"
            >
              <Instagram className="h-4 w-4" />
            </a>
            <a
              href="https://www.facebook.com/metrofalcon"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1877F2] text-white shadow-sm transition-transform hover:scale-110"
            >
              <Facebook className="h-4 w-4" fill="currentColor" />
            </a>
          </div>
        </header>

        {/* HERO CAROUSEL — sliding banners */}
        <section className="px-3 pt-0">
          <div className="relative overflow-hidden rounded-3xl bg-foreground shadow-[var(--shadow-elevated)]">
            <div
              className="flex transition-transform duration-700 ease-out"
              style={{ transform: `translateX(-${heroIdx * 100}%)` }}
            >
              {heroSlides.map((s, i) => (
                <Link key={i} to={s.linkUrl} className="block w-full shrink-0">
                  <img
                    src={s.img}
                    alt={`MetroFalcon offer banner ${i + 1}`}
                    className="block w-full h-auto object-cover"
                    draggable={false}
                  />
                </Link>
              ))}
            </div>
            <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
              {heroSlides.length > 1 && heroSlides.map((_, i) => (
                <button
                  key={i}
                  onClick={(e) => { e.preventDefault(); setHeroIdx(i); }}
                  aria-label={`Go to slide ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    i === heroIdx ? "w-6 bg-primary" : "w-1.5 bg-white/60"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* QUICK ACTIONS — title only, no subtitle */}
        <section className="px-4 pt-4">
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-primary/30 bg-card p-3 shadow-[var(--shadow-soft)]">
            <QuickAction icon={<Bike className="h-5 w-5" />} title="Fast Delivery" variant="delivery" />
            <a
              href={formatWhatsAppLink(settings.whatsapp || CONFIG.whatsappNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className="contents"
            >
              <QuickAction icon={<MessageCircle className="h-5 w-5" />} title="WhatsApp" variant="whatsapp" />
            </a>
            <a href={`tel:${settings.phone.replace(/\s+/g, "")}`} className="contents">
              <QuickAction icon={<Phone className="h-5 w-5" />} title="Call to Order" variant="call" />
            </a>
          </div>
        </section>

        {/* ALL CATEGORIES */}
        <SectionHeading title="ALL CATEGORIES" />
        <section className="px-4">
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/menu#${c.id}`}
                className="group snap-start shrink-0 basis-[28%] rounded-2xl bg-card p-1.5 shadow-[var(--shadow-soft)] ring-1 ring-border/60 transition-transform hover:-translate-y-1"
              >
                <div className="aspect-square overflow-hidden rounded-xl bg-muted">
                  {c.img ? (
                    <img
                      src={c.img}
                      alt={c.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <UtensilsCrossed className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <p className="mt-2 px-1 pb-1 text-center text-[11px] font-extrabold uppercase tracking-wide text-foreground">
                  {c.name}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* POPULAR DISHES */}
        <SectionHeading title="POPULAR DISHES" />
        <section className="px-4">
          {popular.length === 0 ? (
            <p className="px-1 text-center text-xs text-muted-foreground">
              No popular dishes selected yet. Mark items as popular from the admin panel.
            </p>
          ) : (
            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {popular.map((it) => {
                const sizeLabel = it.hasSizes && it.sizes?.length ? it.sizes[0].label : undefined;
                const unitPrice = priceOf(it);
                const addToCart = () => {
                  cartStore.add(
                    {
                      key: it.id + (sizeLabel ? `:${sizeLabel}` : ""),
                      itemId: it.id,
                      name: it.name,
                      sizeLabel,
                      unitPrice,
                    },
                    1,
                  );
                };
                return (
                  <article
                    key={it.id}
                    onClick={addToCart}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        addToCart();
                      }
                    }}
                    className="snap-start shrink-0 basis-[44%] cursor-pointer overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-border/60 transition-transform active:scale-[0.97]"
                  >
                    <div className="aspect-square overflow-hidden bg-muted">
                      <img
                        src={it.imageUrl}
                        alt={it.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <h4 className="line-clamp-1 text-sm font-bold text-foreground">{it.name}</h4>
                      <p className="mt-0.5 text-base font-extrabold text-primary">
                        {CONFIG.currency} {unitPrice.toFixed(2)}
                      </p>
                      <div className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-primary py-1.5 text-xs font-bold tracking-wider text-primary-foreground">
                        ADD <ShoppingCart className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* CUSTOMER REVIEWS */}
        <SectionHeading title="CUSTOMER REVIEWS" />
        <section className="px-4">
          <div className="relative rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-border/60">

            <div className="flex items-start gap-3 px-6">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary font-bold">
                {review.name.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-foreground">{review.name}</p>
                  <Quote className="h-5 w-5 -scale-x-100 text-primary/60" />
                </div>
                <div className="mt-0.5 flex gap-0.5">
                  {Array.from({ length: review.rating }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-primary text-primary" />
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-foreground/80">"{review.text}"</p>
              </div>
            </div>

            <div className="mt-4 flex justify-center gap-1.5">
              {REVIEWS.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setRevIdx(i)}
                  aria-label={`Review ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    i === revIdx ? "w-6 bg-primary" : "w-1.5 bg-primary/30"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* MAP + CONTACT */}
        <section className="px-4 pt-6">
          <div className="overflow-hidden rounded-2xl border border-primary/30 bg-card shadow-[var(--shadow-soft)]">
            <div className="grid grid-cols-2 gap-0">
              <a
                href={settings.locationUrl || `https://www.google.com/maps?q=${encodeURIComponent(settings.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="relative flex aspect-square items-center justify-center overflow-hidden bg-primary/10"
                aria-label="Open location in Google Maps"
              >
                <img
                  src={defaultMapImg}
                  alt="Map preview"
                  loading="lazy"
                  width={768}
                  height={768}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <MapPin className="relative h-12 w-12 text-primary drop-shadow-md" />
              </a>
              <ul className="flex flex-col justify-center gap-3 p-3 text-xs">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="leading-snug text-foreground">{settings.address}</span>
                </li>
                <li className="flex items-start gap-2">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <a
                    href={`tel:${settings.phone.replace(/\s+/g, "")}`}
                    className="font-semibold text-foreground hover:underline"
                  >
                    {settings.phone}
                  </a>
                </li>
                <li className="flex items-start gap-2">
                  <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="font-semibold text-foreground">
                    WhatsApp
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="text-foreground">{settings.hours}</span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      {/* BOTTOM NAV */}
      <nav className="fixed inset-x-0 bottom-0 z-40">
        <div className="mx-auto max-w-md">
          <div className="relative flex items-end justify-around border-t border-border bg-card/95 px-3 pb-2 pt-2 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.15)] backdrop-blur">
            <BottomTab icon={<Home className="h-5 w-5" />} label="Home" active />
            <BottomTab to="/menu" icon={<UtensilsCrossed className="h-5 w-5" />} label="Menu" />

            {/* Center elevated Order Now */}
            <Link
              to="/menu"
              aria-label="Order now"
              className="-mt-7 flex h-16 w-16 flex-col items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-elevated)] ring-4 ring-card transition-transform hover:scale-105 active:scale-95"
            >
              <ShoppingBag className="h-5 w-5" />
              <span className="text-[9px] font-bold tracking-wide">ORDER</span>
            </Link>

            <BottomTab
              onClick={() => setCartOpen(true)}
              icon={<ShoppingCart className="h-5 w-5" />}
              label="Cart"
              badge={cartQty}
            />
            <BottomTab
              icon={<User className="h-5 w-5" />}
              label="Profile"
              onClick={() => setProfileOpen(true)}
            />
          </div>
        </div>
      </nav>

      <ProfileSheet
        open={profileOpen}
        onOpenChange={setProfileOpen}
        phone={customerPhone}
        name={customerName}
        address={customerAddress}
        onOpenCart={() => {
          setProfileOpen(false);
          setCartOpen(true);
        }}
      />
      <CartSheet open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  );
};

function QuickAction({
  icon,
  title,
  variant,
}: {
  icon: React.ReactNode;
  title: string;
  variant?: "delivery" | "whatsapp" | "call";
}) {
  const bg =
    variant === "whatsapp"
      ? "bg-[#25D366]"
      : variant === "call"
      ? "bg-blue-500"
      : "bg-primary";
  const anim =
    variant === "delivery"
      ? "animate-qa-ride"
      : variant === "whatsapp"
      ? "animate-qa-pulse"
      : variant === "call"
      ? "animate-qa-ring"
      : "";
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary-foreground shadow-md ${bg} ${anim}`}
      >
        {icon}
      </span>
      <p className="text-center text-[11px] font-bold leading-tight text-foreground">{title}</p>
    </div>
  );
}

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-center gap-3 px-4 pt-7 pb-3">
      <span className="text-primary">≈</span>
      <span className="h-px w-8 bg-primary/40" />
      <h2 className="text-sm font-extrabold tracking-[0.2em] text-foreground">{title}</h2>
      <span className="h-px w-8 bg-primary/40" />
      <span className="text-primary">≈</span>
    </div>
  );
}

function BottomTab({
  icon,
  label,
  to,
  active,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  to?: string;
  active?: boolean;
  badge?: number;
  onClick?: () => void;
}) {
  const inner = (
    <div className="relative flex flex-1 flex-col items-center gap-0.5 py-1">
      <span className={active ? "text-primary" : "text-foreground/70"}>{icon}</span>
      <span
        className={`text-[10px] font-semibold ${active ? "text-primary" : "text-foreground/70"}`}
      >
        {label}
      </span>
      {badge && badge > 0 ? (
        <span className="absolute -top-0.5 right-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
          {badge}
        </span>
      ) : null}
    </div>
  );
  if (to) {
    return (
      <Link to={to} className="flex flex-1 justify-center">
        {inner}
      </Link>
    );
  }
  return (
    <button onClick={onClick} className="flex flex-1 justify-center">
      {inner}
    </button>
  );
}

function ProfileSheet({
  open,
  onOpenChange,
  phone,
  name,
  address,
  onOpenCart,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  phone: string | null;
  name: string | null;
  address: string | null;
  onOpenCart: () => void;
}) {
  const [phoneInput, setPhoneInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [addressInput, setAddressInput] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");

  useEffect(() => {
    let isMounted = true;
    if (!open || !phone) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchCustomerFromDB(phone).finally(() => {
      fetchOrdersByPhone(phone)
        .then((res) => {
          if (isMounted) {
            setOrders(res);
            // Auto-fill missing profile details from previous orders
            if (res.length > 0 && (!name || !address)) {
              const bestName = name || res.find((o) => o.customer_name?.trim())?.customer_name || undefined;
              const lastDelivery = res.find((o) => o.order_type === "delivery" && (o.apartment || o.street));
              let bestAddress = address;
              if (!bestAddress && lastDelivery) {
                bestAddress = `${lastDelivery.apartment?.trim() || ""} ${lastDelivery.street?.trim() || ""}`.trim() || undefined;
              }
              if ((!name && bestName) || (!address && bestAddress)) {
                setCustomer(phone, bestName, bestAddress);
              }
            }
          }
        })
        .catch((err) => {
          console.error("Order fetch error", err);
          if (isMounted) toast.error("Could not load order history");
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    });
    return () => {
      isMounted = false;
    };
  }, [open, phone]);

  useEffect(() => {
    if (!editing) {
      setEditName(name ?? "");
      setEditAddress(address ?? "");
    }
  }, [name, address, editing]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizePhone(phoneInput.trim());
    const digits = clean.replace(/\D+/g, "");
    if (digits.length < 8) {
      toast.error("Phone number must have at least 8 digits");
      return;
    }
    setCustomer(
      clean,
      nameInput.trim() || undefined,
      addressInput.trim() || undefined
    );
    toast.success("Welcome!");
    setPhoneInput("");
    setNameInput("");
    setAddressInput("");
  };

  const saveProfile = () => {
    updateCustomerProfile({ name: editName, address: editAddress });
    setEditing(false);
    toast.success("Profile updated");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[100dvh] max-h-[100dvh] w-full overflow-y-auto rounded-none p-0 [&>button]:hidden">
        <SheetHeader className="sticky top-0 z-10 border-b border-border bg-background px-4 pb-3 pt-4">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="text-left text-base">
              {phone ? "My Profile" : "Sign in with phone"}
            </SheetTitle>
            <div className="flex items-center gap-1.5">
              <Link
                to="/"
                onClick={() => onOpenChange(false)}
                aria-label="Home"
                className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <Home className="h-4 w-4" />
                Home
              </Link>
              <Link
                to="/menu"
                onClick={() => onOpenChange(false)}
                aria-label="Menu"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
              >
                <UtensilsCrossed className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={onOpenCart}
                aria-label="Cart"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
              >
                <ShoppingCart className="h-4 w-4" />
              </button>
            </div>
          </div>
        </SheetHeader>

        {!phone ? (
          <form onSubmit={handleLogin} className="mt-4 space-y-3 px-4 pb-6">
            <p className="text-center text-xs text-muted-foreground">
              Enter your phone number (at least 8 digits) to view your past orders. No password required.
            </p>
            <div>
              <label className="text-xs font-semibold text-foreground">Name (optional)</label>
              <Input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your name"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground">Phone number</label>
              <Input
                type="tel"
                inputMode="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                onBlur={() => setPhoneInput(normalizePhone(phoneInput))}
                placeholder="971 50 000 0000"
                className="mt-1"
                autoFocus
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground">Delivery address (optional)</label>
              <Input
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                placeholder="Street, building, apartment"
                className="mt-1"
              />
            </div>
            <Button type="submit" className="h-11 w-full rounded-full">
              Continue
            </Button>
          </form>
        ) : (
          <div className="mt-4 space-y-4 px-4 pb-6">
            <div className="rounded-2xl border border-border bg-card p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <User className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {name || "Customer"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{phone}</p>
                  </div>
                </div>
                {!editing ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(true)}
                    aria-label="Edit profile"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>

              {editing ? (
                <div className="mt-3 space-y-2">
                  <div>
                    <label className="text-[11px] font-semibold text-foreground">Name</label>
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Your name"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-foreground">Address</label>
                    <Input
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="Street, building, apartment"
                      className="mt-1"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" className="flex-1 rounded-full" onClick={saveProfile}>
                      <Check className="mr-1 h-4 w-4" /> Save
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 rounded-full"
                      onClick={() => setEditing(false)}
                    >
                      <X className="mr-1 h-4 w-4" /> Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 rounded-xl bg-muted/40 p-2.5">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <p className="text-xs leading-snug text-foreground">
                      {address || (
                        <span className="italic text-muted-foreground">
                          No saved address. Tap edit to add one.
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearCustomer();
                  toast.success("Signed out");
                }}
                className="mt-2 w-full text-destructive"
              >
                <LogOut className="mr-1 h-4 w-4" /> Sign out
              </Button>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2">
                <Receipt className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-extrabold tracking-wide text-foreground">
                  ORDER HISTORY
                </h3>
              </div>
              {loading ? (
                <p className="py-6 text-center text-xs text-muted-foreground">Loading…</p>
              ) : orders.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No past orders found for this phone number.
                </p>
              ) : (
                <ul className="space-y-2">
                  {orders.map((o) => (
                    <li
                      key={o.id}
                      className="rounded-xl border border-border bg-card p-3 shadow-[var(--shadow-soft)]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                          {o.order_type}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(o.created_at).toLocaleString()}
                        </span>
                      </div>
                      <ul className="mt-1.5 space-y-0.5 text-xs text-foreground/80">
                        {o.items.map((it, i) => (
                          <li key={i} className="flex justify-between gap-2">
                            <span className="truncate">
                              {it.qty}× {it.name}
                              {it.sizeLabel ? ` (${it.sizeLabel})` : ""}
                            </span>
                            <span className="shrink-0 font-medium">
                              {o.currency} {(it.unitPrice * it.qty).toFixed(2)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                        <span className="text-xs font-bold">Total</span>
                        <span className="text-sm font-extrabold text-primary">
                          {o.currency} {Number(o.total).toFixed(2)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default Landing;
