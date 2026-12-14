import type { OrderStatus } from "@/lib/utils";

export type ItemStatus = "active" | "reject_requested" | "rejected" | "returned";

export type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  image_url: string | null;
  available?: boolean;
};

export type Settings = {
  restaurant_name: string;
  tagline: string | null;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  tax_percent: number;
  thank_you_template: string;
};

export type OrderItem = {
  id: string;
  name: string;
  qty: number;
  price: number;
  status: ItemStatus;
  reject_reason: string | null;
};

export type OrderRow = {
  id: string;
  table_number: number;
  status: OrderStatus;
  note: string | null;
  created_at: string;
  order_items: OrderItem[];
};

export const DEFAULT_SETTINGS: Settings = {
  restaurant_name: "Smart Restaurant",
  tagline: null,
  logo_url: null,
  address: null,
  phone: null,
  tax_percent: 0,
  thank_you_template:
    "Thank you for dining at {restaurant}, {name}! Your bill was {amount}. We hope to see you again soon 🙏",
};
