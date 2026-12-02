// Importación de oportunidades: validación, puntuación y, sobre todo, que NUNCA duplique.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dedupeKey, parseCsv, planImport, score } from "../src/lib/opportunities/import";

const HEAD = "company;locality;sector;website;source_url;problem;evidence;evidence_type;recommended_service;next_step;researched_at;mobile_ok;https;has_contact_cta;google_rating;google_reviews";
const row = (company: string, extra: Partial<Record<string, string>> = {}) =>
  [company, extra.locality ?? "Zaragoza", "Comercio", extra.website ?? "", "https://www.zaragoza.es/sede/servicio/equipamiento/1", extra.problem ?? "No consta web propia", "Visto en el registro", extra.evidence_type ?? "hecho", "Web Pro", "Llamar", "2026-12-01", "", "", "", "", ""].join(";");

test("clave de duplicado: tildes, mayúsculas, signos y forma jurídica no cuentan", () => {
  assert.equal(dedupeKey("Óptica Blasco", "Zaragoza"), dedupeKey("OPTICA  BLASCO", "zaragoza"));
  assert.equal(dedupeKey("Charcutería C&amp;C", "Zaragoza"), dedupeKey("Charcuteria C&C", "Zaragoza"));
  assert.equal(dedupeKey("Talleres Gil, S.L.", "Zaragoza"), dedupeKey("Talleres Gil", "Zaragoza"));
  assert.notEqual(dedupeKey("Talleres Gil", "Zaragoza"), dedupeKey("Talleres Gil", "Utebo"));
  assert.notEqual(dedupeKey("Moda Viva", "Zaragoza"), dedupeKey("Moda Viva 2", "Zaragoza"));
});

test("importar dos veces el mismo CSV no duplica nada y no toca lo que ya hay", () => {
  const csv = [HEAD, row("Peluquería Roberto Vela", { website: "http://www.peluqueriazaragoza.com", problem: "La web no funciona" }), row("Calvo Ferreteros", { website: "http://www.facebook.com/calvoferreteros" }), row("Calvo Ferreteros")].join("\n");
  const first = planImport(parseCsv(csv), []);
  assert.equal(first.insert.length, 2);
  assert.deepEqual(first.repeated, ["Calvo Ferreteros"], "la repetida en el archivo se importa una sola vez");
  // Segunda ejecución: el panel ya las tiene (aunque escritas distinto).
  const second = planImport(parseCsv(csv), [{ company: "PELUQUERIA ROBERTO VELA", locality: "Zaragoza" }, { company: "Calvo Ferreteros", locality: "zaragoza" }]);
  assert.equal(second.insert.length, 0);
  assert.equal(second.existing.length, 3);
});

test("puntuación: web caída o solo Facebook cuenta como «sin web»; errores bloquean la tanda entera", () => {
  const [a, b, c] = parseCsv([HEAD, row("A", { website: "http://x.es", problem: "La web no funciona" }), row("B", { website: "https://www.facebook.com/b" }), row("C", { website: "https://c.es", problem: "Sin botón" })].join("\n"));
  assert.equal(score(a), 45);
  assert.equal(score(b), 45);
  assert.equal(score(c), 5);
  const bad = planImport(parseCsv([HEAD, row("Bar X", { evidence_type: "quizas" })].join("\n")), []);
  assert.equal(bad.insert.length, 0);
  assert.match(bad.errors[0], /fila 2: evidence_type/);
});

test("el script de línea de comandos usa exactamente la misma clave", async () => {
  // El script se ejecuta al importarse (y sale si no le pasas archivo): se extrae su función del código fuente.
  const src = (await import("node:fs")).readFileSync(new URL("../scripts/import-opportunities.mjs", import.meta.url), "utf8");
  const fn = new Function(`${src.match(/export function dedupeKey[\s\S]*?\n}/)![0].replace("export ", "")}; return dedupeKey;`)() as typeof dedupeKey;
  for (const [c, l] of [["Óptica Blasco", "Zaragoza"], ["Charcutería C&amp;C", "Zaragoza"], ["Talleres Gil, S.L.", "Zaragoza"], ["Frutas Berdejo", "Utebo"]]) assert.equal(fn(c, l), dedupeKey(c, l), `${c}`);
});
