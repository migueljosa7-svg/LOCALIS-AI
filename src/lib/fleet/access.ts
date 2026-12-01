// Enlaces firmados del panel de empresa, de la app del repartidor y del seguimiento del cliente.
// Son la «llave» de cada página: HMAC-SHA256 con un secreto del servidor (Web Crypto, vale en Node y Edge).
// - panel:  acceso de la empresa a SU panel. Se anula subiendo link_version en business_panels.
// - driver: app de un repartidor concreto. Se anula desactivando o borrando al repartidor.
// - track:  seguimiento de UN pedido por su cliente. Solo muestra ese pedido.

export type AccessKind = "panel" | "driver" | "track";
export interface AccessPayload {
  k: AccessKind;
  /** empresa (id de stella_businesses) */
  b: string;
  /** repartidor o pedido */
  d?: string;
  /** versión del enlace del panel */
  v?: number;
}

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array): string => {
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string): Uint8Array => {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
};

async function mac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(`localis-access-v1:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  // 16 bytes de firma: enlaces cortos y de sobra seguros contra adivinación.
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))).slice(0, 16);
}

export async function signAccess(secret: string, p: AccessPayload): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(p)));
  return `${body}.${b64url(await mac(secret, body))}`;
}

export async function verifyAccess(secret: string, token: unknown, kind: AccessKind): Promise<AccessPayload | null> {
  if (typeof token !== "string" || token.length > 400) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  let given: Uint8Array;
  try {
    given = fromB64url(sig);
  } catch {
    return null;
  }
  const want = await mac(secret, body);
  let diff = given.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= (given[i] ?? 0) ^ want[i];
  if (diff !== 0) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as AccessPayload;
    if (p?.k !== kind || typeof p.b !== "string" || !/^[a-z0-9-]{2,40}$/.test(p.b)) return null;
    if (p.d !== undefined && typeof p.d !== "string") return null;
    return p;
  } catch {
    return null;
  }
}

/** Secreto de los enlaces: PANEL_SIGNING_SECRET, o el de Stella, o derivado de la clave de Supabase. */
export function accessSecret(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.PANEL_SIGNING_SECRET?.trim() || env.STELLA_SIGNING_SECRET?.trim() || (env.SUPABASE_SERVICE_ROLE_KEY?.trim() ? `panel:${env.SUPABASE_SERVICE_ROLE_KEY.trim()}` : "");
  return s || null;
}
