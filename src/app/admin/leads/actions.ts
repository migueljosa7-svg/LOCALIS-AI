"use server";

import { revalidatePath } from "next/cache";
import { OPP_STATUSES, deleteOpportunities, insertOpportunities, listOpportunityKeys, setOpportunitiesStatus, type OppStatus } from "@/lib/db";
import { MAX_CSV_BYTES, parseCsv, planImport } from "@/lib/opportunities/import";

// «Importar CSV» del panel (protegido por el middleware de /admin): mismas reglas que scripts/import-opportunities.mjs.
export interface ImportState {
  ok?: boolean;
  applied?: boolean;
  /** la página está desactualizada (hubo un despliegue con el panel abierto): hay que recargar */
  stale?: boolean;
  message?: string;
  errors?: string[];
  inserted?: number;
  existing?: number;
  repeated?: number;
  preview?: { company: string; score: number; priority: string; problem: string }[];
}

// Nunca lanza: cualquier fallo vuelve como mensaje claro (un error sin capturar mostraría la página genérica de error).
export async function importOpportunitiesAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  try {
    return await runImport(form);
  } catch (e) {
    console.error("[oportunidades] importación:", e instanceof Error ? e.message : e);
    return { ok: false, message: `No se pudo completar la importación (${e instanceof Error ? e.message.slice(0, 160) : "error desconocido"}). No se ha guardado nada de esta tanda que no aparezca ya en la tabla.` };
  }
}

async function runImport(form: FormData): Promise<ImportState> {
  const file = form.get("file");
  const apply = form.get("mode") === "importar";
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Elige el archivo CSV." };
  if (file.size > MAX_CSV_BYTES) return { ok: false, message: "El archivo pesa demasiado (máx. 3 MB). Divídelo en tandas." };
  if (!/\.csv$/i.test(file.name) && !/csv|text|excel/i.test(file.type)) return { ok: false, message: "El archivo no es un CSV. Guárdalo como «CSV (delimitado por punto y coma)»." };
  const text = await file.text();
  if (text.includes("�")) return { ok: false, message: "El archivo no está en UTF-8 (las tildes salen como «�»). En Excel: Guardar como → «CSV UTF-8»." };
  const rows = parseCsv(text);
  if (rows.length === 0) return { ok: false, message: "El archivo no tiene filas." };
  if (!("company" in rows[0]) || !("source_url" in rows[0])) return { ok: false, message: "No es un archivo del Lead Engine: faltan las columnas «company» y «source_url» en la primera fila." };
  const keys = await listOpportunityKeys();
  if (!keys.ok) return { ok: false, message: `No se pudo leer el panel (${keys.message ?? keys.reason}). ¿Está conectada la base de datos?` };
  const plan = planImport(rows, keys.data);
  if (plan.errors.length) return { ok: false, message: "El archivo tiene errores: no se ha importado nada. Corrige estas filas:", errors: plan.errors.slice(0, 20) };
  const summary = {
    existing: plan.existing.length,
    repeated: plan.repeated.length,
    preview: plan.insert.slice(0, 12).map((r) => ({ company: r.company, score: r.score, priority: r.priority, problem: r.problem })),
  };
  if (!apply) return { ok: true, applied: false, inserted: plan.insert.length, ...summary };

  // Se guarda por bloques; si Supabase rechaza un bloque, se reintenta fila a fila para guardar las buenas y decir cuál falla.
  let inserted = 0;
  const failed: string[] = [];
  for (let i = 0; i < plan.insert.length; i += 200) {
    const block = plan.insert.slice(i, i + 200);
    const r = await insertOpportunities(block);
    if (r.ok) {
      inserted += block.length;
      continue;
    }
    for (const [j, row] of block.entries()) {
      const one = await insertOpportunities([row]);
      if (one.ok) inserted++;
      else failed.push(`fila ${plan.lines[i + j]} «${row.company}»: ${one.message ?? one.reason}`);
    }
  }
  revalidatePath("/admin/leads");
  revalidatePath("/admin");
  if (failed.length && !inserted) return { ok: false, message: "Supabase no aceptó ninguna fila. Motivo de cada una:", errors: failed.slice(0, 20) };
  return { ok: true, applied: true, inserted, ...summary, ...(failed.length ? { message: `${failed.length} fila(s) no se pudieron guardar (el resto sí):`, errors: failed.slice(0, 20) } : {}) };
}

// Acciones en bloque de la tabla de oportunidades (selección múltiple).
export async function deleteOpportunitiesAction(ids: string[]): Promise<{ ok: boolean; message?: string }> {
  try {
    if (!Array.isArray(ids) || ids.length === 0) return { ok: false, message: "No hay nada seleccionado." };
    const r = await deleteOpportunities(ids.map(String));
    revalidatePath("/admin/leads");
    return r.ok ? { ok: true } : { ok: false, message: `No se pudo borrar (${r.message ?? r.reason}).` };
  } catch (e) {
    return { ok: false, message: `No se pudo borrar (${e instanceof Error ? e.message.slice(0, 120) : "error"}).` };
  }
}

export async function setOpportunitiesStatusAction(ids: string[], status: string): Promise<{ ok: boolean; message?: string }> {
  try {
    if (!Array.isArray(ids) || ids.length === 0) return { ok: false, message: "No hay nada seleccionado." };
    if (!OPP_STATUSES.includes(status as OppStatus)) return { ok: false, message: "Estado no válido." };
    const r = await setOpportunitiesStatus(ids.map(String), status as OppStatus);
    revalidatePath("/admin/leads");
    return r.ok ? { ok: true } : { ok: false, message: `No se pudo actualizar (${r.message ?? r.reason}).` };
  } catch (e) {
    return { ok: false, message: `No se pudo actualizar (${e instanceof Error ? e.message.slice(0, 120) : "error"}).` };
  }
}
