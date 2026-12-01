import { driverFromToken, driverState } from "@/lib/fleet/auth";
import { body, json, sameOrigin } from "@/lib/fleet/http";
import { canMove, isUuid, validCoords } from "@/lib/fleet/model";
import { getDelivery, savePosition, updateDelivery, updateDriver } from "@/lib/fleet/store";

// App del repartidor: sus pedidos (GET), envío de posición GPS y cambio de estado de sus entregas (POST).
export const dynamic = "force-dynamic";

// Como mucho una posición cada 4 s por repartidor (en cada instancia del servidor).
const lastPos = new Map<string, number>();

export async function GET(req: Request) {
  const auth = await driverFromToken(new URL(req.url).searchParams.get("t"));
  if (!auth) return json({ ok: false, error: "Enlace no válido o repartidor desactivado." }, 401);
  return json(await driverState(auth.business.id, auth.driver));
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "Origen no permitido." }, 403);
  const b = await body(req);
  const auth = await driverFromToken(b.t);
  if (!auth) return json({ ok: false, error: "Enlace no válido o repartidor desactivado." }, 401);
  const { business, driver } = auth;

  if (b.action === "pos") {
    const c = validCoords(b.lat, b.lng);
    if (!c) return json({ ok: false, error: "Posición no válida." }, 400);
    const now = Date.now();
    if (now - (lastPos.get(driver.id) ?? 0) < 4000) return json({ ok: true, throttled: true });
    lastPos.set(driver.id, now);
    const acc = Number(b.accuracy);
    const spd = Number(b.speed);
    const r = await savePosition(business.id, driver.id, { ...c, accuracy: Number.isFinite(acc) ? Math.min(acc, 100000) : null, speed: Number.isFinite(spd) ? spd : null });
    return json({ ok: r.ok });
  }
  if (b.action === "stop") {
    await updateDriver(business.id, driver.id, { sharing: false });
    return json({ ok: true });
  }
  if (b.action === "estado") {
    if (!isUuid(b.id) || (b.status !== "en_camino" && b.status !== "entregado")) return json({ ok: false, error: "Petición no válida." }, 400);
    const d = await getDelivery(business.id, b.id);
    if (!d || d.driver_id !== driver.id) return json({ ok: false, error: "Ese pedido no es tuyo." }, 403);
    if (!canMove(d.status, b.status)) return json({ ok: false, error: "Ese cambio no es posible." }, 400);
    await updateDelivery(business.id, d.id, { status: b.status });
    return json(await driverState(business.id, driver));
  }
  return json({ ok: false, error: "Acción desconocida." }, 400);
}
