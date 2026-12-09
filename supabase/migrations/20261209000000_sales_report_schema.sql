-- Sales report data: Odoo monthly totals and ETA (e-invoicing) totals per company.
-- Read-only for the web app: anyone with the publishable key can SELECT; nobody can write through the API.

create table public.companies (
  id         smallint primary key,
  code       text not null unique,
  name_ar    text not null,
  name_en    text not null,
  color      text not null
);

-- One row per company per month. Amounts are tax-inclusive EGP, stored as positive numbers.
create table public.monthly_sales (
  company_id    smallint not null references public.companies(id),
  month         date     not null check (extract(day from month) = 1),
  invoices      numeric(14,2) not null default 0,  -- posted customer invoices (INV)
  returns       numeric(14,2) not null default 0,  -- returns journal (RRec)
  credit_notes  numeric(14,2) not null default 0,  -- credit notes (RINV), shown for information only
  invoice_count integer not null default 0,
  net_sales     numeric(14,2) generated always as (invoices - returns) stored,
  primary key (company_id, month)
);

-- ETA totals are entered by hand from the "Tax 8% 2026" workbooks; a row may cover one month or a range.
create table public.eta_totals (
  company_id   smallint not null references public.companies(id),
  period_start date not null,
  period_end   date not null check (period_end >= period_start),
  eta_total    numeric(14,2) not null,
  note         text,
  primary key (company_id, period_start)
);

alter table public.companies     enable row level security;
alter table public.monthly_sales enable row level security;
alter table public.eta_totals    enable row level security;

create policy "Public read" on public.companies     for select to anon, authenticated using (true);
create policy "Public read" on public.monthly_sales for select to anon, authenticated using (true);
create policy "Public read" on public.eta_totals    for select to anon, authenticated using (true);
