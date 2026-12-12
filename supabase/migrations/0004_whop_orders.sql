-- Only server functions can associate Whop purchases with Flyer accounts.
create table public.whop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  checkout_id text unique,
  membership_id text unique,
  payment_id text unique
);

create index whop_orders_user_created_at on public.whop_orders (user_id, created_at desc);

alter table public.whop_orders enable row level security;
revoke all on public.whop_orders from public, anon, authenticated, service_role;
grant select, insert, update on public.whop_orders to service_role;
