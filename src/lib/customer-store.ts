import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { OrderRow } from "./orders-store";

const KEY = "mf_customer_phone";
const NAME_KEY = "mf_customer_name";
const ADDR_KEY = "mf_customer_address";
const STREET_KEY = "mf_customer_street";
const APT_KEY = "mf_customer_apartment";
const LOC_KEY = "mf_customer_location";
const EVT = "metrofalcon:customer-updated";

export type DeliveryAddress = { street?: string; apartment?: string; location?: string };

export function getDeliveryAddress(): DeliveryAddress {
  if (typeof window === "undefined") return {};
  return {
    street: localStorage.getItem(STREET_KEY) ?? "",
    apartment: localStorage.getItem(APT_KEY) ?? "",
    location: localStorage.getItem(LOC_KEY) ?? "",
  };
}
export function saveDeliveryAddress(a: DeliveryAddress) {
  if (a.street !== undefined) {
    if (a.street.trim()) localStorage.setItem(STREET_KEY, a.street.trim());
    else localStorage.removeItem(STREET_KEY);
  }
  if (a.apartment !== undefined) {
    if (a.apartment.trim()) localStorage.setItem(APT_KEY, a.apartment.trim());
    else localStorage.removeItem(APT_KEY);
  }
  if (a.location !== undefined) {
    if (a.location.trim()) localStorage.setItem(LOC_KEY, a.location.trim());
    else localStorage.removeItem(LOC_KEY);
  }
  window.dispatchEvent(new CustomEvent(EVT));
}

export function getCustomerPhone(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}
export function getCustomerName(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(NAME_KEY);
}
export function getCustomerAddress(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ADDR_KEY);
}
export function setCustomer(phone: string, name?: string, address?: string) {
  const clean = normalizePhone(phone);
  if (!clean) return;
  localStorage.setItem(KEY, clean);
  const finalName = name?.trim() || "";
  const finalAddress = address?.trim() || "";
  
  if (name !== undefined) {
    if (finalName) localStorage.setItem(NAME_KEY, finalName);
  }
  if (address !== undefined) {
    if (finalAddress) localStorage.setItem(ADDR_KEY, finalAddress);
    else localStorage.removeItem(ADDR_KEY);
  }
  window.dispatchEvent(new CustomEvent(EVT));
  
  // Sync to backend
  supabase.from("customers").upsert({
    phone: clean,
    name: localStorage.getItem(NAME_KEY) || null,
    address: localStorage.getItem(ADDR_KEY) || null,
    updated_at: new Date().toISOString()
  }).then(({error}) => {
    if(error) console.error("Failed to sync customer to DB", error);
  });
}
export function updateCustomerProfile(fields: { name?: string; address?: string }) {
  if (fields.name !== undefined) {
    if (fields.name.trim()) localStorage.setItem(NAME_KEY, fields.name.trim());
    else localStorage.removeItem(NAME_KEY);
  }
  if (fields.address !== undefined) {
    if (fields.address.trim()) localStorage.setItem(ADDR_KEY, fields.address.trim());
    else localStorage.removeItem(ADDR_KEY);
  }
  window.dispatchEvent(new CustomEvent(EVT));
  
  // Sync to backend
  const phone = getCustomerPhone();
  if (phone) {
    supabase.from("customers").upsert({
      phone,
      name: localStorage.getItem(NAME_KEY) || null,
      address: localStorage.getItem(ADDR_KEY) || null,
      updated_at: new Date().toISOString()
    }).then(({error}) => {
      if(error) console.error("Failed to update customer in DB", error);
    });
  }
}
export function clearCustomer() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(NAME_KEY);
  localStorage.removeItem(ADDR_KEY);
  window.dispatchEvent(new CustomEvent(EVT));
}

export async function fetchAllCustomers() {
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("fetchAllCustomers error", error);
    return [];
  }
  return data ?? [];
}

export async function fetchCustomerFromDB(phone: string) {
  const clean = normalizePhone(phone);
  if (!clean) return;
  const { data, error } = await supabase.from("customers").select("*").eq("phone", clean).maybeSingle();
  if (error) {
    console.error("fetchCustomerFromDB error", error);
    return;
  }
  if (data) {
    if (data.name) localStorage.setItem(NAME_KEY, data.name);
    else localStorage.removeItem(NAME_KEY);
    
    if (data.address) localStorage.setItem(ADDR_KEY, data.address);
    else localStorage.removeItem(ADDR_KEY);
    
    window.dispatchEvent(new CustomEvent(EVT));
  }
}

export function useCustomer() {
  const [phone, setPhone] = useState<string | null>(() => getCustomerPhone());
  const [name, setName] = useState<string | null>(() => getCustomerName());
  const [address, setAddress] = useState<string | null>(() => getCustomerAddress());
  useEffect(() => {
    const sync = () => {
      setPhone(getCustomerPhone());
      setName(getCustomerName());
      setAddress(getCustomerAddress());
    };
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return { phone, name, address };
}

// Normalize a phone to digits only for loose matching
function digits(s: string) {
  return (s ?? "").replace(/\D+/g, "");
}

// Normalize UAE phone numbers to canonical local format: 971XXXXXXXXX.
// Accepts: +971506101621, 971506101621, 0506101621, 506101621 → 971506101621
export function normalizePhone(input: string): string {
  let d = digits(input);
  if (!d) return "";
  // Strip UAE country code
  if (d.startsWith("00971")) d = d.slice(5);
  else if (d.startsWith("971")) d = d.slice(3);
  // Drop leading zeros so we can re-add a single one
  d = d.replace(/^0+/, "");
  // UAE mobile/local numbers are 9 digits after the leading 0
  if (d.length === 9) return "971" + d;
  // Fallback: ensure leading 971 for any other length
  return "971" + d;
}

export async function fetchOrdersByPhone(phone: string): Promise<OrderRow[]> {
  const target = normalizePhone(phone);
  if (!target) return [];
  try {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    // We fetch recent orders and filter client-side just in case
    // the phone numbers in DB lack the country code or have extra spaces
    return ((data ?? []) as unknown as OrderRow[]).filter(
      (o) => normalizePhone(o.customer_phone) === target,
    );
  } catch (err) {
    console.error("fetchOrdersByPhone error", err);
    throw err;
  }
}
