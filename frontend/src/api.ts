import Constants from "expo-constants";
import { AdminStats, Booking, Dashboard, Slot, SlotStatus } from "./types";

const configuredUrl = Constants.expoConfig?.extra?.backendUrl ?? process.env.EXPO_PUBLIC_BACKEND_URL ?? process.env.EXPO_BACKEND_URL;
const API_BASE = `${configuredUrl ?? ""}/api`;

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.detail ?? "Something went wrong");
  return payload as T;
}

export const parkingApi = {
  dashboard: () => request<Dashboard>("/dashboard"),
  slots: (zone?: string, category?: string) => request<Slot[]>(`/slots?zone=${encodeURIComponent(zone ?? "All")}&category=${encodeURIComponent(category ?? "All")}`),
  simulate: () => request<{ slot_id: string; status: SlotStatus }>("/slots/simulate", { method: "POST" }),
  bookings: () => request<Booking[]>("/bookings"),
  createBooking: (body: object) => request<Booking>("/bookings", { method: "POST", body: JSON.stringify(body) }),
  arrive: (id: string) => request<Booking>(`/bookings/${id}/arrive`, { method: "POST" }),
  cancel: (id: string) => request<{ message: string }>(`/bookings/${id}`, { method: "DELETE" }),
  adminStats: () => request<AdminStats>("/admin/stats"),
  updateSlot: (id: string, status: SlotStatus) => request<Slot>(`/admin/slots/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
};