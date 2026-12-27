export type Persona = "female" | "male" | "any";

export interface Profile {
  display_name: string;
  gender: string;
  occupation: string;
  home_city: string;
  with_pets: boolean;
  accessible: boolean;
  travel_types: string[];
  food_prefs: string[];
  favorite_places: string;
}

export interface SettingsResponse {
  persona?: Persona;
}

/* ---------- Корзина и заказы ---------- */

export interface HotelCartItem {
  type?: "hotel";
  id: number | string;
  name: string;
  kind?: string;
  kind_label?: string;
  city: string;
  address?: string;
  nights: number;
  subtotal: number;
  price_per_night_est: number;
}

export interface TicketCartItem {
  type: "ticket";
  ticket_id: number | string;
  origin: string;
  destination: string;
  depart_at?: string;
  duration_min?: number;
  transfers?: number;
  subtotal: number;
  url?: string;
}

export type CartItem = HotelCartItem | TicketCartItem;

export interface Cart {
  items: CartItem[];
  total: number;
}

export interface Order {
  code: string;
  created_at: string;
  total: number;
  provider?: string;
  items: { name: string }[];
}

export interface OrdersResponse {
  orders: Order[];
}

export type CheckoutResponse =
  | { mode: "demo"; order: Order }
  | { mode: "invoice"; url: string };

/* ---------- Рядом ---------- */

export interface NearbyCategory {
  key: string;
  label?: string;
  suggested?: boolean;
}

export interface NearbyBadge {
  key?: string;
  text?: string;
  match?: boolean;
}

export interface NearbyPlace {
  name: string;
  kind?: string;
  kind_key?: string;
  cuisine?: string;
  cuisine_keys?: string[];
  address?: string;
  distance_m: number;
  badges?: NearbyBadge[];
  opening_hours?: string;
  lat: number;
  lon: number;
  website?: string;
}

export interface NearbyResponse {
  items: NearbyPlace[];
  total: number;
  offline?: boolean;
}

export interface GeocodeResult {
  name: string;
  label: string;
  lat: number;
  lon: number;
}
