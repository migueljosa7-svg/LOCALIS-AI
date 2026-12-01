import "server-only";
// Lectura de la información del negocio CON IA (Claude). Preparado para cuando haya clave de Anthropic:
// basta con añadir ANTHROPIC_API_KEY en Vercel. Sin clave, o si la IA falla, se usa el extractor por reglas
// (./ingest.ts), que funciona siempre. Solo se llama desde el panel /admin (autenticado), nunca desde la web
// pública, para que nadie pueda gastar crédito desde fuera.
import Anthropic from "@anthropic-ai/sdk";
import { readConfig } from "./config";
import { extractFromText, mergeDrafts, slugify, toWhatsapp, type FichaDraft, type IngestResult } from "./ingest";

export const aiIngestAvailable = (): boolean => Boolean(process.env.ANTHROPIC_API_KEY?.trim()) && process.env.STELLA_ENABLED?.trim().toLowerCase() !== "false";

const SYSTEM = `Eres el asistente de alta de LOCALIS AI. Recibes información de un negocio (texto pegado o un documento Word) y la conviertes en la ficha que usará Stella, su asistente virtual.
Reglas:
- Usa SOLO datos que aparezcan en el texto. No inventes precios, horarios, teléfonos ni servicios. Si algo no está, déjalo vacío.
- Escribe en español, frases breves y claras.
- Devuelve EXCLUSIVAMENTE un objeto JSON válido, sin texto antes ni después, con estas claves (todas string salvo las listas):
{"name":"","sector":"","area":"","about":"(máx. 1000 caracteres: qué hace, para quién, qué lo diferencia, dirección si aparece)","services":[{"name":"","price":"","detail":""}],"faqs":[{"q":"","a":""}],"hours":"","whatsapp":"","phone":"","email":"","web":"","notAvailable":[""],"greeting":""}
- "faqs": incluye las preguntas que aparezcan y, si el texto lo permite sin inventar, convierte datos claros en preguntas útiles (p. ej. horario, formas de pago, cómo pedir cita).
- Máximo 30 servicios y 20 preguntas.`;

interface AiShape {
  name?: string;
  sector?: string;
  area?: string;
  about?: string;
  services?: { name?: string; price?: string; detail?: string }[];
  faqs?: { q?: string; a?: string }[];
  hours?: string;
  whatsapp?: string;
  phone?: string;
  email?: string;
  web?: string;
  notAvailable?: string[];
  greeting?: string;
}

const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[|\n\r]+/g, " ").trim().slice(0, max) : "");

export function aiToDraft(j: AiShape): FichaDraft {
  const d: FichaDraft = {};
  if (s(j.name, 120)) {
    d.name = s(j.name, 120);
    d.id = slugify(d.name);
  }
  if (s(j.sector, 120)) d.sector = s(j.sector, 120);
  if (s(j.area, 120)) d.area = s(j.area, 120);
  if (typeof j.about === "string" && j.about.trim()) d.about = j.about.trim().slice(0, 1200);
  const services = (Array.isArray(j.services) ? j.services : []).map((x) => [s(x?.name, 80), s(x?.price, 60), s(x?.detail, 240)]).filter((x) => x[0]).slice(0, 40);
  if (services.length) d.services = services.map((x) => x.join(" | ").replace(/( \| )+$/, "")).join("\n");
  const faqs = (Array.isArray(j.faqs) ? j.faqs : []).map((x) => [s(x?.q, 160), s(x?.a, 600)]).filter((x) => x[0] && x[1]).slice(0, 40);
  if (faqs.length) d.faqs = faqs.map((x) => `${x[0]} | ${x[1]}`).join("\n");
  if (s(j.hours, 300)) d.hours = s(j.hours, 300);
  const wa = toWhatsapp(s(j.whatsapp, 40));
  if (wa) d.whatsapp = wa;
  if (s(j.phone, 40)) d.phone = s(j.phone, 40);
  const em = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/.exec(s(j.email, 160))?.[0];
  if (em) d.notifyEmail = em.toLowerCase();
  const host = s(j.web, 200).replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) d.domains = host;
  const na = (Array.isArray(j.notAvailable) ? j.notAvailable : []).map((x) => s(x, 200)).filter(Boolean).slice(0, 20);
  if (na.length) d.notAvailable = na.join("\n");
  if (s(j.greeting, 400)) d.greeting = s(j.greeting, 400);
  return d;
}

/** Extrae con IA si está disponible; si no, por reglas. Nunca lanza. */
export async function ingestText(text: string, opts: { useAi?: boolean } = {}): Promise<IngestResult> {
  const rules = extractFromText(text);
  if (opts.useAi === false || !aiIngestAvailable()) return rules;
  try {
    const client = new Anthropic({ maxRetries: 1, timeout: 45_000 });
    const msg = await client.messages.create({
      model: readConfig().model,
      max_tokens: 3000,
      system: SYSTEM,
      messages: [{ role: "user", content: `Información del negocio:\n"""\n${text.slice(0, 30_000)}\n"""` }],
    });
    const out = msg.content.map((c) => (c.type === "text" ? c.text : "")).join("");
    const json = out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1);
    const draft = aiToDraft(JSON.parse(json) as AiShape);
    const fields = mergeDrafts(draft, rules.fields);
    // Avisos recalculados sobre el resultado final.
    const warnings = rules.warnings.filter((w) => (w.includes("nombre") ? !fields.name : w.includes("servicios") ? !fields.services : w.includes("WhatsApp") ? !fields.whatsapp : true));
    return { fields, found: describe(fields), warnings, mode: "ia" };
  } catch (e) {
    console.error("[stella/ingest] IA no disponible, se usan reglas:", e instanceof Error ? e.message.slice(0, 160) : e);
    return { ...rules, warnings: [...rules.warnings, "La lectura con IA ha fallado; se ha usado la lectura automática por reglas."] };
  }
}

function describe(f: FichaDraft): string[] {
  const n = (v?: string) => (v ? v.split("\n").filter(Boolean).length : 0);
  return [
    f.name && `nombre «${f.name}»`,
    f.about && "descripción del negocio",
    n(f.services) && `${n(f.services)} servicio(s)`,
    n(f.faqs) && `${n(f.faqs)} pregunta(s) frecuente(s)`,
    f.hours && "horario",
    f.phone && "teléfono",
    f.whatsapp && "WhatsApp",
    f.notifyEmail && "email",
    f.domains && "web",
  ].filter((x): x is string => typeof x === "string");
}
