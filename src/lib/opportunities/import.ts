// Importación de oportunidades (Lead Engine) desde CSV: lectura, validación, puntuación y DEDUPLICACIÓN.
// Funciones puras (sin red). Las usa el botón «Importar CSV» del panel; scripts/import-opportunities.mjs
// aplica exactamente las mismas reglas desde la línea de comandos.
//
// No duplica nunca: una empresa se considera la misma si coincide su nombre normalizado (sin tildes,
// mayúsculas, signos ni «SL/SA») y su localidad. Lo que ya está en el panel se SALTA (no se sobrescriben
// las notas, el estado ni el siguiente paso que hayas editado).

export const REQUIRED = ["company", "locality", "sector", "source_url", "problem", "evidence", "evidence_type", "recommended_service"] as const;
export const MAX_CSV_BYTES = 3_000_000;
export const MAX_ROWS = 3000;

export type CsvRow = Record<string, string>;

export interface OpportunityInsert {
  company: string;
  locality: string;
  sector: string;
  website: string | null;
  source_url: string;
  problem: string;
  evidence: string;
  evidence_type: "hecho" | "hipotesis";
  recommended_service: string;
  next_step: string | null;
  researched_at: string;
  score: number;
  priority: "alta" | "media" | "baja";
}

export function parseCsv(text: string): CsvRow[] {
  const clean = text.replace(/^﻿/, "");
  const sep = (clean.split("\n")[0] ?? "").includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  const [header, ...data] = rows;
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return data.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export function validateRow(r: CsvRow, line: number): string[] {
  const errs: string[] = [];
  for (const k of REQUIRED) if (!r[k]) errs.push(`falta «${k}»`);
  if (r.company && (r.company.length < 2 || r.company.length > 160)) errs.push("el nombre debe tener entre 2 y 160 caracteres");
  if (r.source_url && !/^https?:\/\//.test(r.source_url)) errs.push("source_url debe empezar por http(s)://");
  if (r.website && !/^https?:\/\//.test(r.website)) errs.push("website debe empezar por http(s):// (o dejarse vacío si no tiene)");
  if (r.evidence_type && !["hecho", "hipotesis"].includes(r.evidence_type)) errs.push('evidence_type debe ser «hecho» o «hipotesis»');
  if (r.researched_at && !/^\d{4}-\d{2}-\d{2}$/.test(r.researched_at)) errs.push("researched_at con formato AAAA-MM-DD");
  if ((r.problem ?? "").length > 500 || (r.evidence ?? "").length > 1000 || (r.next_step ?? "").length > 300) errs.push("texto demasiado largo (problema 500, evidencia 1000, siguiente paso 300)");
  return errs.map((e) => `fila ${line}: ${e}`);
}

const NO = new Set(["no", "false", "0"]);
const SOCIAL = /facebook\.com|instagram\.com|blogspot\.|wordpress\.com|negocio\.site|wixsite/i;

/** Puntuación 0–100: cuánto puede ganar el negocio con una web de captación. */
export function score(row: CsvRow): number {
  let s = 0;
  const lacks = (k: string) => NO.has(String(row[k] ?? "").trim().toLowerCase());
  // Sin web, web caída o en construcción, o solo redes sociales / blog gratuito: necesidad clara.
  const noRealWeb = !row.website || SOCIAL.test(row.website) || /no funciona|en construcci[oó]n|sin contenido|solo tiene/i.test(row.problem ?? "");
  if (noRealWeb) s += 40;
  else {
    if (lacks("mobile_ok")) s += 25;
    if (lacks("https")) s += 10;
  }
  if (lacks("has_contact_cta")) s += 15;
  const reviews = Number(row.google_reviews || 0);
  const rating = Number(String(row.google_rating || "0").replace(",", "."));
  if (reviews >= 20) s += 10;
  if (rating >= 4) s += 5;
  if (row.evidence_type === "hecho") s += 5;
  return Math.min(100, s);
}

export const priority = (s: number): "alta" | "media" | "baja" => (s >= 60 ? "alta" : s >= 35 ? "media" : "baja");

/** Clave para detectar la misma empresa aunque cambien tildes, mayúsculas, signos o la forma jurídica. */
export function dedupeKey(company: string, locality: string): string {
  const n = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&amp;/g, "&")
      .replace(/\b(s\.?\s?l\.?\s?u?|s\.?\s?a\.?|s\.?\s?c\.?|c\.?\s?b\.?)\s*$/i, "")
      .replace(/[^a-z0-9]/g, "");
  return `${n(company)}|${n(locality)}`;
}

export function toInsert(r: CsvRow, today: string): OpportunityInsert {
  const s = score(r);
  return {
    company: r.company.replace(/&amp;/g, "&").trim(),
    locality: r.locality.trim(),
    sector: r.sector.trim(),
    website: r.website?.trim() || null,
    source_url: r.source_url.trim(),
    problem: r.problem.trim(),
    evidence: r.evidence.trim(),
    evidence_type: r.evidence_type as "hecho" | "hipotesis",
    recommended_service: r.recommended_service.trim(),
    next_step: r.next_step?.trim() || null,
    researched_at: r.researched_at || today,
    score: s,
    priority: priority(s),
  };
}

export interface ImportPlan {
  errors: string[];
  insert: OpportunityInsert[];
  /** número de fila del CSV de cada elemento de `insert` (mismo orden), para explicar los fallos */
  lines: number[];
  /** ya estaban en el panel (se saltan) */
  existing: string[];
  /** repetidas dentro del propio archivo (se importa solo la primera) */
  repeated: string[];
}

/** Decide qué se importa. `existing` = pares empresa/localidad que ya hay en la base de datos. */
export function planImport(rows: CsvRow[], existing: { company: string; locality: string }[], today = new Date().toISOString().slice(0, 10)): ImportPlan {
  const errors = rows.length > MAX_ROWS ? [`El archivo tiene ${rows.length} filas; el máximo por tanda es ${MAX_ROWS}.`] : rows.flatMap((r, i) => validateRow(r, i + 2));
  if (errors.length) return { errors, insert: [], lines: [], existing: [], repeated: [] };
  const inDb = new Set(existing.map((e) => dedupeKey(e.company, e.locality)));
  const seen = new Set<string>();
  const plan: ImportPlan = { errors: [], insert: [], lines: [], existing: [], repeated: [] };
  const picked: { row: OpportunityInsert; line: number }[] = [];
  for (const [i, r] of rows.entries()) {
    const key = dedupeKey(r.company, r.locality);
    if (inDb.has(key)) plan.existing.push(r.company);
    else if (seen.has(key)) plan.repeated.push(r.company);
    else {
      seen.add(key);
      picked.push({ row: toInsert(r, today), line: i + 2 });
    }
  }
  picked.sort((a, b) => b.row.score - a.row.score);
  plan.insert = picked.map((p) => p.row);
  plan.lines = picked.map((p) => p.line);
  return plan;
}
