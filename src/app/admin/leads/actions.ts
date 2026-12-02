"use server";

import { revalidatePath } from "next/cache";
import { OPP_STATUSES, deleteOpportunities, insertOpportunities, listOpportunityKeys, setOpportunitiesStatus, type OppStatus } from "@/lib/db";
import { MAX_CSV_BYTES, parseCsv, planImport } from "@/lib/opportunities/import";

// «Importar CSV» del panel (protegido por el middleware de /admin): mismas reglas que scripts/import-opportunities.mjs.
export interface ImportState {
  ok?: boolean;
  applied?: boolean;
  message?: string;
  errors?: string[];
  inserted?: number;
  existing?: number;
  repeated?: number;
  preview?: { company: string; score: number; priority: string; problem: string }[];
}

export async function importOpportunitiesAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const file = form.get("file");
  const apply = form.get("mode") === "importar";
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Elige el archivo CSV." };
  if (file.size > MAX_CSV_BYTES) return { ok: false, message: "El archivo pesa demasiado (máx. 3 MB). Divídelo en tandas." };
  const rows = parseCsv(await file.text());
  if (rows.length === 0) return { ok: false, message: "El archivo no tiene filas." };
  const keys = await listOpportunityKeys();
  if (!keys.ok) return { ok: false, message: `No se pudo leer el panel (${keys.message ?? keys.reason}). ¿Está conectada la base de datos?` };
  const plan = planImport(rows, keys.data);
  if (plan.errors.length) return { ok: false, message: "El archivo tiene errores: no se ha importado nada.", errors: plan.errors.slice(0, 20) };
  const summary = {
    existing: plan.existing.length,
    repeated: plan.repeated.length,
    preview: plan.insert.slice(0, 12).map((r) => ({ company: r.company, score: r.score, priority: r.priority, problem: r.problem })),
  };
  if (!apply) return { ok: true, applied: false, inserted: plan.insert.length, ...summary };
  if (plan.insert.length) {
    const r = await insertOpportunities(plan.insert);
    if (!r.ok) return { ok: false, message: `Supabase no aceptó la importación (${r.message ?? r.reason}). No se ha guardado esa tanda.` };
  }
  revalidatePath("/admin/leads");
  revalidatePath("/admin");
  return { ok: true, applied: true, inserted: plan.insert.length, ...summary };
}

// Acciones en bloque de la tabla de oportunidades (selección múltiple).
export async function deleteOpportunitiesAction(ids: string[]): Promise<{ ok: boolean; message?: string }> {
  if (!Array.isArray(ids) || ids.length === 0) return { ok: false, message: "No hay nada seleccionado." };
  const r = await deleteOpportunities(ids.map(String));
  revalidatePath("/admin/leads");
  return r.ok ? { ok: true } : { ok: false, message: `No se pudo borrar (${r.message ?? r.reason}).` };
}

export async function setOpportunitiesStatusAction(ids: string[], status: string): Promise<{ ok: boolean; message?: string }> {
  if (!Array.isArray(ids) || ids.length === 0) return { ok: false, message: "No hay nada seleccionado." };
  if (!OPP_STATUSES.includes(status as OppStatus)) return { ok: false, message: "Estado no válido." };
  const r = await setOpportunitiesStatus(ids.map(String), status as OppStatus);
  revalidatePath("/admin/leads");
  return r.ok ? { ok: true } : { ok: false, message: `No se pudo actualizar (${r.message ?? r.reason}).` };
}
