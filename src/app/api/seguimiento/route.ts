import { trackFromToken, trackState } from "@/lib/fleet/auth";
import { json } from "@/lib/fleet/http";

// Seguimiento del pedido para el cliente final (solo lectura, solo su pedido).
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await trackFromToken(new URL(req.url).searchParams.get("t"));
  if (!auth) return json({ ok: false, error: "Enlace de seguimiento no válido." }, 404);
  return json(await trackState(auth.business, auth.delivery));
}
