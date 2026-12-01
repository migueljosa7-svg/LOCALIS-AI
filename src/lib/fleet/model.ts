// Reparto con GPS propio: reglas puras (estados, validación, distancias). Sin red ni base de datos.

export const DELIVERY_STATUSES = ["pendiente", "asignado", "en_camino", "entregado", "cancelado"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const STATUS_LABEL: Record<DeliveryStatus, string> = {
  pendiente: "Pendiente",
  asignado: "Asignado",
  en_camino: "En camino",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

/** Qué cambios de estado se permiten (el resto se rechaza). */
const NEXT: Record<DeliveryStatus, DeliveryStatus[]> = {
  pendiente: ["asignado", "en_camino", "cancelado"],
  asignado: ["pendiente", "en_camino", "cancelado"],
  en_camino: ["entregado", "asignado", "cancelado"],
  entregado: [],
  cancelado: ["pendiente"],
};
export const canMove = (from: DeliveryStatus, to: DeliveryStatus): boolean => from === to || NEXT[from].includes(to);

export interface Driver {
  id: string;
  name: string;
  phone: string | null;
  active: boolean;
  sharing: boolean;
  last_lat: number | null;
  last_lng: number | null;
  last_accuracy: number | null;
  last_speed: number | null;
  last_at: string | null;
}

export interface Delivery {
  id: string;
  created_at: string;
  updated_at: string;
  customer_name: string;
  customer_phone: string | null;
  address: string;
  notes: string | null;
  status: DeliveryStatus;
  driver_id: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  picked_at: string | null;
  delivered_at: string | null;
}

/** Un repartidor está «en directo» si ha enviado su posición en los últimos 2 minutos. */
export const LIVE_MS = 2 * 60 * 1000;
export const isLive = (d: Pick<Driver, "sharing" | "last_at">, now = Date.now()): boolean => d.sharing && !!d.last_at && now - Date.parse(d.last_at) < LIVE_MS;

export function validCoords(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180 || (a === 0 && b === 0)) return null;
  return { lat: Math.round(a * 1e6) / 1e6, lng: Math.round(b * 1e6) / 1e6 };
}

/** Distancia en metros (fórmula del haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toR = (x: number) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Minutos estimados en ciudad (≈ 22 km/h de media con un 30 % extra por calles), mínimo 1. */
export function etaMinutes(meters: number): number {
  return Math.max(1, Math.round(((meters * 1.3) / 22_000) * 60));
}

export const fmtDistance = (m: number): string => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max) : "");

export interface NewDelivery {
  customer_name: string;
  customer_phone: string | null;
  address: string;
  notes: string | null;
  driver_id: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function parseNewDelivery(raw: Record<string, unknown>): { ok: true; value: NewDelivery } | { ok: false; error: string } {
  const customer_name = clean(raw.customer_name, 120);
  const address = clean(raw.address, 240);
  const phone = clean(raw.customer_phone, 40);
  if (!customer_name) return { ok: false, error: "Escribe el nombre del cliente." };
  if (address.length < 3) return { ok: false, error: "Escribe la dirección de entrega." };
  if (phone && !/^[+\d\s().-]{6,40}$/.test(phone)) return { ok: false, error: "El teléfono no es válido." };
  const driver = raw.driver_id === "" || raw.driver_id == null ? null : raw.driver_id;
  if (driver !== null && !isUuid(driver)) return { ok: false, error: "Repartidor no válido." };
  return { ok: true, value: { customer_name, customer_phone: phone || null, address, notes: clean(raw.notes, 500) || null, driver_id: driver } };
}

export function parseNewDriver(raw: Record<string, unknown>): { ok: true; value: { name: string; phone: string | null } } | { ok: false; error: string } {
  const name = clean(raw.name, 80);
  const phone = clean(raw.phone, 40);
  if (!name) return { ok: false, error: "Escribe el nombre del repartidor." };
  if (phone && !/^[+\d\s().-]{6,40}$/.test(phone)) return { ok: false, error: "El teléfono no es válido." };
  return { ok: true, value: { name, phone: phone || null } };
}

/** wa.me con el número en formato internacional (España por defecto). */
export function waLink(phone: string | null | undefined, text: string): string {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  const num = /^[6-9]\d{8}$/.test(d) ? `34${d}` : d;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

export const mapsDirections = (address: string, dest?: { lat: number; lng: number } | null): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest ? `${dest.lat},${dest.lng}` : address)}&travelmode=driving`;
