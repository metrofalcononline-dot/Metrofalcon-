import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatWhatsAppLink } from "@/lib/utils";

export type Vendor = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  logo_url?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  address?: string | null;
  enabled: boolean;
  sort_order: number;
};

export type Product = {
  id: string;
  vendor_id: string | null;
  name: string;
  description?: string | null;
  category?: string | null;
  price: number;
  currency: string;
  image_url?: string | null;
  enabled: boolean;
  sort_order: number;
};

export async function fetchVendors(): Promise<Vendor[]> {
  const { data, error } = await supabase
    .from("vendors")
    .select("*")
    .eq("enabled", true)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Vendor[];
}

export async function fetchProducts(vendorId?: string): Promise<Product[]> {
  let q = supabase.from("products").select("*").eq("enabled", true).order("sort_order", { ascending: true });
  if (vendorId) q = q.eq("vendor_id", vendorId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((p) => ({ ...p, price: Number(p.price) })) as Product[];
}

export async function upsertProduct(p: Partial<Product> & { name: string; price: number }) {
  const { error } = await supabase.from("products").upsert(p as never);
  if (error) throw error;
}

export async function deleteProduct(id: string) {
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) throw error;
}

export async function upsertVendor(v: Partial<Vendor> & { name: string; slug: string }) {
  const { error } = await supabase.from("vendors").upsert(v as never);
  if (error) throw error;
}

export async function uploadProductImage(file: File): Promise<string> {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from("product-images").upload(path, file, {
    contentType: file.type || "image/jpeg",
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return data.publicUrl;
}

export type ProductOrderInput = {
  customer_name: string;
  customer_phone: string;
  order_type: "delivery" | "takeaway";
  street?: string;
  apartment?: string;
  location_url?: string;
  notes?: string;
  items: Array<{ name: string; qty: number; unitPrice: number; productId?: string }>;
  total: number;
  currency?: string;
};

export async function createProductOrder(input: ProductOrderInput) {
  const { data, error } = await supabase
    .from("orders")
    .insert({
      customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      order_type: input.order_type,
      street: input.street ?? null,
      apartment: input.apartment ?? null,
      location_url: input.location_url ?? null,
      notes: input.notes ?? null,
      items: input.items,
      total: input.total,
      currency: input.currency ?? "AED",
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export function buildWhatsAppOrderUrl(phone: string, input: ProductOrderInput) {
  const lines = input.items.map((i) => `• ${i.qty}× ${i.name} — ${input.currency ?? "AED"} ${(i.qty * i.unitPrice).toFixed(2)}`);
  const msg = [
    `New order from ${input.customer_name}`,
    `Phone: ${input.customer_phone}`,
    `Type: ${input.order_type}`,
    input.street ? `Street: ${input.street}` : null,
    input.apartment ? `Apt: ${input.apartment}` : null,
    input.location_url ? `Location: ${input.location_url}` : null,
    "",
    ...lines,
    "",
    `Total: ${input.currency ?? "AED"} ${input.total.toFixed(2)}`,
    input.notes ? `Notes: ${input.notes}` : null,
  ].filter(Boolean).join("\n");
  return formatWhatsAppLink(phone, msg);
}

// ---------- Hooks with realtime ----------
export function useVendors() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    const load = () => fetchVendors().then((v) => alive && setVendors(v)).catch(console.warn).finally(() => alive && setLoading(false));
    load();
    const ch = supabase
      .channel(`vendors-${Date.now()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "vendors" }, load)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, []);
  return { vendors, loading };
}

export function useProducts(vendorId?: string) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    const load = () => fetchProducts(vendorId).then((p) => alive && setProducts(p)).catch(console.warn).finally(() => alive && setLoading(false));
    load();
    const ch = supabase
      .channel(`products-${vendorId ?? "all"}-${Date.now()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, load)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [vendorId]);
  return { products, loading };
}
