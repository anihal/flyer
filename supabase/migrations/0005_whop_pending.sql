create unique index whop_orders_one_pending_per_user
  on public.whop_orders (user_id) where membership_id is null;
