import { originOf, panelFromToken, panelState } from "@/lib/fleet/auth";
import { body, json, sameOrigin } from "@/lib/fleet/http";
import { canMove, DELIVERY_STATUSES, STATUS_LABEL, isUuid, parseNewDelivery, parseNewDriver, type DeliveryStatus } from "@/lib/fleet/model";
import { createDelivery, createDriver, deleteDriver, geocode, getDelivery, getDriver, updateDelivery, updateDriver } from "@/lib/fleet/store";

// Panel de cada empresa: estado del reparto (GET) y acciones (POST). La llave es el enlace firmado del panel.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t");
  const auth = await panelFromToken(t);
  if (!auth) return json({ ok: false, error: "Enlace no válido o caducado." }, 401);
  return json(await panelState(auth.business.id, originOf(req)));
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "Origen no permitido." }, 403);
  const b = await body(req);
  const auth = await panelFromToken(b.t);
  if (!auth) return json({ ok: false, error: "Enlace no válido o caducado." }, 401);
  const biz = auth.business.id;
  const fail = (error: string, status = 400) => json({ ok: false, error }, status);

  switch (b.action) {
    case "pedido": {
      const p = parseNewDelivery(b);
      if (!p.ok) return fail(p.error);
      if (p.value.driver_id && !(await getDriver(biz, p.value.driver_id))) return fail("Repartidor no válido.");
      const dest = await geocode(p.value.address, auth.business.area || "");
      const r = await createDelivery(biz, { ...p.value, dest_lat: dest?.lat ?? null, dest_lng: dest?.lng ?? null });
      if (!r.ok) return fail("No se pudo crear el pedido.", 502);
      break;
    }
    case "estado": {
      if (!isUuid(b.id) || !DELIVERY_STATUSES.includes(b.status as DeliveryStatus)) return fail("Petición no válida.");
      const d = await getDelivery(biz, b.id);
      if (!d) return fail("Pedido no encontrado.", 404);
      const to = b.status as DeliveryStatus;
      if (!canMove(d.status, to)) return fail(`No se puede pasar de ${STATUS_LABEL[d.status]} a ${STATUS_LABEL[to]}.`);
      const r = await updateDelivery(biz, b.id, { status: to });
      if (!r.ok) return fail("No se pudo actualizar.", 502);
      break;
    }
    case "asignar": {
      if (!isUuid(b.id) || (b.driver_id !== null && !isUuid(b.driver_id))) return fail("Petición no válida.");
      const d = await getDelivery(biz, b.id);
      if (!d || d.status === "entregado" || d.status === "cancelado") return fail("Ese pedido ya está cerrado.");
      const driverId = (b.driver_id as string | null) ?? null;
      if (driverId && !(await getDriver(biz, driverId))) return fail("Repartidor no válido.");
      const status: DeliveryStatus = driverId ? (d.status === "en_camino" ? "en_camino" : "asignado") : "pendiente";
      const r = await updateDelivery(biz, b.id, { driver_id: driverId, status });
      if (!r.ok) return fail("No se pudo asignar.", 502);
      break;
    }
    case "repartidor": {
      const p = parseNewDriver(b);
      if (!p.ok) return fail(p.error);
      const r = await createDriver(biz, p.value);
      if (!r.ok) return fail("No se pudo añadir el repartidor.", 502);
      break;
    }
    case "repartidor-activo": {
      if (!isUuid(b.id) || typeof b.active !== "boolean") return fail("Petición no válida.");
      const r = await updateDriver(biz, b.id, b.active ? { active: true } : { active: false, sharing: false });
      if (!r.ok) return fail("No se pudo cambiar.", 502);
      break;
    }
    case "repartidor-borrar": {
      if (!isUuid(b.id)) return fail("Petición no válida.");
      const r = await deleteDriver(biz, b.id);
      if (!r.ok) return fail("No se pudo borrar.", 502);
      break;
    }
    default:
      return fail("Acción desconocida.");
  }
  return json(await panelState(biz, originOf(req)));
}
