# Smart Restaurant – QR ordering system

Next.js 16 + Supabase + Tailwind. Deployed on Netlify.

## How it works
1. Guest scans the QR code on their table → `/t/3?k=<secret>` opens that table's menu (no login).
2. Guest adds dishes and places an order (as many times as they like). Orders appear under "Your orders" with live status.
3. **Admin** sees the order → *Approve* (goes to kitchen) or *Reject*.
4. **Kitchen** → *Start preparing* → *Mark ready*.
5. **Waiter** sees ready orders → *Mark served*.
6. **Admin → Tables & bills** → *Close bill & reset table*. The table is free and the next guest starts a fresh bill.

Statuses: pending → approved → preparing → ready → served (or rejected).

## One-time setup

### A. Supabase (database)
1. Dashboard → **SQL Editor → New query**, paste all of `supabase/schema.sql`, click **Run**.
2. Dashboard → **Authentication → Users → Add user** (tick *Auto Confirm User*). Create one user each for admin, kitchen, waiter.
3. In the SQL Editor give each user a role:
   ```sql
   update public.profiles set role = 'admin'   where email = 'admin@yourmail.com';
   update public.profiles set role = 'kitchen' where email = 'kitchen@yourmail.com';
   update public.profiles set role = 'waiter'  where email = 'waiter@yourmail.com';
   ```
4. Authentication → **URL Configuration**: set *Site URL* to your Netlify URL.
5. Project Settings → API: copy **Project URL** and the **publishable (anon) key**.

### B. Run locally
```bash
npm install
cp .env.example .env.local     # fill in the two values
npm run dev                    # http://localhost:3000
```

### C. Netlify
1. Push this folder to a GitHub repo (`.env.local` is git-ignored – do NOT commit it).
2. Netlify → Add new site → Import from Git → pick the repo. Build command `npm run build` (already in `netlify.toml`, Node 22).
3. Site configuration → **Environment variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Deploy. Then log in at `/login` as admin → **Tables & bills → Show QR codes** → print them. (Open that page on the live Netlify URL so QR codes contain the live address.)

## Roles & security
- Guests can only call `place_order` / `get_table_orders` (they need the table's secret `k` token from the QR code). Prices are read from the database, not from the browser.
- Staff tables are protected by Row Level Security; status changes go through `set_order_status`, which checks the role (kitchen can only do approved→preparing→ready, waiter only ready→served).
- Need to change table count? Add rows to `restaurant_tables`; to rotate a leaked QR token: `update restaurant_tables set token = encode(gen_random_bytes(8),'hex') where number = 3;` then reprint.
"# smart-restaurant" 
