import "server-only";
// Crea un BORRADOR de negocio de Stella (siempre DESACTIVADO) a partir de un borrador de ficha.
// Lo usa «Diseña tu web» cuando el cliente marca «Quiero Stella»: así el negocio aparece en /admin/stella
// con su información desde el primer día. Si algún dato no es válido, se guarda sin él (nunca se inventa).
import { buildFicha, type FichaInput } from "./ficha";
import { draftToFichaInput, type FichaDraft } from "./ingest";
import { fetchBusiness, saveBusiness } from "./store";

export async function createStellaDraft(fields: FichaDraft, base: { name: string; notes: string }): Promise<{ ok: boolean; id?: string; message?: string }> {
  const input = draftToFichaInput(fields, base);
  // Identificador libre: peluqueria-ana, peluqueria-ana-2…
  let id = input.id === "localis" ? "localis-cliente" : input.id;
  for (let n = 2; n < 8 && (await fetchBusiness(id)); n++) id = `${input.id.slice(0, 36)}-${n}`;
  const attempts: FichaInput[] = [
    { ...input, id },
    // Segundo intento sin los campos que más fallan al venir de texto libre.
    { ...input, id, whatsapp: "", domains: "", privacyUrl: "", notifyEmail: "", notes: `${input.notes}\n(Algunos datos de contacto no eran válidos y se han omitido: revisa el dossier en Word.)`.slice(0, 4000) },
    { ...input, id, services: "", faqs: "", whatsapp: "", domains: "", privacyUrl: "", notifyEmail: "", about: input.about.slice(0, 1200), notes: `${input.notes}\n(Servicios y preguntas no se pudieron leer: están en el dossier en Word.)`.slice(0, 4000) },
  ];
  for (const a of attempts) {
    const built = buildFicha(a);
    if (!built.ok) continue;
    const r = await saveBusiness(built.value, { create: true });
    return r.ok ? { ok: true, id: built.value.id } : { ok: false, message: r.message ?? r.reason };
  }
  return { ok: false, message: "datos no válidos" };
}
