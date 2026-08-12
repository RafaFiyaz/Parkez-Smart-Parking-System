export type SlotStatus = "available" | "occupied" | "soon" | "reserved";

export type Slot = {
  id: string;
  label: string;
  zone: string;
  floor: string;
  status: SlotStatus;
  category: string;
  distance_m: number;
  coordinates: { x: number; y: number };
  updated_at: string;
};

export type Booking = {
  id: string;
  slot_id: string;
  slot_label: string;
  zone: string;
  user_name: string;
  phone: string;
  vehicle_number: string;
  vehicle_type: string;
  access_type: string;
  status: "active" | "arrived" | "cancelled" | "expired";
  booked_at: string;
  arrival_deadline: string;
  arrived_at?: string | null;
};

export type Dashboard = {
  total: number;
  available: number;
  occupied: number;
  soon: number;
  occupancy_percent: number;
  active_bookings: number;
  updated_at: string;
  zones: { id: string; name: string; short_name: string; levels: number; total_slots: number }[];
};

export type Zone = { id: string; name: string; short_name: string; levels: number; total_slots: number };

export type AdminStats = {
  total_slots: number;
  available_slots: number;
  occupied_slots: number;
  booked_slots: number;
  soon_slots: number;
  active_reservations: number;
  completed_bookings: number;
  expired_bookings: number;
  zones: Zone[];
  recent_bookings: Booking[];
};