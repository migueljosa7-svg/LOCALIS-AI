import { NextResponse } from "next/server";
import { buildDocx, docxFileName, DOCX_MIME } from "@/lib/docx/docx";
import { dossierBlocks } from "@/lib/stella/ingest";
import { businessDossier, designDossier } from "@/lib/builder/dossier";
import { getDesign } from "@/lib/builder/store";
import { fetchBusiness } from "@/lib/stella/store";

// Descarga en Word (.docx) del dossier de un negocio (?negocio=<id>) o de un diseño del configurador (?diseno=<uuid>).
// Protegido por src/middleware.ts. Se genera al vuelo: no se guarda ningún archivo.
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const negocio = u.searchParams.get("negocio") ?? "";
  const diseno = u.searchParams.get("diseno") ?? "";
  let data;
  if (/^[a-z0-9-]{2,40}$/.test(negocio)) {
    const b = await fetchBusiness(negocio);
    if (!b) return new NextResponse("Negocio no encontrado", { status: 404 });
    data = businessDossier(b);
  } else if (UUID.test(diseno)) {
    const d = await getDesign(diseno);
    if (!d.ok || !d.row) return new NextResponse("Diseño no encontrado", { status: 404 });
    data = designDossier(d.row.config, { reference: d.row.id });
  } else {
    return new NextResponse("Petición no válida", { status: 400 });
  }
  const bytes = buildDocx(dossierBlocks(data), { title: `Dossier para Stella · ${data.name || "Negocio"}` });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": DOCX_MIME,
      "Content-Disposition": `attachment; filename="${docxFileName(`dossier-stella-${data.name || "negocio"}`)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
