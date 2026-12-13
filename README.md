# Smart Restaurant – QR ordering system (v2)

Customers scan the QR code on their table, browse a menu with pictures and order (as many times as they like).
Admin approves, the Kitchen cooks, the Waiter serves, Admin closes the bill and the table resets for the next guest.

## How it works

1. **Customer** scans the table QR → sees the menu with pictures and prices → adds items → "Review order" (no prices or totals shown there) → sends it. Name and mobile number are optional. They can follow the status of every order live.
2. **Admin** approves the order (or rejects the whole order, or just one item) → it goes to the **Kitchen**.
3. **Kitchen** marks it ready. If an item can't be made, Kitchen taps "Can't make", enters a reason and Admin approves or keeps the item.
4. **Waiter** marks it served.
5. **Admin** previews / prints the bill and clicks **Close bill** → the table is free again. In *Bills* the admin can send a WhatsApp thank-you.
6. Admin can also place an order for any table on behalf of a customer (Tables → click a table).

Admin pages: Orders · Tables · Bills · Menu · Staff · Settings.

## One-time setup

### A. Supabase (database)
1. Open your project → **SQL Editor**.
2. Run `supabase/schema.sql` (only on a brand-new project; skip if you already ran it).
3. Run `supabase/migration_v2.sql` (once). It is safe to run again.
4. **Authentication → Users → Add user** (tick *Auto Confirm User*) for yourself, then make yourself admin:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
5. Other staff: after step 4 you can create them inside the app (Admin → Staff → Add staff) – see "Staff logins" below.

### B. Run locally
```
npm install
copy .env.example .env.local     (then fill in your Supabase URL and publishable key)
npm run dev
```

### C. Netlify
Environment variables (Site configuration → Environment variables):

| Name | Value | Needed for |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | your project URL | everything |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable (anon) key | everything |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret** key (Supabase → Project Settings → API) | creating staff logins from the Staff page (optional) |

Never put the secret key in a variable starting with `NEXT_PUBLIC_`. Also make sure Netlify *Visitor access* is **None**, otherwise customers are asked to sign in.

Push to GitHub (`git add .`, `git commit`, `git push`) and Netlify deploys automatically.

## First-time use
1. **Settings** → restaurant name, logo, address, phone, tax % → Save.
2. **Menu** → add items, upload a picture for each one, set prices.
3. **Tables** → *Show QR codes* (always from the live website) → print and stick one on each table.
4. **Staff** → add your admins, kitchen team and waiters.

## Staff logins
Any number of admin / kitchen / waiter users can work in the one restaurant. Admin → Staff shows everyone grouped by role, lets you rename, change role, deactivate (a deactivated person can no longer use the app) and shows recent activity (who approved, rejected, closed a bill…).
An admin can't demote or deactivate themselves.

## Thank-you message
The customer's mobile number (optional, asked on the order screen) is saved with the table's bill. After the bill is closed, open **Bills** and click *Send thank-you (WhatsApp)*: WhatsApp opens with the message ready (edit the wording in Settings) and you press send. This is free. Fully automatic SMS / WhatsApp needs a paid provider; it can be added later.
Numbers are assumed to be Indian (10 digits, +91).

## Roles & security
- Guests never log in. They can only call two database functions (`place_order`, `get_table_orders`), protected by a secret per-table token in the QR code. They can never read other tables or any database table directly.
- Staff roles live in `public.profiles` (`admin`, `kitchen`, `waiter`, `none`). Row Level Security enforces them in the database.
- Every approve / reject / serve / bill action is logged in `order_events`.
