"use server";

import { redirect } from "next/navigation";
import { buildFicha } from "@/lib/stella/ficha";
import { draftToFichaInput, slugify } from "@/lib/stella/ingest";
import { fetchBusiness, saveBusiness } from "@/lib/stella/store";
import { getPanel, savePanel } from "@/lib/fleet/store";

// Acciones del panel interno (protegidas por el middleware de /admin).
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const ID = /^[a-z0-9-]{2,40}$/;

/** Alta rápida de una empresa (solo nombre y zona). Stella queda desactivada; el panel y el reparto ya funcionan. */
export async function createCompanyAction(form: FormData): Promise<void> {
  const name = str(form, "name").slice(0, 120);
  if (name.length < 2) redirect("/admin/empresas?aviso=nombre");
  let id = slugify(name) || "empresa";
  for (let n = 2; n < 10 && (await fetchBusiness(id)); n++) id = `${slugify(name).slice(0, 36)}-${n}`;
  const built = buildFicha(draftToFichaInput({ name, id, area: str(form, "area").slice(0, 120), sector: str(form, "sector").slice(0, 120) }, { name, notes: "Empresa creada desde «Empresas y reparto». Completa su ficha de Stella cuando la contrate." }));
  if (!built.ok) redirect("/admin/empresas?aviso=error");
  const r = await saveBusiness(built.value, { create: true });
  if (!r.ok) redirect("/admin/empresas?aviso=bd");
  await savePanel(built.value.id, { modules: form.get("stella") ? ["reparto", "stella"] : ["reparto"] });
  redirect(`/admin/empresas?aviso=creada#${built.value.id}`);
}

export async function updatePanelAction(form: FormData): Promise<void> {
  const id = str(form, "id");
  if (!ID.test(id)) redirect("/admin/empresas");
  const color = str(form, "color");
  const modules = ["reparto", "stella"].filter((m) => form.get(`m_${m}`));
  const r = await savePanel(id, { brand_color: /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : "#22d3ee", modules });
  redirect(`/admin/empresas?aviso=${r.ok ? "guardado" : "bd"}#${id}`);
}

/** Anula el enlace actual del panel y genera uno nuevo (p. ej. si la empresa lo ha compartido por error). */
export async function rotatePanelAction(form: FormData): Promise<void> {
  const id = str(form, "id");
  if (!ID.test(id)) redirect("/admin/empresas");
  const { ok, panel } = await getPanel(id);
  if (!ok) redirect("/admin/empresas?aviso=bd");
  const r = await savePanel(id, { link_version: panel.link_version + 1, modules: panel.modules, brand_color: panel.brand_color });
  redirect(`/admin/empresas?aviso=${r.ok ? "renovado" : "bd"}#${id}`);
}
