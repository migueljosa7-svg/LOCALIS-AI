// «Stella se lo traga»: convierte texto libre (pegado o sacado de un Word) en un BORRADOR de ficha de Stella.
// Funciones puras, sin red: reglas sencillas y predecibles (etiquetas «Nombre:», secciones «Servicios»,
// líneas con €, preguntas «¿…?»). Cuando haya clave de Anthropic, ./ingestAi.ts mejora el resultado con IA,
// pero esto funciona siempre y gratis. Nunca activa nada: una persona revisa la ficha antes de activarla.
import type { FichaInput } from "./ficha";
import type { DocBlock } from "@/lib/docx/docx";

export type FichaDraft = Partial<Record<keyof FichaInput, string>>;

export interface IngestResult {
  fields: FichaDraft;
  /** qué se ha encontrado, en lenguaje llano (para mostrarlo en el panel) */
  found: string[];
  warnings: string[];
  mode: "reglas" | "ia";
}

export const MAX_INGEST_CHARS = 40_000;

export const slugify = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

type Section = "none" | "about" | "services" | "faqs" | "hours" | "notAvailable" | "contact" | "notes" | "greeting" | "extra";

const HEADINGS: [RegExp, Section][] = [
  [/^(servicios?( y precios)?|precios|tarifas|carta|men[uú]|productos|cat[aá]logo|lo que (ofrecemos|hacemos))$/i, "services"],
  [/^(preguntas( frecuentes)?|faqs?|dudas( frecuentes| habituales)?)$/i, "faqs"],
  [/^(horarios?|horario de apertura|cu[aá]ndo abrimos)$/i, "hours"],
  [/^(lo que no (ofrece|ofrecemos|hacemos|hace)|no (ofrecemos|hacemos|disponible)|qu[eé] no hacemos)$/i, "notAvailable"],
  [/^(sobre (nosotros|el negocio|la empresa)|qui[eé]nes somos|qu[eé] hace el negocio|qu[eé] hacemos|descripci[oó]n|el negocio|presentaci[oó]n|la empresa)$/i, "about"],
  [/^(datos del negocio|contacto|datos de contacto|d[oó]nde estamos)$/i, "contact"],
  [/^(notas?( internas| para localis.*)?|observaciones)$/i, "notes"],
  [/^(saludo|mensaje de bienvenida|bienvenida)$/i, "greeting"],
  [/^(informaci[oó]n adicional.*|m[aá]s informaci[oó]n|otros datos|comentarios.*)$/i, "extra"],
];

const LABELS: [RegExp, keyof FichaInput | "address" | "web"][] = [
  [/^(nombre( del negocio| comercial)?|empresa|negocio|raz[oó]n social)$/i, "name"],
  [/^(sector|actividad|tipo de negocio|categor[ií]a)$/i, "sector"],
  [/^(zona|ciudad|localidad|[aá]rea|[aá]rea de servicio|municipio|provincia)$/i, "area"],
  [/^(direcci[oó]n|ubicaci[oó]n|local)$/i, "address"],
  [/^(tel[eé]fono|tel\.?|tlf\.?|m[oó]vil|fijo)$/i, "phone"],
  [/^(whatsapp|wasap|wsp)$/i, "whatsapp"],
  [/^(e-?mail|correo( electr[oó]nico)?|email de avisos)$/i, "notifyEmail"],
  [/^(web|p[aá]gina web|sitio web|dominio|dominios( autorizados)?|url)$/i, "web"],
  [/^(horarios?|horario de apertura)$/i, "hours"],
  [/^(pol[ií]tica de privacidad|privacidad)$/i, "privacyUrl"],
  [/^(saludo|bienvenida)$/i, "greeting"],
];

const BULLET = /^\s*(?:[-–—•*·▪●◦]|\d{1,2}[.)]|[a-z][.)])\s+/i;
const stripBullet = (l: string) => l.replace(BULLET, "").trim();
const cleanHeading = (l: string) =>
  stripBullet(l)
    .replace(/^#+\s*/, "")
    .replace(/\*\*/g, "")
    .replace(/[:.]\s*$/, "")
    .trim();
const PRICE = /((?:desde\s+|a partir de\s+)?\d{1,5}(?:[.,]\d{1,2})?\s?(?:€|eur(?:os)?\b)(?:\s*\/\s*[a-záéíóú]+)?|€\s?\d{1,5}(?:[.,]\d{1,2})?)/i;

function sectionOf(line: string): Section | null {
  const h = cleanHeading(line);
  if (!h || h.length > 60 || h.includes("|")) return null;
  for (const [re, s] of HEADINGS) if (re.test(h)) return s;
  return null;
}

function labelOf(line: string): { key: (typeof LABELS)[number][1]; value: string } | null {
  const m = /^\s*(?:[-•*]\s*)?\**([A-Za-zÁÉÍÓÚÜÑáéíóúüñ.\- ]{2,32}?)\**\s*[:：]\s*(.+)$/.exec(line);
  if (!m) return null;
  for (const [re, key] of LABELS) if (re.test(m[1].trim())) return { key, value: m[2].trim() };
  return null;
}

/** «Corte de pelo — 15 € (incluye lavado)» → «Corte de pelo | 15 € | incluye lavado». */
export function serviceLine(raw: string): string | null {
  const l = stripBullet(raw).replace(/\s+/g, " ").trim();
  if (l.length < 2 || l.length > 260) return null;
  if (l.includes("|")) {
    const [name, price = "", ...rest] = l.split("|").map((p) => p.trim());
    return name ? [name.slice(0, 80), price.slice(0, 60), rest.join(" ").slice(0, 240)].join(" | ").replace(/( \| )+$/, "") : null;
  }
  const pm = PRICE.exec(l);
  if (pm) {
    const before = l.slice(0, pm.index).replace(/[\s:–—.-]+$/, "").trim();
    const after = l.slice(pm.index + pm[0].length).replace(/^[\s:–—.,)(-]+|[)\s]+$/g, "").trim();
    const name = before || after;
    if (!name) return null;
    return [name.slice(0, 80), pm[0].trim().slice(0, 60), before ? after.slice(0, 240) : ""].join(" | ").replace(/( \| )+$/, "");
  }
  const ci = l.indexOf(":");
  if (ci > 1 && ci < 60) return `${l.slice(0, ci).trim().slice(0, 80)} |  | ${l.slice(ci + 1).trim().slice(0, 240)}`.replace(/( \| )+\s*$/, "");
  return l.length <= 80 ? l : `${l.slice(0, 80)}`;
}

const normPhone = (s: string) => s.replace(/[^\d+]/g, "");
export function toWhatsapp(s: string): string {
  const d = s.replace(/\D/g, "").replace(/^00/, "");
  if (/^[6-9]\d{8}$/.test(d)) return `34${d}`;
  return /^\d{9,15}$/.test(d) ? d : "";
}
function hostOf(s: string): string {
  const t = s.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/\s?#,;]/)[0].toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(t) ? t : "";
}

export function extractFromText(input: string): IngestResult {
  const text = input.replace(/\r\n?/g, "\n").replace(/ /g, " ").slice(0, MAX_INGEST_CHARS);
  const lines = text.split("\n").map((l) => l.replace(/\t/g, " ").trim());
  const f: FichaDraft = {};
  const services: string[] = [];
  const faqs: string[] = [];
  const notAvailable: string[] = [];
  const about: string[] = [];
  const hours: string[] = [];
  const notes: string[] = [];
  const loose: string[] = [];
  let address = "";
  const webs: string[] = [];
  let sec: Section = "none";
  let pendingQ = "";

  const set = (k: keyof FichaInput, v: string) => {
    if (v && !f[k]) f[k] = v;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      pendingQ = "";
      continue;
    }
    // Cabecera y avisos del propio dossier de LOCALIS: no son datos del negocio.
    if (/^(dossier para stella\b|\(?pendiente\b)|borrador: revisar antes de activar/i.test(line)) continue;
    const s = sectionOf(line);
    if (s) {
      sec = s;
      pendingQ = "";
      continue;
    }
    // Preguntas frecuentes: «¿…? respuesta», «¿…? | respuesta», «P: … R: …» o pregunta y respuesta en la línea siguiente.
    const body = stripBullet(line);
    const qa = /^(¿[^?]{3,200}\?)\s*(?:\|\s*)?(.*)$/.exec(body) ?? /^(?:P|Pregunta)\s*[:.-]\s*(.+?\?)\s*(?:R|Respuesta)\s*[:.-]\s*(.+)$/i.exec(body);
    if (qa && (sec === "faqs" || sec === "extra" || sec === "none" || body.startsWith("¿"))) {
      if (qa[2]?.trim()) faqs.push(`${qa[1].trim()} | ${qa[2].replace(/^(?:R|Respuesta)\s*[:.-]\s*/i, "").trim()}`);
      else pendingQ = qa[1].trim();
      continue;
    }
    if (pendingQ) {
      faqs.push(`${pendingQ} | ${body.replace(/^(?:R|Respuesta)\s*[:.-]\s*/i, "")}`);
      pendingQ = "";
      continue;
    }
    if (sec === "faqs" && /\?\s*$/.test(body)) {
      pendingQ = body.startsWith("¿") ? body : `¿${body.replace(/^¿?/, "")}`;
      continue;
    }

    const lab = labelOf(line);
    if (lab && sec !== "services") {
      const v = lab.value;
      if (lab.key === "address") address = address || v.slice(0, 200);
      else if (lab.key === "web") webs.push(...v.split(/[,;\s]+/).map(hostOf).filter(Boolean));
      else if (lab.key === "phone") set("phone", v.slice(0, 40));
      else if (lab.key === "whatsapp") set("whatsapp", toWhatsapp(v));
      else if (lab.key === "notifyEmail") set("notifyEmail", (/[^\s@]+@[^\s@]+\.[^\s@]{2,}/.exec(v)?.[0] ?? "").toLowerCase());
      else if (lab.key === "hours") hours.push(v);
      else if (lab.key === "privacyUrl") set("privacyUrl", /^https:\/\//i.test(v) ? v.split(/\s/)[0] : "");
      else set(lab.key, v.slice(0, lab.key === "greeting" ? 400 : 120));
      continue;
    }

    switch (sec) {
      case "services": {
        const sl = serviceLine(line);
        if (sl) services.push(sl);
        break;
      }
      case "hours":
        hours.push(body);
        break;
      case "notAvailable":
        notAvailable.push(body.slice(0, 200));
        break;
      case "about":
        about.push(body);
        break;
      case "notes":
        notes.push(body);
        break;
      case "greeting":
        set("greeting", body.slice(0, 400));
        break;
      default:
        loose.push(line);
    }
  }

  // Líneas sueltas: precios fuera de una sección, y los primeros párrafos como descripción.
  for (const l of loose) {
    if (PRICE.test(l) && l.length <= 140) {
      const sl = serviceLine(l);
      if (sl) services.push(sl);
    } else if (l.length >= 30 && about.join(" ").length < 900) about.push(stripBullet(l));
  }

  // Datos que aparecen sin etiqueta en cualquier parte del texto.
  if (!f.notifyEmail) {
    const em = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.exec(text);
    if (em) f.notifyEmail = em[0].toLowerCase();
  }
  if (!f.phone) {
    const ph = /(?:\+34|0034)?[\s.-]?\b[6-9]\d{2}[\s.-]?\d{2,3}[\s.-]?\d{2,3}[\s.-]?\d{0,3}\b/.exec(text);
    if (ph && /^(\+?34|0034)?[6-9]\d{8}$/.test(normPhone(ph[0]))) f.phone = ph[0].trim();
  }
  if (!f.whatsapp) {
    const wa = /wa\.me\/(\+?\d{9,15})/i.exec(text);
    f.whatsapp = wa ? toWhatsapp(wa[1]) : f.phone && /^(\+?34)?[67]/.test(normPhone(f.phone)) ? toWhatsapp(f.phone) : "";
    if (!f.whatsapp) delete f.whatsapp;
  }
  if (!webs.length) {
    const u = /\bhttps?:\/\/[^\s)]+|\bwww\.[a-z0-9-]+\.[a-z.]{2,}/i.exec(text);
    if (u) webs.push(hostOf(u[0]));
  }
  const hostList = Array.from(new Set(webs.filter(Boolean))).slice(0, 5);
  if (hostList.length) f.domains = hostList.join("\n");

  const aboutText = [about.join(" ").replace(/\s+/g, " ").trim(), address ? `Dirección: ${address}.` : ""].filter(Boolean).join(" ");
  if (aboutText) f.about = aboutText.slice(0, 1200);
  if (services.length) f.services = Array.from(new Set(services)).slice(0, 40).join("\n");
  if (faqs.length) f.faqs = Array.from(new Set(faqs)).slice(0, 40).map((x) => x.slice(0, 760)).join("\n");
  if (hours.length) f.hours = hours.join(" · ").slice(0, 300);
  if (notAvailable.length) f.notAvailable = notAvailable.slice(0, 20).join("\n");
  if (notes.length) f.notes = notes.join("\n").slice(0, 3000);
  if (f.name) f.id = slugify(f.name);

  const found: string[] = [];
  if (f.name) found.push(`nombre «${f.name}»`);
  if (f.about) found.push("descripción del negocio");
  if (services.length) found.push(`${Math.min(40, services.length)} servicio(s)`);
  if (faqs.length) found.push(`${Math.min(40, faqs.length)} pregunta(s) frecuente(s)`);
  if (f.hours) found.push("horario");
  if (f.phone) found.push("teléfono");
  if (f.whatsapp) found.push("WhatsApp");
  if (f.notifyEmail) found.push("email");
  if (f.domains) found.push("web");
  if (notAvailable.length) found.push("lo que no ofrece");

  const warnings: string[] = [];
  if (!f.name) warnings.push("No se ha encontrado el nombre del negocio: escríbelo tú (o pon «Nombre: …» en el texto).");
  if (!services.length) warnings.push("No hay servicios: añade una sección «Servicios» con una línea por servicio (p. ej. «Corte de pelo – 15 €»).");
  if (!f.whatsapp) warnings.push("Falta el WhatsApp (es la salida de Stella cuando no sabe algo).");
  if (!f.privacyUrl) warnings.push("Falta la política de privacidad del negocio (necesaria para activar).");
  return { fields: f, found, warnings, mode: "reglas" };
}

/** Une dos borradores: gana `primary` cuando trae algo; `notes` se concatenan. */
export function mergeDrafts(primary: FichaDraft, fallback: FichaDraft): FichaDraft {
  const out: FichaDraft = { ...fallback };
  for (const [k, v] of Object.entries(primary) as [keyof FichaInput, string | undefined][]) {
    if (!v?.trim()) continue;
    out[k] = k === "notes" && fallback.notes ? `${v}\n${fallback.notes}` : v;
  }
  return out;
}

// ── Dossier en Word (el formato que este mismo extractor lee a la perfección) ──
export interface DossierData {
  name: string;
  sector?: string;
  area?: string;
  address?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  web?: string;
  hours?: string;
  about?: string;
  tagline?: string;
  services?: { name: string; price?: string; detail?: string }[];
  faqs?: { q: string; a: string }[];
  notAvailable?: string[];
  greeting?: string;
  extraInfo?: string;
  internalNotes?: string[];
  source: string;
}

export function dossierBlocks(d: DossierData): DocBlock[] {
  const out: DocBlock[] = [
    { kind: "title", text: `Dossier para Stella · ${d.name || "Negocio"}` },
    { kind: "subtitle", text: `${d.source} · ${new Date().toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" })}. Borrador: revisar antes de activar a Stella.` },
    { kind: "h1", text: "Datos del negocio" },
  ];
  const kv: [string, string | undefined][] = [
    ["Nombre", d.name],
    ["Sector", d.sector],
    ["Zona", d.area],
    ["Dirección", d.address],
    ["Teléfono", d.phone],
    ["WhatsApp", d.whatsapp],
    ["Email", d.email],
    ["Web", d.web],
    ["Horario", d.hours],
  ];
  for (const [k, v] of kv) if (v?.trim()) out.push({ kind: "p", text: `${k}: ${v.trim()}` });

  out.push({ kind: "h1", text: "Qué hace el negocio" });
  out.push({ kind: "p", text: [d.tagline, d.about].filter((x) => x?.trim()).join(". ") || "(Pendiente: describe en pocas frases qué hace el negocio y qué lo diferencia.)" });

  out.push({ kind: "h1", text: "Servicios y precios" });
  if (d.services?.length) for (const s of d.services) out.push({ kind: "bullet", text: [s.name, s.price ?? "", s.detail ?? ""].join(" | ").replace(/( \| )+$/, "") });
  else out.push({ kind: "note", text: "Pendiente: una línea por servicio con el formato «Servicio | precio | detalle»." });

  out.push({ kind: "h1", text: "Preguntas frecuentes" });
  if (d.faqs?.length) for (const q of d.faqs) out.push({ kind: "bullet", text: `${q.q} | ${q.a}` });
  else out.push({ kind: "note", text: "Pendiente: escribe las dudas habituales así: «¿Aceptáis tarjeta? | Sí, Visa y Mastercard.»" });

  if (d.notAvailable?.length) {
    out.push({ kind: "h1", text: "Lo que no ofrece" });
    for (const n of d.notAvailable) out.push({ kind: "bullet", text: n });
  }
  if (d.greeting?.trim()) {
    out.push({ kind: "h1", text: "Saludo" });
    out.push({ kind: "p", text: d.greeting.trim() });
  }
  if (d.extraInfo?.trim()) {
    out.push({ kind: "h1", text: "Información adicional del cliente" });
    for (const para of d.extraInfo.trim().split(/\n+/)) out.push({ kind: "p", text: para });
  }
  if (d.internalNotes?.length) {
    out.push({ kind: "h1", text: "Notas internas" });
    for (const n of d.internalNotes) out.push({ kind: "p", text: n });
  }
  return out;
}

/** Texto plano equivalente al Word (lo que «lee» Stella). */
export const blocksToText = (blocks: DocBlock[]): string => blocks.map((b) => (b.kind === "bullet" ? `- ${b.text}` : b.text)).join("\n");

/** Borrador → datos del formulario de alta (con valores prudentes para lo que falte). */
export function draftToFichaInput(f: FichaDraft, base: { name: string; notes: string }): FichaInput {
  const name = (f.name || base.name || "Negocio").trim().slice(0, 120);
  return {
    id: slugify(f.id || name) || "negocio",
    name: name.length >= 2 ? name : "Negocio sin nombre",
    sector: f.sector ?? "",
    area: f.area ?? "",
    about: f.about ?? "",
    services: f.services ?? "",
    faqs: f.faqs ?? "",
    hours: f.hours ?? "",
    whatsapp: f.whatsapp ?? "",
    phone: f.phone ?? "",
    notifyEmail: f.notifyEmail ?? "",
    greeting: f.greeting ?? "",
    notAvailable: f.notAvailable ?? "",
    privacyUrl: f.privacyUrl ?? "",
    domains: f.domains ?? "",
    dailyBudgetUsd: "1",
    monthlyBudgetUsd: "5",
    notes: [base.notes, f.notes].filter(Boolean).join("\n").slice(0, 4000),
  };
}
