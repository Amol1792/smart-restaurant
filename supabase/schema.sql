-- =====================================================================
-- Smart Restaurant - database schema
-- Run this whole file ONCE in: Supabase Dashboard > SQL Editor > New query
-- It is safe to re-run (uses IF NOT EXISTS / OR REPLACE where possible).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Staff profiles (role per login) ----------
create table if not exists public.profiles (
  id    uuid primary key references auth.users(id) on delete cascade,
  email text,
  role  text not null default 'none' check (role in ('admin','kitchen','waiter','none'))
);

-- every new Auth user gets a profile automatically (role 'none' until you assign one)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- backfill users that already exist
insert into public.profiles (id, email)
select id, email from auth.users on conflict (id) do nothing;

create or replace function public.app_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none')
$$;

-- ---------- Tables (10 tables) ----------
create table if not exists public.restaurant_tables (
  number int primary key check (number > 0),
  token  text not null default encode(gen_random_bytes(8), 'hex')
);
insert into public.restaurant_tables (number)
select g from generate_series(1, 10) g on conflict do nothing;

-- ---------- Menu ----------
create table if not exists public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  price       numeric(10,2) not null check (price >= 0),
  category    text not null default 'Main',
  available   boolean not null default true,
  sort_order  int not null default 0
);

-- ---------- Table sessions (one open session per table = one "bill") ----------
create table if not exists public.table_sessions (
  id           uuid primary key default gen_random_uuid(),
  table_number int not null references public.restaurant_tables(number),
  opened_at    timestamptz not null default now(),
  closed_at    timestamptz,
  total        numeric(10,2)
);
create unique index if not exists one_open_session_per_table
  on public.table_sessions (table_number) where closed_at is null;

-- ---------- Orders ----------
create table if not exists public.orders (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.table_sessions(id) on delete cascade,
  table_number int not null,
  status       text not null default 'pending'
               check (status in ('pending','approved','preparing','ready','served','rejected')),
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists orders_status_idx  on public.orders (status);
create index if not exists orders_session_idx on public.orders (session_id);

create table if not exists public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name         text not null,
  price        numeric(10,2) not null,
  qty          int not null check (qty > 0 and qty <= 50)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- ---------- Row Level Security ----------
alter table public.profiles          enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_items        enable row level security;
alter table public.table_sessions    enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;

drop policy if exists "own profile"        on public.profiles;
drop policy if exists "admin profiles"     on public.profiles;
create policy "own profile"    on public.profiles for select using (id = auth.uid());
create policy "admin profiles" on public.profiles for all
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

drop policy if exists "staff read tables" on public.restaurant_tables;
drop policy if exists "admin write tables" on public.restaurant_tables;
create policy "staff read tables" on public.restaurant_tables for select
  using (public.app_role() in ('admin','kitchen','waiter'));
create policy "admin write tables" on public.restaurant_tables for all
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

drop policy if exists "public read menu" on public.menu_items;
drop policy if exists "admin write menu" on public.menu_items;
create policy "public read menu" on public.menu_items for select using (true);
create policy "admin write menu" on public.menu_items for all
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

drop policy if exists "staff read sessions"    on public.table_sessions;
drop policy if exists "staff read orders"      on public.orders;
drop policy if exists "staff read order items" on public.order_items;
create policy "staff read sessions"    on public.table_sessions for select
  using (public.app_role() in ('admin','kitchen','waiter'));
create policy "staff read orders"      on public.orders for select
  using (public.app_role() in ('admin','kitchen','waiter'));
create policy "staff read order items" on public.order_items for select
  using (public.app_role() in ('admin','kitchen','waiter'));
-- No insert/update/delete policies on orders: all changes go through the functions below.

-- ---------- Customer: place an order (called by anonymous guests) ----------
-- p_items = [{"id":"<menu item uuid>","qty":2}, ...]  (price is read from DB, not trusted from client)
create or replace function public.place_order(p_table int, p_token text, p_items jsonb, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_session uuid;
  v_order   uuid;
  v_count   int;
  v_valid   int;
begin
  if not exists (select 1 from restaurant_tables where number = p_table and token = p_token) then
    raise exception 'Invalid table or QR code';
  end if;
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

  insert into orders (session_id, table_number, note)
  values (v_session, p_table, nullif(left(trim(coalesce(p_note,'')), 300), ''))
  returning id into v_order;

  insert into order_items (order_id, menu_item_id, name, price, qty)
  select v_order, m.id, m.name, m.price, (e->>'qty')::int
    from jsonb_array_elements(p_items) e
    join menu_items m on m.id = (e->>'id')::uuid;

  return v_order;
end $$;

-- ---------- Customer: see orders of the table's current open bill ----------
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
    return jsonb_build_object('total', 0, 'orders', '[]'::jsonb);
  end if;

  select jsonb_build_object(
    'total', coalesce((select sum(oi.price * oi.qty) from order_items oi
                       join orders o on o.id = oi.order_id
                       where o.session_id = v_session and o.status <> 'rejected'), 0),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'status', o.status, 'note', o.note, 'created_at', o.created_at,
        'items', (select jsonb_agg(jsonb_build_object('name', oi.name, 'price', oi.price, 'qty', oi.qty))
                  from order_items oi where oi.order_id = o.id)
      ) order by o.created_at desc)
      from orders o where o.session_id = v_session), '[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;

-- ---------- Staff: change order status (with role + transition checks) ----------
create or replace function public.set_order_status(p_order uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.app_role();
  v_cur  text;
begin
  select status into v_cur from orders where id = p_order for update;
  if v_cur is null then raise exception 'Order not found'; end if;

  if not (
    v_role = 'admin'
    or (v_role = 'kitchen' and v_cur in ('approved','preparing') and p_status in ('preparing','ready'))
    or (v_role = 'waiter'  and v_cur = 'ready' and p_status = 'served')
  ) then
    raise exception 'Not allowed: % cannot change % -> %', v_role, v_cur, p_status;
  end if;
  if p_status not in ('pending','approved','preparing','ready','served','rejected') then
    raise exception 'Unknown status';
  end if;

  update orders set status = p_status, updated_at = now() where id = p_order;
end $$;

-- ---------- Admin: take payment / close the bill and free the table ----------
create or replace function public.close_table_bill(p_table int, p_force boolean default false)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_session uuid;
  v_total   numeric;
begin
  if public.app_role() <> 'admin' then raise exception 'Admin only'; end if;
  select id into v_session from table_sessions where table_number = p_table and closed_at is null;
  if v_session is null then return 0; end if;

  if not p_force and exists (select 1 from orders where session_id = v_session
                             and status in ('pending','approved','preparing','ready')) then
    raise exception 'There are orders not served yet. Serve them or close with force.';
  end if;

  select coalesce(sum(oi.price * oi.qty), 0) into v_total
    from order_items oi join orders o on o.id = oi.order_id
   where o.session_id = v_session and o.status <> 'rejected';

  update table_sessions set closed_at = now(), total = v_total where id = v_session;
  return v_total;
end $$;

-- ---------- Function permissions ----------
revoke all on function public.place_order(int,text,jsonb,text)  from public;
revoke all on function public.get_table_orders(int,text)        from public;
revoke all on function public.set_order_status(uuid,text)       from public;
revoke all on function public.close_table_bill(int,boolean)     from public;
grant execute on function public.place_order(int,text,jsonb,text) to anon, authenticated;
grant execute on function public.get_table_orders(int,text)       to anon, authenticated;
grant execute on function public.set_order_status(uuid,text)      to authenticated;
grant execute on function public.close_table_bill(int,boolean)    to authenticated;

-- ---------- Sample menu (edit later from the Admin > Menu page) ----------
insert into public.menu_items (name, description, price, category, sort_order)
select * from (values
  ('Paneer Tikka',   'Char-grilled cottage cheese, mint chutney', 240, 'Starters', 1),
  ('Veg Spring Rolls','Crispy rolls with sweet chilli sauce',      180, 'Starters', 2),
  ('Butter Chicken', 'Creamy tomato gravy, tender chicken',        320, 'Main',     3),
  ('Dal Makhani',    'Slow-cooked black lentils',                  220, 'Main',     4),
  ('Veg Biryani',    'Fragrant basmati rice with vegetables',      230, 'Main',     5),
  ('Butter Naan',    'Soft tandoor bread',                          45, 'Breads',   6),
  ('Masala Chai',    'Hot spiced tea',                              40, 'Drinks',   7),
  ('Fresh Lime Soda','Sweet or salted',                             70, 'Drinks',   8),
  ('Gulab Jamun',    'Two pieces, warm',                            90, 'Dessert',  9)
) as v(name, description, price, category, sort_order)
where not exists (select 1 from public.menu_items);

-- =====================================================================
-- AFTER running this file, make yourself admin (replace the email):
--   update public.profiles set role = 'admin' where email = 'you@example.com';
-- Other staff: role = 'kitchen' or 'waiter' the same way.
-- =====================================================================
