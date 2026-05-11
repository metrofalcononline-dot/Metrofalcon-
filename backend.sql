-- Run this in your Supabase SQL Editor if you are experiencing "Customer data not received" issues.

-- This disables Row Level Security (RLS) on the orders table, allowing anyone to insert and read.
-- For a production application, you should create explicit policies instead.
ALTER TABLE "public"."orders" DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.customers (
  phone TEXT PRIMARY KEY,
  name TEXT,
  address TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.customers DISABLE ROW LEVEL SECURITY;

-- If you prefer to keep RLS enabled but allow anonymous access (which is what the app currently relies on):
-- ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;
-- 
-- DROP POLICY IF EXISTS "Enable insert for all users" ON "public"."orders";
-- CREATE POLICY "Enable insert for all users" ON "public"."orders" FOR INSERT WITH CHECK (true);
-- 
-- DROP POLICY IF EXISTS "Enable select for all users" ON "public"."orders";
-- CREATE POLICY "Enable select for all users" ON "public"."orders" FOR SELECT USING (true);
--
-- DROP POLICY IF EXISTS "Enable update for all users" ON "public"."orders";
-- CREATE POLICY "Enable update for all users" ON "public"."orders" FOR UPDATE USING (true);
