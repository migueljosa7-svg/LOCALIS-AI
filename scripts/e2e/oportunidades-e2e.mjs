// E2E de la importación de oportunidades por tandas desde el panel (Chrome real + Supabase SIMULADO).
//   node scripts/e2e/oportunidades-e2e.mjs                       → tandas ficticias
//   E2E_OPPS_CSVS="a.csv;b.csv" node scripts/e2e/oportunidades-e2e.mjs → tus archivos, en ese orden
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { PORTS, startSupabase } from "./harness.mjs";

const root = process.cwd();
const outDir = process.env.E2E_OUT || path.join(root, ".next", "e2e-out");
fs.mkdirSync(outDir, { recursive: true });
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ADMIN = { username: "admin-e2e", password: "contrasena-e2e-de-16+-caracteres" };
const BASE = "http://localhost:3100";
const results = [];
const check = (name, cond, detail = "") => {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? "  ✔" : "  ✖"} ${name}${!cond && detail ? `  → ${detail}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Tandas ficticias con lo que tienen las reales: comillas, «», punto y coma dentro de campos, URLs largas, tildes.
const H = "company;locality;sector;website;source_url;problem;evidence;evidence_type;recommended_service;next_step;researched_at;mobile_ok;https;has_contact_cta;google_rating;google_reviews";
const R = (c, w, p, extra = "") => `${c};Zaragoza;Comercio;${w};https://ejemplo.org/ficha;${p};"${w} no responde (ENOTFOUND); comprobado dos veces el 2026-12-02";hecho;Web Pro;"Tel. 976 000 000 · Calle «Mayor», 1. Llamar${extra}";2026-12-02;;;;;`;
const files = process.env.E2E_OPPS_CSVS?.split(";").filter(Boolean) ?? [];
if (!files.length) {
  const t1 = path.join(outDir, "tanda-ficticia-1.csv");
  const t2 = path.join(outDir, "tanda-ficticia-2.csv");
  fs.writeFileSync(t1, [H, R("Tienda Ficticia Uno", "http://uno.invalid", "La web no funciona"), R("Librería Ficticia", "https://www.facebook.com/x", "Solo tiene página de Facebook o Instagram, sin web propia")].join("\n"));
  fs.writeFileSync(t2, [H, R("Academia de Baile Ficticia", "http://baile.invalid/a?b=1&c=2", "La web no funciona"), R("TIENDA FICTICIA UNO", "", "No consta web propia"), R("Escuela «Ficticia» de Música", "http://musica.invalid", "Web sin conexión segura (HTTPS)", "; preguntar por la directora")].join("\n"));
  files.push(t1, t2);
}

const supa = await startSupabase(root);
const log = fs.openSync(path.join(outDir, "next-oportunidades.log"), "w");
const env = { ...process.env, NODE_ENV: "production", PORT: "3100", SUPABASE_URL: `http://127.0.0.1:${PORTS.supabase}`, SUPABASE_SERVICE_ROLE_KEY: "eyJ-clave-falsa-e2e", ADMIN_USER: ADMIN.username, ADMIN_PASSWORD: ADMIN.password, NEXT_PUBLIC_SITE_URL: BASE };
delete env.RESEND_API_KEY;
delete env.ANTHROPIC_API_KEY;
const startNext = async () => {
  const proc = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3100"], { env, stdio: ["ignore", log, log] });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/robots.txt`)).ok) break;
    } catch {}
    await sleep(500);
  }
  return proc;
};
let next = await startNext();
const browser = await chromium.launch({ executablePath: CHROME });
const count = async () => Number((await supa.db.query("select count(*)::int as n from opportunities")).rows[0].n);
try {
  const ctx = await browser.newContext({ httpCredentials: ADMIN, viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const [n, file] of files.entries()) {
    console.log(`\n[tanda ${n + 1}] ${path.basename(file)}`);
    const before = await count();
    // Con E2E_NO_RELOAD=1 las tandas se importan seguidas en la misma página, sin recargar (como se hace a mano).
    if (n === 0 || !process.env.E2E_NO_RELOAD) await page.goto(`${BASE}/admin/leads`);
    await page.locator("#opps-file").setInputFiles(file);
    await page.getByTestId("import-apply").click();
    const result = page.getByTestId("import-result").or(page.getByRole("alert").filter({ hasText: /archivo|Supabase|filas|panel|importar/i })).or(page.getByText("Algo no ha ido bien"));
    await result.first().waitFor({ timeout: 30000 });
    const crashed = await page.getByText("Algo no ha ido bien").count();
    await page.screenshot({ path: path.join(outDir, `tanda-${n + 1}.png`) });
    check(`tanda ${n + 1}: la página no se rompe al importar`, crashed === 0, errors.join(" | ").slice(0, 400));
    const after = await count();
    check(`tanda ${n + 1}: se guardan ${after - before} oportunidad(es) nuevas y se informa`, after > before && /Importadas \d+/.test((await page.getByTestId("import-result").innerText().catch(() => "")) || ""));
    if (!process.env.E2E_NO_RELOAD) await page.goto(`${BASE}/admin/leads`);
    check(`tanda ${n + 1}: el panel carga y muestra ${after}`, (await page.getByText("Algo no ha ido bien").count()) === 0 && (await page.locator("#opps-h").innerText()).includes(`(${after})`), errors.join(" | ").slice(0, 400));
  }
  // Una fila que la base de datos rechaza: se guardan las demás y se dice cuál falló y por qué.
  console.log("\n[fila rechazada por la base de datos]");
  await supa.db.exec("alter table opportunities add constraint e2e_rechazo check (company <> 'Fila Rechazada Por La BD')");
  const bad = path.join(outDir, "tanda-con-fila-rechazada.csv");
  fs.writeFileSync(bad, [H, R("Comercio Nuevo Ficticio", "http://nuevo.invalid", "La web no funciona"), R("Fila Rechazada Por La BD", "http://rechazo.invalid", "La web no funciona")].join("\n"));
  {
    const before = await count();
    await page.goto(`${BASE}/admin/leads`);
    await page.locator("#opps-file").setInputFiles(bad);
    await page.getByTestId("import-apply").click();
    await page.getByTestId("import-message").waitFor({ timeout: 30000 });
    const msg = await page.getByTestId("import-message").innerText();
    const list = await page.getByTestId("import-opps").innerText();
    check("una fila rechazada no rompe la tanda: se guarda la otra", (await count()) === before + 1 && (await page.getByText("Algo no ha ido bien").count()) === 0);
    check("y se dice qué fila falló y por qué", /1 fila\(s\) no se pudieron guardar/.test(msg) && /fila 3 «Fila Rechazada Por La BD»/.test(list), list.slice(0, 300));
    await page.screenshot({ path: path.join(outDir, "fila-rechazada.png") });
  }
  await supa.db.exec("alter table opportunities drop constraint e2e_rechazo");
  check("sin errores de JavaScript", errors.length === 0, errors.join(" | ").slice(0, 500));

  // Panel abierto durante un despliegue (E2E_SKEW=1: recompila y reinicia el servidor con la página abierta).
  if (process.env.E2E_SKEW) {
    console.log("\n[panel abierto durante un despliegue]");
    const skew = path.join(outDir, "tanda-tras-despliegue.csv");
    fs.writeFileSync(skew, [H, R("Comercio Tras Despliegue", "http://despliegue.invalid", "La web no funciona")].join("\n"));
    await page.goto(`${BASE}/admin/leads`);
    await page.locator("#opps-file").setInputFiles(skew);
    next.kill();
    const { execFileSync } = await import("node:child_process");
    execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { env: { ...env, NODE_ENV: "production" }, stdio: "ignore" });
    next = await startNext();
    await page.getByTestId("import-apply").click();
    await page.getByTestId("import-result").or(page.getByTestId("import-message")).or(page.getByText("Algo no ha ido bien")).first().waitFor({ timeout: 30000 });
    const crashed = await page.getByText("Algo no ha ido bien").count();
    const text = await page.getByTestId("import-opps").innerText();
    await page.screenshot({ path: path.join(outDir, "tras-despliegue.png") });
    check("con la página desactualizada no sale la pantalla de error, sale un aviso claro (o se importa si sigue siendo válida)", crashed === 0 && /se ha actualizado|Importadas/.test(text), text.slice(0, 300));
  }
} catch (e) {
  check("la prueba se ejecutó sin excepciones", false, String(e?.stack ?? e).slice(0, 600));
} finally {
  await browser.close();
  next.kill();
  await supa.close();
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} comprobaciones correctas. Registro del servidor en ${path.join(outDir, "next-oportunidades.log")}`);
  process.exit(fail.length ? 1 : 0);
}
