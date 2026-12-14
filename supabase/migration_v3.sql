-- =====================================================================
-- Smart Restaurant: migration v3  (run AFTER schema.sql and migration_v2.sql)
--  1. A customer's visit ends when the admin closes the bill
--  2. Admin can RETURN an already-served item before the bill is closed
-- Safe to run more than once.
-- =====================================================================

-- ---------- 2. new item status 'returned' ----------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.order_items'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%reject_requested%'
  loop
    execute format('alter table public.order_items drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.order_items
  add constraint order_items_status_check
  check (status in ('active','reject_requested','rejected','returned'));

-- ---------- 1. Guest: place order (now knows which visit it belongs to) ----------
drop function if exists public.place_order(int, text, jsonb, text, text, text);
create or replace function public.place_order(
  p_table int, p_token text, p_items jsonb,
  p_note text default null, p_phone text default null, p_name text default null,
  p_session uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_order  uuid;
  v_phone  text := public._clean_phone(p_phone);
  v_name   text := nullif(left(trim(coalesce(p_name, '')), 60), '');
  v_closed timestamptz;
  v_found  boolean;
begin
  if not exists (select 1 from restaurant_tables where number = p_table and token = p_token) then
    raise exception 'Invalid table or QR code';
  end if;

  -- this phone belongs to a visit whose bill is already paid: refuse
  if p_session is not null then
    select closed_at, true into v_closed, v_found
      from table_sessions where id = p_session and table_number = p_table;
    if v_found and v_closed is not null then
      raise exception 'VISIT_ENDED: Your bill is closed. Please scan the QR code on your table again to order.';
    end if;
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

-- ---------- 1. Guest: see my table's orders; tells the phone if its visit has ended ----------
drop function if exists public.get_table_orders(int, text);
create or replace function public.get_table_orders(p_table int, p_token text, p_session uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_session uuid;
  v_closed  timestamptz;
  v_found   boolean;
begin
  if not exists (select 1 from restaurant_tables where number = p_table and token = p_token) then
    raise exception 'Invalid table or QR code';
  end if;

  if p_session is not null then
    select closed_at, true into v_closed, v_found
      from table_sessions where id = p_session and table_number = p_table;
    if v_found and v_closed is not null then
      return jsonb_build_object('closed', true, 'session_id', p_session, 'orders', '[]'::jsonb);
    end if;
  end if;

  select id into v_session from table_sessions where table_number = p_table and closed_at is null;
  if v_session is null then
    return jsonb_build_object('closed', false, 'session_id', null, 'orders', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'closed', false,
    'session_id', v_session,
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'status', o.status, 'created_at', o.created_at,
        'items', (select jsonb_agg(jsonb_build_object(
                    'name', oi.name, 'qty', oi.qty,
                    'status', case when oi.status in ('rejected','returned') then oi.status else 'active' end))
                  from order_items oi where oi.order_id = o.id)
      ) order by o.created_at desc)
      from orders o where o.session_id = v_session), '[]'::jsonb));
end $$;

-- ---------- 2. Staff: reject / return / restore a single item ----------
--  admin  : 'rejected' (item not served yet), 'returned' (item already served), 'active' (undo)
--           only while the bill is still open
--  kitchen: 'reject_requested' (needs admin approval)
create or replace function public.set_item_status(p_item uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role   text := public.app_role();
  v_cur    text;
  v_order  uuid;
  v_ostat  text;
  v_tbl    int;
  v_name   text;
  v_closed timestamptz;
begin
  select oi.status, oi.order_id, oi.name, o.status, o.table_number, s.closed_at
    into v_cur, v_order, v_name, v_ostat, v_tbl, v_closed
    from order_items oi
    join orders o on o.id = oi.order_id
    join table_sessions s on s.id = o.session_id
   where oi.id = p_item for update of oi;
  if v_cur is null then raise exception 'Item not found'; end if;

  if v_role = 'admin' then
    if p_status not in ('rejected','returned','active') then raise exception 'Invalid status'; end if;
    if v_closed is not null then raise exception 'This bill is already closed'; end if;
    if p_status = 'returned' and v_ostat <> 'served' then
      raise exception 'Only served items can be returned. Use Reject for items that are not served yet.';
    end if;
    if p_status = 'rejected' and v_ostat = 'served' then
      raise exception 'This item was already served. Use Return instead.';
    end if;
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
  if p_status = 'rejected'
     and not exists (select 1 from order_items where order_id = v_order and status <> 'rejected') then
    update orders set status = 'rejected', updated_at = now() where id = v_order;
  end if;

  perform public._log_event(v_order, v_tbl, 'item_' || p_status, v_name || coalesce(' - ' || p_reason, ''));
end $$;

-- ---------- Admin: close bill (returned items are not billed) ----------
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
   where o.session_id = v_session and o.status <> 'rejected' and oi.status not in ('rejected','returned');

  select tax_percent into v_pct from settings where id = 1;
  v_tax := round(v_sub * coalesce(v_pct, 0) / 100, 2);

  update table_sessions
     set closed_at = now(), subtotal = v_sub, tax = v_tax, total = v_sub + v_tax
   where id = v_session;
  perform public._log_event(null, p_table, 'bill_closed', (v_sub + v_tax)::text);
  return v_sub + v_tax;
end $$;

-- ---------- Permissions ----------
revoke all on function public.place_order(int,text,jsonb,text,text,text,uuid) from public;
revoke all on function public.get_table_orders(int,text,uuid)                 from public;
grant execute on function public.place_order(int,text,jsonb,text,text,text,uuid) to anon, authenticated;
grant execute on function public.get_table_orders(int,text,uuid)                 to anon, authenticated;
