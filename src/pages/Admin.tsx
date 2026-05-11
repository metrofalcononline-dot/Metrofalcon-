import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, Download, Upload, ArrowLeft, ImagePlus, X, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  refreshMenu,
  refreshSettings,
  saveMenu,
  saveSettings,
  upsertCategory,
  deleteCategory as dbDeleteCategory,
  upsertItem,
  deleteItem as dbDeleteItem,
  uploadImage,
} from "@/lib/menu-store";
import { useBanners, upsertBanner, type OfferBanner } from "@/lib/banners-store";
import { listOrders, updateOrderStatus, type OrderRow, type OrderStatus } from "@/lib/orders-store";
import { fetchAllCustomers } from "@/lib/customer-store";
import type { Category, MenuData, MenuItem, Settings } from "@/lib/menu-types";
import { CONFIG, DEFAULT_SETTINGS } from "@/lib/menu-types";
import { toast } from "sonner";
import { formatWhatsAppLink } from "@/lib/utils";

// Compress to JPEG blob for storage upload (keeps file small)
async function compressImage(file: File, maxDim = 1280, quality = 0.82): Promise<File> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("read failed"));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("load failed"));
    i.src = dataUrl;
  });
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, w, h);
  const blob: Blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", quality),
  );
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

const AdminPage = () => {
  const [authed, setAuthed] = useState(false);
  const [pwd, setPwd] = useState("");
  const [data, setData] = useState<MenuData>({ categories: [], items: [] });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [tab, setTab] = useState<"menu" | "orders" | "settings" | "customers">(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "orders" || t === "settings" || t === "menu" || t === "customers") return t;
    }
    return "menu";
  });

  useEffect(() => {
    document.title = "Admin — MetroFalcon";
    if (typeof window !== "undefined" && sessionStorage.getItem("mf_admin") === "1") {
      setAuthed(true);
    }
    refreshMenu().then(setData).catch(() => toast.error("Failed to load menu"));
    refreshSettings().then(setSettings).catch(() => toast.error("Failed to load settings"));
    const onMenu = () => refreshMenu().then(setData).catch(() => undefined);
    const onSettings = () => refreshSettings().then(setSettings).catch(() => undefined);
    window.addEventListener("metrofalcon:menu-updated", onMenu);
    window.addEventListener("metrofalcon:settings-updated", onSettings);
    return () => {
      window.removeEventListener("metrofalcon:menu-updated", onMenu);
      window.removeEventListener("metrofalcon:settings-updated", onSettings);
    };
  }, []);

  const persistSettings = async (next: Settings) => {
    setSettings(next);
    try {
      await saveSettings(next);
    } catch (e) {
      console.error(e);
      toast.error("Could not save settings");
    }
  };

  const addCategory = async () => {
    const name = prompt("Category name?");
    if (!name) return;
    const id =
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `cat-${Date.now()}`;
    if (data.categories.some((c) => c.id === id)) return toast.error("Category already exists");
    try {
      await upsertCategory({ id, name, sort_order: data.categories.length });
    } catch { toast.error("Could not add category"); }
  };
  const renameCategory = async (c: Category) => {
    const name = prompt("New name", c.name);
    if (!name) return;
    try { await upsertCategory({ id: c.id, name }); } catch { toast.error("Could not rename"); }
  };
  const deleteCategory = async (c: Category) => {
    if (!confirm(`Delete "${c.name}" and all its items?`)) return;
    try { await dbDeleteCategory(c.id); } catch { toast.error("Could not delete"); }
  };

  const addItem = async (categoryId: string) => {
    const name = prompt("Item name?");
    if (!name) return;
    const priceStr = prompt("Price (AED)?", "0");
    if (priceStr === null) return;
    const price = Number(priceStr) || 0;
    const item: MenuItem = {
      id: `i-${Date.now()}`,
      categoryId,
      name,
      price,
      hasSizes: false,
    };
    try { await upsertItem(item); } catch { toast.error("Could not add item"); }
  };
  const updateItem = async (id: string, patch: Partial<MenuItem>) => {
    const existing = data.items.find((i) => i.id === id);
    if (!existing) return;
    const next = { ...existing, ...patch };
    setData({ ...data, items: data.items.map((i) => (i.id === id ? next : i)) });
    try { await upsertItem(next); } catch { toast.error("Could not save item"); }
  };
  const deleteItem = async (id: string) => {
    if (!confirm("Delete this item?")) return;
    try { await dbDeleteItem(id); } catch { toast.error("Could not delete"); }
  };
  const toggleSizes = async (item: MenuItem) => {
    if (!item.hasSizes) {
      await updateItem(item.id, {
        hasSizes: true,
        sizes: item.sizes ?? [
          { label: "Small", price: item.price || 0 },
          { label: "Medium", price: item.price || 0 },
          { label: "Large", price: item.price || 0 },
        ],
      });
    } else {
      await updateItem(item.id, { hasSizes: false });
    }
  };
  const updateSize = async (item: MenuItem, idx: number, patch: { label?: string; price?: number }) => {
    const sizes = (item.sizes ?? []).map((s, i) => (i === idx ? { ...s, ...patch } : s));
    await updateItem(item.id, { sizes });
  };

  const handleItemImageFile = async (item: MenuItem, file: File) => {
    try {
      toast.loading("Uploading image…", { id: "img-up" });
      const compressed = await compressImage(file);
      const url = await uploadImage(compressed, "items");
      await updateItem(item.id, { imageUrl: url });
      toast.success("Image uploaded", { id: "img-up" });
    } catch (e) {
      console.error(e);
      toast.error("Could not upload image", { id: "img-up" });
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ menu: data, settings }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "metrofalcon-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  const importJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        let menu: MenuData | null = null;
        if (parsed.menu && parsed.menu.categories) {
          menu = parsed.menu as MenuData;
          if (parsed.settings) await persistSettings({ ...DEFAULT_SETTINGS, ...parsed.settings });
        } else if (parsed.categories && parsed.items) {
          menu = parsed as MenuData;
        } else {
          throw new Error("Invalid file");
        }
        await saveMenu(menu);
        toast.success("Data imported");
      } catch {
        toast.error("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  };

  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <h1 className="text-xl font-bold">Admin Login</h1>
          <p className="mt-1 text-sm text-muted-foreground">Enter the admin password.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pwd === CONFIG.adminPassword) {
                sessionStorage.setItem("mf_admin", "1");
                setAuthed(true);
              } else toast.error("Wrong password");
            }}
            className="mt-4 space-y-3"
          >
            <Input
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              placeholder="Password"
            />
            <Button type="submit" className="h-11 w-full rounded-full">
              Sign in
            </Button>
          </form>
          <Link
            to="/"
            className="mt-4 block text-center text-sm text-muted-foreground hover:text-foreground"
          >
            ← Back to menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-16">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-sm font-medium text-foreground">
            <ArrowLeft className="h-4 w-4" /> Menu
          </Link>
          <h1 className="text-base font-bold">Admin</h1>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={exportJson} title="Export JSON">
              <Download className="h-4 w-4" />
            </Button>
            <label>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importJson(f);
                  e.target.value = "";
                }}
              />
              <span className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-input bg-background px-3 text-sm">
                <Upload className="h-4 w-4" />
              </span>
            </label>
          </div>
        </div>

        <div className="mx-auto mt-3 flex max-w-3xl flex-wrap justify-center gap-2">
          {(["menu", "orders", "customers", "settings"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={
                "flex-1 rounded-full border px-3 py-1.5 text-sm font-medium capitalize transition-colors " +
                (tab === t
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground")
              }
            >
              {t}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5">
        {tab === "settings" ? (
          <SettingsPanel settings={settings} onChange={persistSettings} />
        ) : tab === "orders" ? (
          <OrdersPanel />
        ) : tab === "customers" ? (
          <CustomersPanel />
        ) : (
          <>
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-lg font-bold">Categories & Items</h2>
              <Button onClick={addCategory} size="sm" className="rounded-full">
                <Plus className="mr-1 h-4 w-4" /> Category
              </Button>
            </div>

            {data.categories.length === 0 && (
              <p className="text-sm text-muted-foreground">No categories yet.</p>
            )}

            <div className="space-y-6">
              {data.categories.map((cat) => {
                const catItems = data.items.filter((i) => i.categoryId === cat.id);
                return (
                  <section key={cat.id} className="rounded-2xl border border-border bg-card p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <button onClick={() => renameCategory(cat)} className="text-left">
                        <h3 className="text-base font-bold">{cat.name}</h3>
                        <p className="text-xs text-muted-foreground">tap to rename</p>
                      </button>
                      <div className="flex gap-1">
                        <Button size="sm" onClick={() => addItem(cat.id)} className="rounded-full">
                          <Plus className="mr-1 h-4 w-4" /> Item
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => deleteCategory(cat)} title="Delete category">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {catItems.map((item) => (
                        <ItemEditor
                          key={item.id}
                          item={item}
                          onUpdate={(p) => updateItem(item.id, p)}
                          onDelete={() => deleteItem(item.id)}
                          onToggleSizes={() => toggleSizes(item)}
                          onUpdateSize={(idx, p) => updateSize(item, idx, p)}
                          onUploadImage={(f) => handleItemImageFile(item, f)}
                        />
                      ))}
                      {catItems.length === 0 && (
                        <p className="text-xs text-muted-foreground">No items yet.</p>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            <p className="mt-8 text-center text-xs text-muted-foreground">
              Changes apply live on the menu page. Use Export to download a JSON backup.
            </p>
          </>
        )}
      </main>
    </div>
  );
};

function ItemEditor({
  item,
  onUpdate,
  onDelete,
  onToggleSizes,
  onUpdateSize,
  onUploadImage,
}: {
  item: MenuItem;
  onUpdate: (p: Partial<MenuItem>) => void;
  onDelete: () => void;
  onToggleSizes: () => void;
  onUpdateSize: (idx: number, p: { label?: string; price?: number }) => void;
  onUploadImage: (f: File) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState(item.imageUrl ?? "");
  const [nameDraft, setNameDraft] = useState(item.name);
  const [priceDraft, setPriceDraft] = useState(String(item.price));

  useEffect(() => { setUrlInput(item.imageUrl ?? ""); }, [item.imageUrl]);
  useEffect(() => { setNameDraft(item.name); }, [item.name]);
  useEffect(() => { setPriceDraft(String(item.price)); }, [item.price]);

  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <div className="flex items-start gap-2">
        <Input
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={() => { if (nameDraft !== item.name) onUpdate({ name: nameDraft }); }}
          className="flex-1"
        />
        <Button size="sm" variant="ghost" onClick={onDelete}>
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </div>

      <div className="mt-3 space-y-2 rounded-lg border border-dashed border-border p-2">
        <Label className="text-xs text-muted-foreground">Image</Label>
        <div className="flex items-start gap-2">
          {item.imageUrl ? (
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md border border-border">
              <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onUpdate({ imageUrl: undefined })}
                className="absolute right-0 top-0 rounded-bl-md bg-background/90 p-0.5 text-destructive"
                aria-label="Remove image"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
              <ImagePlus className="h-5 w-5" />
            </div>
          )}
          <div className="flex-1 space-y-1.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadImage(f);
                e.target.value = "";
              }}
            />
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-8 w-full text-xs"
            >
              Upload from device
            </Button>
            <Input
              placeholder="…or paste image URL"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onBlur={() => {
                if (urlInput !== (item.imageUrl ?? "")) {
                  onUpdate({ imageUrl: urlInput.trim() || undefined });
                }
              }}
              className="h-8 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Label className="text-sm">Has sizes</Label>
        <Switch checked={item.hasSizes} onCheckedChange={onToggleSizes} />
      </div>

      <div className="mt-2 flex items-center justify-between">
        <Label className="text-sm">Show in Popular Dishes</Label>
        <Switch
          checked={!!item.isPopular}
          onCheckedChange={(v) => onUpdate({ isPopular: v })}
        />
      </div>

      {!item.hasSizes ? (
        <div className="mt-3">
          <Label className="text-xs text-muted-foreground">Price (AED)</Label>
          <Input
            type="number"
            inputMode="decimal"
            value={priceDraft}
            onChange={(e) => setPriceDraft(e.target.value)}
            onBlur={() => {
              const n = Number(priceDraft) || 0;
              if (n !== item.price) onUpdate({ price: n });
            }}
            className="mt-1"
          />
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {(item.sizes ?? []).map((s, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Input
                value={s.label}
                onChange={(e) => onUpdateSize(idx, { label: e.target.value })}
                className="flex-1"
              />
              <Input
                type="number"
                inputMode="decimal"
                value={s.price}
                onChange={(e) => onUpdateSize(idx, { price: Number(e.target.value) || 0 })}
                className="w-24"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SettingsPanel({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(settings);
  useEffect(() => { setDraft(settings); }, [settings]);

  const uploadLogo = async (file: File) => {
    try {
      toast.loading("Uploading logo…", { id: "logo-up" });
      const compressed = await compressImage(file, 512, 0.9);
      const url = await uploadImage(compressed, "logo");
      onChange({ ...settings, logoUrl: url });
      toast.success("Logo updated", { id: "logo-up" });
    } catch (e) {
      console.error(e);
      toast.error("Could not upload logo", { id: "logo-up" });
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">Logo</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Shown in the menu header and footer. Square images work best.
        </p>
        <div className="mt-4 flex items-center gap-4">
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt="Logo preview"
              className="h-20 w-20 rounded-xl border border-border object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
              <ImagePlus className="h-6 w-6" />
            </div>
          )}
          <div className="flex flex-1 flex-col gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadLogo(f);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              className="rounded-full"
            >
              <Upload className="mr-2 h-4 w-4" /> Upload logo
            </Button>
            {settings.logoUrl && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => onChange({ ...settings, logoUrl: "" })}
                className="rounded-full text-destructive"
              >
                Remove logo
              </Button>
            )}
          </div>
        </div>
        <div className="mt-4">
          <Label htmlFor="logoUrl" className="text-xs text-muted-foreground">
            …or paste a logo URL
          </Label>
          <Input
            id="logoUrl"
            placeholder="https://…"
            value={settings.logoUrl ?? ""}
            onChange={(e) => onChange({ ...settings, logoUrl: e.target.value })}
            className="mt-1"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">Restaurant details</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Shown in the footer and included in WhatsApp orders.
        </p>
        <div className="mt-4 space-y-4">
          <div>
            <Label htmlFor="address">Address</Label>
            <Textarea
              id="address"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              onBlur={() => { if (draft.address !== settings.address) onChange(draft); }}
              className="mt-1"
              rows={2}
            />
          </div>
          <div>
            <Label htmlFor="phone">Phone (call)</Label>
            <Input
              id="phone"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              onBlur={() => { if (draft.phone !== settings.phone) onChange(draft); }}
              className="mt-1"
              placeholder="+971 55 668 2949"
            />
          </div>
          <div>
            <Label htmlFor="whatsapp">WhatsApp number</Label>
            <Input
              id="whatsapp"
              value={draft.whatsapp}
              onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })}
              onBlur={() => { if (draft.whatsapp !== settings.whatsapp) onChange(draft); }}
              className="mt-1"
              placeholder="971556682949 (digits only, with country code)"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Can be different from the phone number. Use digits only with country code, no “+”.
            </p>
          </div>
          <div>
            <Label htmlFor="locationUrl">Location (Google Maps link)</Label>
            <Input
              id="locationUrl"
              value={draft.locationUrl}
              onChange={(e) => setDraft({ ...draft, locationUrl: e.target.value })}
              onBlur={() => { if (draft.locationUrl !== settings.locationUrl) onChange(draft); }}
              className="mt-1"
              placeholder="https://maps.google.com/?q=..."
            />
          </div>
          <div>
            <Label htmlFor="hours">Hours</Label>
            <Input
              id="hours"
              value={draft.hours}
              onChange={(e) => setDraft({ ...draft, hours: e.target.value })}
              onBlur={() => { if (draft.hours !== settings.hours) onChange(draft); }}
              className="mt-1"
            />
          </div>
        </div>
      </section>
    </div>
  );
}

export function OrdersPanel() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"today" | "7d" | "30d" | "all">("today");
  const [search, setSearch] = useState("");

  const refresh = async () => {
    setLoading(true);
    try {
      setOrders(await listOrders());
    } catch (e) {
      console.error(e);
      toast.error("Could not load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const filtered = useMemo(() => {
    const now = Date.now();
    const cutoff =
      filter === "today"
        ? new Date(new Date().setHours(0, 0, 0, 0)).getTime()
        : filter === "7d"
          ? now - 7 * 86400000
          : filter === "30d"
            ? now - 30 * 86400000
            : 0;
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (cutoff && new Date(o.created_at).getTime() < cutoff) return false;
      if (!q) return true;
      return (
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search]);

  const totals = useMemo(() => {
    const sum = filtered.reduce((s, o) => s + Number(o.total), 0);
    return { count: filtered.length, sum };
  }, [filtered]);

  const exportCsv = () => {
    const rows = [
      ["Date", "Name", "Phone", "Type", "Apartment", "Street", "Items", "Total", "Notes"],
      ...filtered.map((o) => [
        new Date(o.created_at).toLocaleString(),
        o.customer_name,
        o.customer_phone,
        o.order_type,
        o.apartment ?? "",
        o.street ?? "",
        o.items.map((i) => `${i.name}${i.sizeLabel ? ` (${i.sizeLabel})` : ""} x${i.qty}`).join(" | "),
        Number(o.total).toFixed(2),
        o.notes ?? "",
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orders-${filter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Sales report</h2>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={exportCsv} title="Export CSV">
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["today", "7d", "30d", "all"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={
                "rounded-full border px-3 py-1 text-xs font-medium uppercase transition-colors " +
                (filter === f
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background")
              }
            >
              {f === "today" ? "Today" : f === "7d" ? "7 days" : f === "30d" ? "30 days" : "All"}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Orders</p>
            <p className="text-2xl font-bold">{totals.count}</p>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Revenue</p>
            <p className="text-2xl font-bold text-primary">
              {totals.sum.toFixed(0)} <span className="text-sm">{CONFIG.currency}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold">Customers & orders</h3>
        </div>
        <Input
          placeholder="Search by name or phone…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mb-3"
        />
        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No orders.</p>
        ) : (
          <ul className="space-y-3">
            {filtered.map((o) => (
              <li key={o.id} className="rounded-xl border border-border bg-background p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{o.customer_name}</p>
                    <p className="text-xs text-muted-foreground">
                      <a href={`tel:${o.customer_phone}`} className="underline">
                        {o.customer_phone}
                      </a>{" "}
                      · {o.order_type}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-primary">
                      {Number(o.total).toFixed(0)} {o.currency}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {new Date(o.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                {(o.apartment || o.street || o.location_url) && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {[o.apartment, o.street].filter(Boolean).join(", ")}
                    {o.location_url && (
                      <>
                        {" · "}
                        <a href={o.location_url} target="_blank" rel="noreferrer" className="underline">
                          map
                        </a>
                      </>
                    )}
                  </p>
                )}
                <ul className="mt-2 space-y-0.5 text-xs">
                  {o.items.map((it, i) => (
                    <li key={i}>
                      • {it.name}
                      {it.sizeLabel ? ` (${it.sizeLabel})` : ""} × {it.qty} —{" "}
                      {(it.unitPrice * it.qty).toFixed(0)} {o.currency}
                    </li>
                  ))}
                </ul>
                {o.notes && (
                  <p className="mt-2 rounded bg-muted p-2 text-xs italic">“{o.notes}”</p>
                )}
                <OrderStatusActions order={o} onUpdated={refresh} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const STATUS_META: Record<OrderStatus, { label: string; emoji: string; cls: string }> = {
  pending: { label: "Pending", emoji: "⏳", cls: "bg-muted text-foreground" },
  prepared: { label: "Prepared", emoji: "👨‍🍳", cls: "bg-amber-500 text-white hover:bg-amber-600" },
  out_for_delivery: { label: "Out for delivery", emoji: "🛵", cls: "bg-blue-600 text-white hover:bg-blue-700" },
  delivered: { label: "Delivered", emoji: "✅", cls: "bg-green-600 text-white hover:bg-green-700" },
  cancelled: { label: "Cancelled", emoji: "❌", cls: "bg-destructive text-destructive-foreground hover:bg-destructive/90" },
};

function OrderStatusActions({ order, onUpdated }: { order: OrderRow; onUpdated: () => void }) {
  const cur = (order.status as OrderStatus) || "pending";
  const apply = async (s: OrderStatus) => {
    try {
      await updateOrderStatus(order.id, s);
      const meta = STATUS_META[s];
      const phone = order.customer_phone;
      const total = `${Number(order.total).toFixed(0)} ${order.currency}`;
      const msg =
        s === "cancelled"
          ? `Hi ${order.customer_name}, your ${CONFIG.restaurantName} order (${total}) has been *cancelled* ${meta.emoji}. Please contact us for any questions.`
          : s === "delivered"
            ? `Hi ${order.customer_name}, your ${CONFIG.restaurantName} order (${total}) has been *delivered* ${meta.emoji}. Enjoy your meal! 🙏`
            : s === "out_for_delivery"
              ? `Hi ${order.customer_name}, your ${CONFIG.restaurantName} order (${total}) is *out for delivery* ${meta.emoji} and will reach you shortly.`
              : `Hi ${order.customer_name}, your ${CONFIG.restaurantName} order (${total}) is *${meta.label}* ${meta.emoji}.`;
      window.open(formatWhatsAppLink(phone, msg), "_blank");
      toast.success(`Marked as ${meta.label}`);
      onUpdated();
    } catch (e) {
      console.error(e);
      toast.error("Could not update status");
    }
  };
  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">Status:</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_META[cur].cls}`}>
          {STATUS_META[cur].emoji} {STATUS_META[cur].label}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(["prepared", "out_for_delivery", "delivered", "cancelled"] as OrderStatus[]).map((s) => (
          <Button
            key={s}
            size="sm"
            onClick={() => apply(s)}
            className={`h-9 gap-1 rounded-full text-xs ${STATUS_META[s].cls}`}
          >
            <span>{STATUS_META[s].emoji}</span>
            {STATUS_META[s].label}
          </Button>
        ))}
      </div>
      <p className="text-[10px] text-muted-foreground">Tap a status to update & notify customer on WhatsApp.</p>
    </div>
  );
}


function BannersPanel({ compressImage }: { compressImage: (file: File, maxDim?: number, quality?: number) => Promise<File> }) {
  const banners = useBanners();
  // Always show 4 banner slots; merge with DB rows by id
  const slots: OfferBanner[] = [0, 1, 2, 3].map((i) => {
    const id = `banner-${i + 1}`;
    return (
      banners.find((b) => b.id === id) ?? {
        id,
        title: "",
        subtitle: "",
        imageUrl: undefined,
        linkUrl: "/menu",
        buttonLabel: "Order Now",
        sortOrder: i,
        enabled: true,
      }
    );
  });

  const [drafts, setDrafts] = useState<Record<string, OfferBanner>>({});
  const [uploading, setUploading] = useState<string | null>(null);

  const get = (b: OfferBanner): OfferBanner => drafts[b.id] ?? b;
  const setField = (id: string, patch: Partial<OfferBanner>) => {
    const base = drafts[id] ?? slots.find((s) => s.id === id)!;
    setDrafts((d) => ({ ...d, [id]: { ...base, ...patch } }));
  };

  async function commit(id: string) {
    const b = drafts[id];
    if (!b) return;
    try {
      await upsertBanner(b);
      setDrafts((d) => {
        const n = { ...d };
        delete n[id];
        return n;
      });
      toast.success("Banner saved");
    } catch (e) {
      toast.error("Save failed");
      console.error(e);
    }
  }

  async function onPickImage(id: string, file: File | undefined) {
    if (!file) return;
    setUploading(id);
    try {
      const compressed = await compressImage(file, 1280, 0.82);
      const url = await uploadImage(compressed, "banners");
      const base = drafts[id] ?? slots.find((s) => s.id === id)!;
      const updated = { ...base, imageUrl: url };
      await upsertBanner(updated);
      setDrafts((d) => {
        const n = { ...d };
        delete n[id];
        return n;
      });
      toast.success("Banner image updated");
    } catch (e) {
      toast.error("Upload failed");
      console.error(e);
    } finally {
      setUploading(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Home Hero Banners</h2>
        <p className="text-xs text-muted-foreground">Shown on the home page hero & menu page</p>
      </div>

      {slots.map((slot) => {
        const b = get(slot);
        const dirty = !!drafts[slot.id];
        return (
          <section key={slot.id} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">Banner {slot.sortOrder + 1}</h3>
              <div className="flex items-center gap-2">
                <Label htmlFor={`enabled-${slot.id}`} className="text-xs">Visible</Label>
                <Switch
                  id={`enabled-${slot.id}`}
                  checked={b.enabled}
                  onCheckedChange={(v) => {
                    setField(slot.id, { enabled: v });
                  }}
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-[160px_1fr]">
              <div>
                <div className="aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-muted">
                  {b.imageUrl ? (
                    <img src={b.imageUrl} alt={b.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                      No image
                    </div>
                  )}
                </div>
                <label className="mt-2 block">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => onPickImage(slot.id, e.target.files?.[0])}
                  />
                  <span className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm">
                    <ImagePlus className="h-4 w-4" />
                    {uploading === slot.id ? "Uploading…" : "Upload image"}
                  </span>
                </label>
              </div>

              <div className="space-y-2">
                <div>
                  <Label className="text-xs">Title</Label>
                  <Input
                    value={b.title}
                    onChange={(e) => setField(slot.id, { title: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-xs">Subtitle</Label>
                  <Textarea
                    rows={2}
                    value={b.subtitle}
                    onChange={(e) => setField(slot.id, { subtitle: e.target.value })}
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label className="text-xs">Button label</Label>
                    <Input
                      value={b.buttonLabel}
                      onChange={(e) => setField(slot.id, { buttonLabel: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Button link</Label>
                    <Input
                      value={b.linkUrl}
                      onChange={(e) => setField(slot.id, { linkUrl: e.target.value })}
                      placeholder="/menu"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <Button
                    onClick={() => commit(slot.id)}
                    disabled={!dirty}
                    size="sm"
                    className="rounded-full"
                  >
                    Save
                  </Button>
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function CustomersPanel() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      setCustomers(await fetchAllCustomers());
    } catch (e) {
      console.error(e);
      toast.error("Could not load customers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold mb-4">Saved Customers</h2>
        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : customers.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No customers found.</p>
        ) : (
          <ul className="space-y-3">
            {customers.map((c) => (
              <li key={c.phone} className="rounded-xl border border-border bg-background p-3 text-sm">
                <div>
                  <p className="font-semibold text-base">{c.name || "Unknown Name"}</p>
                  <p className="text-sm text-muted-foreground">
                    Phone: <a href={`tel:${c.phone}`} className="underline">{c.phone}</a>
                  </p>
                  {c.address && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Address: {c.address}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground mt-2">
                    Joined: {new Date(c.created_at).toLocaleString()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default AdminPage;
