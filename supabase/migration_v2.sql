-- =====================================================================
-- Smart Restaurant - migration v2
-- Run ONCE in Supabase > SQL Editor, AFTER schema.sql (v1) was already run.
-- Adds: restaurant settings, item images, per-item reject flow, customer phone,
--       staff management, activity log, admin-placed orders, tax on bill.
-- =====================================================================

-- ---------- Restaurant settings (single row) ----------
create table if not exists public.settings (
  id                 int primary key default 1 check (id = 1),
  restaurant_name    text not null default 'Smart Restaurant',
  tagline            text,
  logo_url           text,
  address            text,
  phone              text,
  tax_percent        numeric(5,2) not null default 0 check (tax_percent between 0 and 40),
  thank_you_template text not null default 'Thank you for dining at {restaurant}, {name}! Your bill was {amount}. We hope to see you again soon 🙏'
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ---------- Staff profile extras ----------
alter table public.profiles add column if not exists full_name  text;
alter table public.profiles add column if not exists active     boolean not null default true;
alter table public.profiles add column if not exists created_at timestamptz not null default now();

-- a deactivated staff member has no role
create or replace function public.app_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select case when active then role else 'none' end from public.profiles where id = auth.uid()), 'none')
$$;

-- ---------- Menu images ----------
alter table public.menu_items add column if not exists image_url text;

insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;

drop policy if exists "menu images admin insert" on storage.objects;
drop policy if exists "menu images admin update" on storage.objects;
drop policy if exists "menu images admin delete" on storage.objects;
create policy "menu images admin insert" on storage.objects for insert
  with check (bucket_id = 'menu-images' and public.app_role() = 'admin');
create policy "menu images admin update" on storage.objects for update
  using (bucket_id = 'menu-images' and public.app_role() = 'admin');
create policy "menu images admin delete" on storage.objects for delete
  using (bucket_id = 'menu-images' and public.app_role() = 'admin');

-- ---------- Customers (phone numbers given by guests) ----------
create table if not exists public.customers (
  phone      text primary key,
  name       text,
  first_seen timestamptz not null default now(),
  last_visit timestamptz not null default now(),
  visits     int not null default 1
);

alter table public.table_sessions add column if not exists customer_name  text;
alter table public.table_sessions add column if not exists customer_phone text;
alter table public.table_sessions add column if not exists subtotal       numeric(10,2);
alter table public.table_sessions add column if not exists tax            numeric(10,2);
alter table public.table_sessions add column if not exists thanked        boolean not null default false;

-- ---------- Per-item status (reject one item out of an order) ----------
alter table public.order_items add column if not exists status text not null default 'active'
  check (status in ('active','reject_requested','rejected'));
alter table public.order_items add column if not exists reject_reason text;

-- ---------- Activity log ----------
create table if not exists public.order_events (
  id           bigint generated always as identity primary key,
  order_id     uuid references public.orders(id) on delete cascade,
  table_number int,
  user_id      uuid,
  action       text not null,
  detail       text,
  created_at   timestamptz not null default now()
);
create index if not exists order_events_created_idx on public.order_events (created_at desc);

-- ---------- RLS for new tables ----------
alter table public.settings     enable row level security;
alter table public.customers    enable row level security;
alter table public.order_events enable row level security;

drop policy if exists "public read settings" on public.settings;
drop policy if exists "admin write settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);
create policy "admin write settings" on public.settings for all
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

drop policy if exists "staff read customers" on public.customers;
create policy "staff read customers" on public.customers for select
  using (public.app_role() in ('admin','kitchen','waiter'));

drop policy if exists "admin read events" on public.order_events;
create policy "admin read events" on public.order_events for select
  using (public.app_role() = 'admin');

grant select on public.settings to anon, authenticated;
grant insert, update on public.settings to authenticated;
grant select on public.customers, public.order_events to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------- Helpers ----------
create or replace function public._clean_phone(p text)
returns text language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if length(d) = 12 and left(d, 2) = '91' then d := substr(d, 3); end if;
  if length(d) = 11 and left(d, 1) = '0'  then d := substr(d, 2); end if;
  if length(d) = 10 then return d; end if;
  return null;
end $$;

create or replace function public._log_event(p_order uuid, p_table int, p_action text, p_detail text)
returns void language sql security definer set search_path = public as $$
  insert into public.order_events (order_id, table_number, user_id, action, detail)
  values (p_order, p_table, auth.uid(), p_action, p_detail);
$$;

-- internal: creates the order (used by guests and by admin)
create or replace function public._create_order(p_table int, p_items jsonb, p_note text, p_status text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_session uuid;
  v_order   uuid;
  v_count   int;
  v_valid   int;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty';
  end if;

  select count(*) into v_count from jsonb_array_elements(p_items);
  select count(*) into v_valid
    from jsonb_array_elements(p_items) e
    join menu_items m on m.id = (e->>'id')::uuid and m.available
   where (e->>'qty')::int between 1 and 50;
  if v_count <> v_valid then
    raise exception 'Some items are unavailable. Please refresh the menu.';
  end if;

  select id into v_session from table_sessions where table_number = p_table and closed_at is null;
  if v_session is null then
    insert into table_sessions (table_number) values (p_table) returning id into v_session;
  end if;

  insert into orders (session_id, table_number, note, status)
  values (v_session, p_table, nullif(left(trim(coalesce(p_note,'')), 300), ''), p_status)
  returning id into v_order;

  insert into order_items (order_id, menu_item_id, name, price, qty)
  select v_order, m.id, m.name, m.price, (e->>'qty')::int
    from jsonb_array_elements(p_items) e
    join menu_items m on m.id = (e->>'id')::uuid;

  return v_order;
end $$;

-- ---------- Guest: place order (replaces v1 version) ----------
drop function if exists public.place_order(int, text, jsonb, text);
create or replace function public.place_order(
  p_table int, p_token text, p_items jsonb,
  p_note text default null, p_phone text default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_order uuid;
  v_phone text := public._clean_phone(p_phone);
  v_name  text := nullif(left(trim(coalesce(p_name, '')), 60), '');
begin
  if not exists (select 1 from restaurant_tables where number = p_table and token = p_token) then
    raise exception 'Invalid table or QR code';
  end if;

  v_order := public._create_order(p_table, p_items, p_note, 'pending');

  update table_sessions
     set customer_phone = coalesce(v_phone, customer_phone),
         customer_name  = coalesce(v_name, customer_name)
   where table_number = p_table and closed_at is null;

  if v_phone is not null then
    insert into customers (phone, name) values (v_phone, v_name)
    on conflict (phone) do update
      set name = coalesce(excluded.name, customers.name),
          last_visit = now(),
          visits = customers.visits + case when customers.last_visit < now() - interval '3 hours' then 1 else 0 end;
  end if;
  return v_order;
end $$;

-- ---------- Admin: place an order on behalf of a table (goes straight to kitchen) ----------
create or replace function public.admin_place_order(
  p_table int, p_items jsonb, p_note text default null, p_phone text default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_order uuid;
  v_phone text := public._clean_phone(p_phone);
  v_name  text := nullif(left(trim(coalesce(p_name, '')), 60), '');
begin
  if public.app_role() <> 'admin' then raise exception 'Admin only'; end if;
  if not exists (select 1 from restaurant_tables where number = p_table) then
    raise exception 'Unknown table';
  end if;

  v_order := public._create_order(p_table, p_items, p_note, 'approved');

  update table_sessions
     set customer_phone = coalesce(v_phone, customer_phone),
         customer_name  = coalesce(v_name, customer_name)
   where table_number = p_table and closed_at is null;

  if v_phone is not null then
    insert into customers (phone, name) values (v_phone, v_name)
    on conflict (phone) do update
      set name = coalesce(excluded.name, customers.name), last_visit = now();
  end if;

  perform public._log_event(v_order, p_table, 'order_placed_by_admin', null);
  return v_order;
end $$;

-- ---------- Guest: see orders (replaces v1 version; includes item status) ----------
create or replace function public.get_table_orders(p_table int, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_session uuid;
  v_result  jsonb;
begin
  if not exists (select 1 from restaurant_tables where number = p_table and token = p_token) then
    raise exception 'Invalid table or QR code';
  end if;
  select id into v_session from table_sessions where table_number = p_table and closed_at is null;
  if v_session is null then
    return jsonb_build_object('orders', '[]'::jsonb);
  end if;

  select jsonb_build_object(
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'status', o.status, 'created_at', o.created_at,
        'items', (select jsonb_agg(jsonb_build_object(
                    'name', oi.name, 'qty', oi.qty,
                    'status', case when oi.status = 'rejected' then 'rejected' else 'active' end))
                  from order_items oi where oi.order_id = o.id)
      ) order by o.created_at desc)
      from orders o where o.session_id = v_session), '[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;

-- ---------- Staff: change order status (replaces v1 version; logs the change) ----------
create or replace function public.set_order_status(p_order uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.app_role();
  v_cur  text;
  v_tbl  int;
begin
  select status, table_number into v_cur, v_tbl from orders where id = p_order for update;
  if v_cur is null then raise exception 'Order not found'; end if;
  if p_status not in ('pending','approved','preparing','ready','served','rejected') then
    raise exception 'Unknown status';
  end if;

  if not (
    v_role = 'admin'
    or (v_role = 'kitchen' and v_cur in ('approved','preparing') and p_status in ('preparing','ready'))
    or (v_role = 'waiter'  and v_cur = 'ready' and p_status = 'served')
  ) then
    raise exception 'Not allowed: % cannot change % -> %', v_role, v_cur, p_status;
  end if;

  update orders set status = p_status, updated_at = now() where id = p_order;
  perform public._log_event(p_order, v_tbl, 'order_' || p_status, v_cur || ' -> ' || p_status);
end $$;

-- ---------- Staff: reject / restore a single item ----------
--  admin  : p_status 'rejected' or 'active' (restore / keep)
--  kitchen: p_status 'reject_requested' (needs a reason; admin must approve)
create or replace function public.set_item_status(p_item uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role   text := public.app_role();
  v_cur    text;
  v_order  uuid;
  v_ostat  text;
  v_tbl    int;
  v_name   text;
begin
  select oi.status, oi.order_id, oi.name, o.status, o.table_number
    into v_cur, v_order, v_name, v_ostat, v_tbl
    from order_items oi join orders o on o.id = oi.order_id
   where oi.id = p_item for update of oi;
  if v_cur is null then raise exception 'Item not found'; end if;

  if v_role = 'admin' then
    if p_status not in ('rejected','active') then raise exception 'Invalid status'; end if;
  elsif v_role = 'kitchen' then
    if p_status <> 'reject_requested' or v_cur <> 'active' or v_ostat not in ('approved','preparing') then
      raise exception 'Not allowed';
    end if;
    if nullif(trim(coalesce(p_reason, '')), '') is null then
      raise exception 'Please give a reason';
    end if;
  else
    raise exception 'Not allowed';
  end if;

  update order_items
     set status = p_status,
         reject_reason = case when p_status = 'active' then null
                              else coalesce(nullif(left(trim(coalesce(p_reason,'')), 200), ''), reject_reason) end
   where id = p_item;

  -- if every item of the order is rejected, the whole order is rejected
  if not exists (select 1 from order_items where order_id = v_order and status <> 'rejected') then
    update orders set status = 'rejected', updated_at = now() where id = v_order;
  end if;

  perform public._log_event(v_order, v_tbl, 'item_' || p_status, v_name || coalesce(' - ' || p_reason, ''));
end $$;

-- ---------- Admin: close bill (replaces v1 version; adds tax, ignores rejected items) ----------
create or replace function public.close_table_bill(p_table int, p_force boolean default false)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_session uuid;
  v_sub     numeric;
  v_tax     numeric;
  v_pct     numeric;
begin
  if public.app_role() <> 'admin' then raise exception 'Admin only'; end if;
  select id into v_session from table_sessions where table_number = p_table and closed_at is null;
  if v_session is null then return 0; end if;

  if not p_force and exists (select 1 from orders where session_id = v_session
                             and status in ('pending','approved','preparing','ready')) then
    raise exception 'There are orders not served yet. Serve them or close with force.';
  end if;

  select coalesce(sum(oi.price * oi.qty), 0) into v_sub
    from order_items oi join orders o on o.id = oi.order_id
   where o.session_id = v_session and o.status <> 'rejected' and oi.status <> 'rejected';

  select tax_percent into v_pct from settings where id = 1;
  v_tax := round(v_sub * coalesce(v_pct, 0) / 100, 2);

  update table_sessions
     set closed_at = now(), subtotal = v_sub, tax = v_tax, total = v_sub + v_tax
   where id = v_session;
  perform public._log_event(null, p_table, 'bill_closed', (v_sub + v_tax)::text);
  return v_sub + v_tax;
end $$;

create or replace function public.mark_thanked(p_session uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.app_role() <> 'admin' then raise exception 'Admin only'; end if;
  update table_sessions set thanked = true where id = p_session;
end $$;

-- ---------- Permissions ----------
revoke all on function public._create_order(int,jsonb,text,text)               from public;
revoke all on function public._log_event(uuid,int,text,text)                    from public;
revoke all on function public.place_order(int,text,jsonb,text,text,text)        from public;
revoke all on function public.admin_place_order(int,jsonb,text,text,text)       from public;
revoke all on function public.get_table_orders(int,text)                        from public;
revoke all on function public.set_order_status(uuid,text)                       from public;
revoke all on function public.set_item_status(uuid,text,text)                   from public;
revoke all on function public.close_table_bill(int,boolean)                     from public;
revoke all on function public.mark_thanked(uuid)                                from public;
grant execute on function public.place_order(int,text,jsonb,text,text,text)     to anon, authenticated;
grant execute on function public.get_table_orders(int,text)                     to anon, authenticated;
grant execute on function public.admin_place_order(int,jsonb,text,text,text)    to authenticated;
grant execute on function public.set_order_status(uuid,text)                    to authenticated;
grant execute on function public.set_item_status(uuid,text,text)                to authenticated;
grant execute on function public.close_table_bill(int,boolean)                  to authenticated;
grant execute on function public.mark_thanked(uuid)                             to authenticated;
-- app_role() is used inside RLS policies, so it must stay callable
grant execute on function public.app_role() to anon, authenticated;

-- Give your existing users a display name (edit later in Admin > Staff)
update public.profiles set full_name = split_part(email, '@', 1) where full_name is null;

-- ---------- Table privileges ----------
-- Newer Supabase projects do not auto-grant table access to the API roles.
-- Row Level Security (policies above) still decides who can see or change what.
grant usage on schema public to anon, authenticated;
grant select on public.menu_items, public.restaurant_tables, public.settings to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
