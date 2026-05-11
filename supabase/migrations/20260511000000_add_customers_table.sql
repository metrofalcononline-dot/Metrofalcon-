CREATE TABLE public.customers (
  phone TEXT PRIMARY KEY,
  name TEXT,
  address TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can create customers"
  ON public.customers FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can read customers"
  ON public.customers FOR SELECT
  USING (true);

CREATE POLICY "Anyone can update customers"
  ON public.customers FOR UPDATE
  USING (true);
