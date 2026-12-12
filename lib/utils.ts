import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const money = (n: number | string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(n));

export type Role = "admin" | "kitchen" | "waiter" | "none";
export type OrderStatus = "pending" | "approved" | "preparing" | "ready" | "served" | "rejected";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Waiting for approval",
  approved: "Sent to kitchen",
  preparing: "Being prepared",
  ready: "Ready to serve",
  served: "Served",
  rejected: "Rejected",
};

export const STATUS_COLOR: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-blue-100 text-blue-800",
  preparing: "bg-indigo-100 text-indigo-800",
  ready: "bg-emerald-100 text-emerald-800",
  served: "bg-stone-200 text-stone-700",
  rejected: "bg-red-100 text-red-700",
};
