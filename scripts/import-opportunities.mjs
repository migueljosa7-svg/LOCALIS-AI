// ════════════════════════════════════════════════════════════════
//  Lead Engine v1 · Importador de oportunidades
//
//  Uso:
//    node scripts/import-opportunities.mjs lead-engine/mi-investigacion.csv          (simulación)
//    node scripts/import-opportunities.mjs lead-engine/mi-investigacion.csv --apply  (guarda en Supabase)
//
//  Lee SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY de las variables de entorno o de
//  .env.local (nunca se suben a GitHub). Valida cada fila y calcula la puntuación.
//  NO DUPLICA: salta las empresas que ya están en el panel (mismo nombre normalizado
//  —sin tildes, mayúsculas ni signos— y misma localidad) y las repetidas en el archivo,
//  sin tocar sus notas ni su estado. Con --actualizar, refresca los datos de las existentes.
//  Mismas reglas que el botón «Importar CSV» del panel (src/lib/opportunities/import.ts).
//
//  Reglas: solo empresas reales con fuente pública (source_url). Cada problema
//  debe indicar evidence_type = "hecho" (comprobado) o "hipotesis".
// ════════════════════════════════════════════════════════════════
import { readFileSync, existsSync } from "node:fs";

const REQUIRED = ["company", "locality", "sector", "source_url", "problem", "evidence", "evidence_type", "recommended_service"];
const NO = new Set(["no", "false", "0"]);

/** Puntuación 0–100: cuánto puede ganar el negocio con una web de captación. */
export function score(row) {
  let s = 0;
  const lacks = (k) => NO.has(String(row[k] ?? "").trim().toLowerCase());
  // Sin web, web caída o en construcción, o solo redes sociales / blog gratuito: necesidad clara.
  const noRealWeb = !row.website || /facebook\.com|instagram\.com|blogspot\.|wordpress\.com|negocio\.site|wixsite/i.test(row.website) || /no funciona|en construcci[oó]n|sin contenido|solo tiene/i.test(row.problem ?? "");
  if (noRealWeb) s += 40;
  else {
    if (lacks("mobile_ok")) s += 25; // web que no se adapta al móvil
    if (lacks("https")) s += 10; // web sin candado
  }
  if (lacks("has_contact_cta")) s += 15; // sin formulario ni botón de WhatsApp
  const reviews = Number(row.google_reviews || 0);
  const rating = Number(String(row.google_rating || "0").replace(",", "."));
  if (reviews >= 20) s += 10; // negocio activo con demanda
  if (rating >= 4) s += 5; // buena reputación: más fácil de convertir
  if (row.evidence_type === "hecho") s += 5; // problema comprobado, no supuesto
  return Math.min(100, s);
}

export const priority = (s) => (s >= 60 ? "alta" : s >= 35 ? "media" : "baja");

function parseCsv(text) {
  const sep = text.split("\n")[0].includes(";") ? ";" : ",";
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  const [header, ...data] = rows;
  const keys = header.map((h) => h.trim().replace(/^﻿/, ""));
  return data.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

function loadEnv() {
  if (existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

function validate(r, n) {
  const errs = [];
  for (const k of REQUIRED) if (!r[k]) errs.push(`falta "${k}"`);
  if (r.source_url && !/^https?:\/\//.test(r.source_url)) errs.push("source_url debe empezar por http(s)://");
  if (r.website && !/^https?:\/\//.test(r.website)) errs.push("website debe empezar por http(s):// (o dejarse vacío si no tiene)");
  if (r.evidence_type && !["hecho", "hipotesis"].includes(r.evidence_type)) errs.push('evidence_type debe ser "hecho" o "hipotesis"');
  if (r.researched_at && !/^\d{4}-\d{2}-\d{2}$/.test(r.researched_at)) errs.push("researched_at con formato AAAA-MM-DD");
  return errs.map((e) => `fila ${n}: ${e}`);
}

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("Uso: node scripts/import-opportunities.mjs <archivo.csv> [--apply]");
  process.exit(1);
}
const rows = parseCsv(readFileSync(file, "utf8"));
const errors = rows.flatMap((r, i) => validate(r, i + 2));
if (errors.length) {
  console.error(`✖ ${errors.length} error(es); no se importa nada:\n  ` + errors.join("\n  "));
  process.exit(1);
}

/** Igual que dedupeKey() de src/lib/opportunities/import.ts. */
export function dedupeKey(company, locality) {
  const n = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&amp;/g, "&").replace(/\b(s\.?\s?l\.?\s?u?|s\.?\s?a\.?|s\.?\s?c\.?|c\.?\s?b\.?)\s*$/i, "").replace(/[^a-z0-9]/g, "");
  return `${n(company)}|${n(locality)}`;
}
const seenInFile = new Set();
let repeatedInFile = 0;
const uniqueRows = rows.filter((r) => {
  const k = dedupeKey(r.company, r.locality);
  if (seenInFile.has(k)) { repeatedInFile++; return false; }
  seenInFile.add(k);
  return true;
});

const records = uniqueRows.map((r) => {
  const s = score(r);
  return {
    company: r.company.replace(/&amp;/g, "&").trim(),
    locality: r.locality,
    sector: r.sector,
    website: r.website || null,
    source_url: r.source_url,
    problem: r.problem,
    evidence: r.evidence,
    evidence_type: r.evidence_type,
    recommended_service: r.recommended_service,
    next_step: r.next_step || null,
    researched_at: r.researched_at || new Date().toISOString().slice(0, 10),
    score: s,
    priority: priority(s),
  };
});

console.log(`${records.length} oportunidad(es) válida(s)${repeatedInFile ? ` (${repeatedInFile} repetida(s) en el archivo, se ignoran)` : ""}:`);
for (const r of [...records].sort((a, b) => b.score - a.score)) {
  console.log(`  ${String(r.score).padStart(3)} ${r.priority.padEnd(5)} ${r.company} (${r.locality}) → ${r.recommended_service}`);
}

if (flag !== "--apply") {
  console.log("\nSimulación: no se ha guardado nada. Añade --apply para importar.");
  process.exit(0);
}

loadEnv();
// Acepta https://<proyecto>.supabase.co y también la "API URL" terminada en /rest/v1/.
const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("✖ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (en el entorno o en .env.local).");
  process.exit(1);
}
const update = process.argv.includes("--actualizar");
const auth = { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
// Lo que ya hay en el panel: se salta (salvo --actualizar).
const ex = await fetch(`${url}/rest/v1/opportunities?select=company,locality&limit=20000`, { headers: auth });
if (!ex.ok) {
  console.error(`✖ No se pudo leer el panel (${ex.status}): ${(await ex.text()).slice(0, 200)}`);
  process.exit(1);
}
const inDb = new Set((await ex.json()).map((e) => dedupeKey(e.company, e.locality)));
const fresh = update ? records : records.filter((r) => !inDb.has(dedupeKey(r.company, r.locality)));
const skipped = records.length - fresh.length;
for (let i = 0; i < fresh.length; i += 200) {
  const res = await fetch(`${url}/rest/v1/opportunities?on_conflict=company,locality`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", Prefer: `resolution=${update ? "merge-duplicates" : "ignore-duplicates"},return=minimal` },
    body: JSON.stringify(fresh.slice(i, i + 200)),
  });
  if (!res.ok) {
    console.error(`✖ Supabase respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
}
console.log(`✔ ${fresh.length} oportunidad(es) ${update ? "guardada(s) o actualizada(s)" : "nueva(s) guardada(s)"}; ${skipped} ya estaba(n) en el panel y se ha(n) saltado.`);
