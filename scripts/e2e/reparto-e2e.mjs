// E2E de lo nuevo: plantillas animadas + «Quiero Stella» con Word, lectura de Word en el alta de Stella,
// panel de empresa, app del repartidor con GPS y seguimiento del cliente. Chrome real + Supabase SIMULADO.
//   node scripts/e2e/reparto-e2e.mjs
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

const supa = await startSupabase(root);
const env = { ...process.env, NODE_ENV: "production", PORT: "3100", SUPABASE_URL: `http://127.0.0.1:${PORTS.supabase}`, SUPABASE_SERVICE_ROLE_KEY: "eyJ-clave-falsa-e2e", ADMIN_USER: ADMIN.username, ADMIN_PASSWORD: ADMIN.password, NEXT_PUBLIC_SITE_URL: BASE, REPARTO_GEOCODING: "off" };
delete env.RESEND_API_KEY;
delete env.ANTHROPIC_API_KEY;
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3100"], { env, stdio: "ignore" });
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`${BASE}/robots.txt`)).ok) break;
  } catch {}
  await sleep(500);
}
const q = (sql, p) => supa.db.query(sql, p);
const browser = await chromium.launch({ executablePath: CHROME });
const newCtx = async (opts = {}) => {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("localis-cookie-consent", JSON.stringify({ analytics: false, marketing: false, necessary: true, version: "2026-10-24" }));
    } catch {}
  });
  return ctx;
};
const errors = [];

try {
  // ── 1. Configurador: plantillas premium, atajo y «Quiero Stella» con información ──
  console.log("\n[configurador] plantillas animadas y Stella");
  {
    const ctx = await newCtx({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`configurador: ${e.message}`));
    await page.goto(`${BASE}/disena-tu-web`);
    await page.getByRole("button", { name: /Restaurante o bar/ }).click();
    check("la pantalla de inicio enseña solo 4 estilos, el primero el recomendado para su negocio", (await page.locator('[data-testid^="tpl-"]').count()) === 4 && (await page.locator('[data-testid^="tpl-"]').first().getAttribute("data-testid")) === "tpl-restaurante" && (await page.getByText("Recomendada", { exact: true }).count()) === 1);
    check("el botón «Continuar» está siempre a la vista", await page.getByTestId("atajo-plantilla").isVisible());
    await page.getByRole("button", { name: /Ver más estilos/ }).click();
    check("se pueden ver las 14 plantillas", (await page.locator('[data-testid^="tpl-"]').count()) === 14);
    await page.getByTestId("tpl-lujo").click();
    await page.screenshot({ path: path.join(outDir, "plantillas-inicio.png"), fullPage: false });
    await page.getByTestId("atajo-plantilla").click();
    await page.getByRole("heading", { name: "Tu negocio" }).waitFor();
    check("el atajo lleva directamente a «Tu negocio»", true);
    const pv = page.getByTestId("preview-scroll");
    check("la vista previa usa la animación de la plantilla (Noche dorada → aparición suave)", (await pv.locator(".bp").getAttribute("data-anim")) === "suave");
    check("la portada lleva el efecto «destello»", (await pv.locator(".hero .fx-brillo").count()) === 1);
    await page.getByLabel("Nombre del negocio").first().fill("Asador La Brasa");
    await page.getByLabel("Ciudad o zona").fill("Zaragoza");
    await page.getByLabel("Descripción del negocio").fill("Asador de carnes a la brasa con terraza en el centro de Zaragoza.");
    await page.getByRole("textbox", { name: /^WhatsApp/ }).fill("611 22 33 44");
    await page.getByRole("button", { name: /Añadir servicio o producto/ }).click();
    await page.getByLabel("Servicio 1: nombre").fill("Chuletón de vaca");
    await page.getByLabel("Servicio 1: precio").fill("38 €");
    await page.getByRole("button", { name: /^Siguiente/ }).click();
    await page.getByTestId("stella-si").click();
    await page.getByTestId("stella-info").waitFor();
    const knows = await page.getByTestId("stella-info").innerText();
    check("Stella ya conoce nombre, ciudad, descripción, servicio y WhatsApp sin repetirlos", ["Asador La Brasa", "Zaragoza", "Asador de carnes", "Chuletón de vaca", "611 22 33 44"].every((t) => knows.includes(t)), knows.slice(0, 200));
    await page.locator("#stella-extra").fill("Horario: X-D 13:00-16:30 y 20:30-23:30\n¿Tenéis terraza? Sí, con 12 mesas.\n¿Se puede reservar? Sí, por WhatsApp.");
    await page.screenshot({ path: path.join(outDir, "negocio-stella.png") });
    await page.getByRole("button", { name: /^Siguiente/ }).click();
    const rf = page.locator("form", { has: page.getByRole("button", { name: /Quiero esta web/ }) });
    await rf.getByLabel("Tu nombre").fill("Persona Ficticia");
    await rf.getByLabel("Teléfono o WhatsApp").fill("611223344");
    await rf.getByRole("textbox", { name: /^Email/ }).fill("ficticio@ejemplo.com");
    await rf.getByLabel(/Acepto que LOCALIS AI/).check();
    await rf.getByRole("button", { name: /Quiero esta web/ }).click();
    await page.getByText("¡Hemos recibido tu diseño!").waitFor({ timeout: 20000 });
    const lead = (await q("select details, prompt from leads where source = 'disena-tu-web' order by created_at desc limit 1")).rows[0];
    check("el lead incluye el aviso «Stella: borrador creado»", /Stella: borrador creado → .*\/admin\/stella\/asador-la-brasa/.test(lead?.details ?? ""), lead?.details);
    check("el briefing lleva la plantilla premium, sus colores y sus animaciones", /Noche dorada \(premium, animada\)/.test(lead?.prompt) && /principal #e3b65b/.test(lead?.prompt) && /Efecto de portada: Destello/.test(lead?.prompt));
    const sb = (await q("select * from stella_businesses where id = 'asador-la-brasa'")).rows[0];
    check("Stella se ha tragado el Word: borrador creado y DESACTIVADO", sb && sb.active === false);
    check("…con servicios, preguntas, horario y WhatsApp del cliente", sb && JSON.stringify(sb.services).includes("Chuletón de vaca") && JSON.stringify(sb.faqs).includes("¿Tenéis terraza?") && /13:00-16:30/.test(sb.hours ?? "") && sb.whatsapp === "34611223344", JSON.stringify(sb));
    await ctx.close();
  }

  // ── 2. Admin: dossier en Word del diseño y lectura del Word en el alta de Stella ──
  console.log("\n[admin] Word del diseño y alta de Stella leyendo un Word");
  const admin = await newCtx({ httpCredentials: ADMIN, viewport: { width: 1366, height: 900 } });
  {
    const page = await admin.newPage();
    page.on("pageerror", (e) => errors.push(`admin: ${e.message}`));
    const designId = (await q("select id from design_requests order by created_at desc limit 1")).rows[0].id;
    const res = await page.request.get(`${BASE}/api/admin/dossier?diseno=${designId}`);
    const buf = Buffer.from(await res.body());
    check("el dossier del diseño se descarga como Word (.docx)", res.status() === 200 && /wordprocessingml/.test(res.headers()["content-type"]) && buf[0] === 0x50 && buf[1] === 0x4b);
    const docx = path.join(outDir, "dossier.docx");
    fs.writeFileSync(docx, buf);
    check("sin usuario y contraseña el dossier no se puede descargar", (await fetch(`${BASE}/api/admin/dossier?diseno=${designId}`)).status === 401);

    await page.goto(`${BASE}/admin/stella/nuevo`);
    await page.locator("#ing-file").setInputFiles(docx);
    await page.getByTestId("ingest-go").click();
    await page.getByTestId("ingest-ok").waitFor({ timeout: 15000 });
    check("el alta lee el Word y rellena el nombre", (await page.locator('input[name="name"]').inputValue()) === "Asador La Brasa");
    check("…y el identificador", (await page.locator('input[name="id"]').inputValue()) === "asador-la-brasa");
    await page.screenshot({ path: path.join(outDir, "alta-stella-word.png"), fullPage: true });
    await page.locator("#ing-text").fill("Nombre: Bar Ficticio\nServicios\n- Bocadillo de calamares 6 €");
    await page.locator("#ing-file").setInputFiles([]);
    await page.getByRole("button", { name: "Quitar archivo" }).click().catch(() => {});
    await page.getByTestId("ingest-go").click();
    await page.waitForFunction(() => document.querySelector('input[name="name"]')?.value === "Bar Ficticio", null, { timeout: 10000 }).catch(() => {});
    check("también funciona pegando texto", (await page.locator('input[name="name"]').inputValue()) === "Bar Ficticio");
  }

  // ── 3. Empresas: alta y enlace al panel ──
  console.log("\n[empresas] alta y panel");
  let panelLink = "";
  {
    const page = await admin.newPage();
    page.on("pageerror", (e) => errors.push(`empresas: ${e.message}`));
    await page.goto(`${BASE}/admin/empresas`);
    await page.getByLabel("Nombre de la empresa").fill("Hamburguesería Delicias");
    await page.getByLabel("Zona").fill("Zaragoza");
    await page.getByRole("button", { name: "Crear", exact: true }).click();
    await page.getByText("Empresa creada").waitFor();
    panelLink = (await page.locator("#hamburgueseria-delicias [data-testid=enlace-panel]").innerText()).trim();
    check("la empresa nueva tiene su enlace al panel", panelLink.startsWith(`${BASE}/panel/`), panelLink);
  }

  // ── 4. Panel: repartidor y pedido ──
  const ctxPanel = await newCtx({ viewport: { width: 1440, height: 900 } });
  const panel = await ctxPanel.newPage();
  panel.on("pageerror", (e) => errors.push(`panel: ${e.message}`));
  await panel.goto(panelLink);
  check("el panel muestra el nombre de la empresa", await panel.getByRole("heading", { name: "Hamburguesería Delicias" }).isVisible());
  await panel.getByRole("button", { name: /Reparto en directo/ }).click();
  await panel.getByLabel("Nombre del repartidor").fill("Luis Repartidor");
  await panel.getByLabel("Móvil del repartidor").fill("611000111");
  await panel.getByRole("button", { name: "Añadir repartidor" }).click();
  await panel.getByText("Repartidor añadido").waitFor();
  const driverRow = (await q("select id from fleet_drivers where name = 'Luis Repartidor'")).rows[0];
  check("el repartidor queda guardado en la empresa", !!driverRow);
  await panel.getByRole("button", { name: /Copiar su enlace/ }).waitFor();
  const waHref = await panel.getByRole("link", { name: /Enviárselo por WhatsApp/ }).getAttribute("href");
  const driverLink = decodeURIComponent(waHref ?? "").match(/https?:\/\/[^\s]+\/reparto\/[^\s]+/)?.[0] ?? "";
  check("el enlace del repartidor se envía por WhatsApp", waHref?.startsWith("https://wa.me/34611000111") && driverLink.includes("/reparto/"), waHref);

  await panel.getByLabel("Nombre del cliente").fill("Ana Cliente");
  await panel.getByLabel("Teléfono del cliente").fill("622333444");
  await panel.getByLabel("Dirección de entrega").fill("Calle de Delicias 10, Zaragoza");
  await panel.locator("aside select").selectOption({ label: "Luis Repartidor" });
  await panel.getByRole("button", { name: "Crear pedido" }).click();
  await panel.getByText("Pedido creado").waitFor();
  const del = (await q("select * from fleet_deliveries where customer_name = 'Ana Cliente'")).rows[0];
  check("el pedido se crea ASIGNADO al repartidor", del?.status === "asignado" && del?.driver_id === driverRow.id);
  const trackHref = await panel.getByRole("link", { name: /Enviar al cliente/ }).getAttribute("href");
  const trackLink = decodeURIComponent(trackHref ?? "").match(/https?:\/\/[^\s]+\/seguimiento\/[^\s]+/)?.[0] ?? "";
  check("el seguimiento se envía al cliente por WhatsApp", trackHref?.startsWith("https://wa.me/34622333444") && !!trackLink, trackHref);

  // ── 5. Repartidor: GPS real del navegador ──
  console.log("\n[repartidor] GPS");
  const ctxDriver = await newCtx({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 41.6488, longitude: -0.8891 }, permissions: ["geolocation"], isMobile: true, hasTouch: true });
  const driver = await ctxDriver.newPage();
  driver.on("pageerror", (e) => errors.push(`repartidor: ${e.message}`));
  await driver.goto(driverLink);
  check("el repartidor ve su entrega", await driver.getByText("Ana Cliente").isVisible());
  await driver.getByTestId("empezar").click();
  let pos = null;
  for (let i = 0; i < 20 && !pos?.last_lat; i++) {
    await sleep(500);
    pos = (await q("select last_lat, last_lng, sharing from fleet_drivers where id = $1", [driverRow.id])).rows[0];
  }
  check("la posición GPS llega al servidor", pos && Math.abs(pos.last_lat - 41.6488) < 1e-4 && pos.sharing === true, JSON.stringify(pos));
  await driver.screenshot({ path: path.join(outDir, "repartidor.png") });
  await driver.getByRole("button", { name: /Recogido, voy de camino/ }).click();
  await driver.getByRole("button", { name: "Entregado" }).waitFor();
  check("el repartidor marca «en camino»", (await q("select status, picked_at from fleet_deliveries where id = $1", [del.id])).rows[0].status === "en_camino");

  // ── 6. Panel en directo y seguimiento del cliente ──
  await panel.reload();
  await panel.getByRole("button", { name: /Reparto en directo/ }).click();
  check("el panel ve al repartidor «en directo»", await panel.getByText("en directo", { exact: true }).first().isVisible());
  await sleep(1500);
  await panel.screenshot({ path: path.join(outDir, "panel-reparto.png") });

  await q("update fleet_deliveries set dest_lat = 41.6406, dest_lng = -0.9010 where id = $1", [del.id]);
  const ctxClient = await newCtx({ viewport: { width: 390, height: 844 } });
  const client = await ctxClient.newPage();
  client.on("pageerror", (e) => errors.push(`seguimiento: ${e.message}`));
  await client.goto(trackLink);
  check("el cliente ve su pedido «En camino»", await client.getByText("En camino", { exact: true }).first().isVisible());
  check("…con el tiempo estimado de llegada", await client.getByText(/Llega en unos \d+ min/).isVisible());
  await sleep(1500);
  await client.screenshot({ path: path.join(outDir, "seguimiento.png") });
  check("el cliente NO ve el teléfono ni el apellido del repartidor ni otros pedidos", !(await client.content()).includes("611000111") && !(await client.content()).includes("Repartidor"));

  await driver.getByRole("button", { name: "Entregado" }).click();
  await sleep(800);
  await client.reload();
  check("al entregar, el cliente lo ve entregado", await client.getByText(/Entregado a las/).isVisible());

  // ── 7. Seguridad de los enlaces ──
  console.log("\n[seguridad] enlaces");
  const bad = panelLink.slice(0, -3) + (panelLink.endsWith("AAA") ? "BBB" : "AAA");
  await panel.goto(bad);
  check("un enlace de panel manipulado no abre nada", await panel.getByText("Enlace no válido").isVisible());
  const apiBad = await fetch(`${BASE}/api/panel`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://evil.example" }, body: JSON.stringify({ t: panelLink.split("/panel/")[1], action: "repartidor", name: "x" }) });
  check("las acciones del panel desde otra web se rechazan (403)", apiBad.status === 403);
  const adm = await admin.newPage();
  await adm.goto(`${BASE}/admin/empresas`);
  await adm.locator("#hamburgueseria-delicias").getByRole("button", { name: /Renovar enlace/ }).click();
  await adm.getByText("Enlace renovado").waitFor();
  await panel.goto(panelLink);
  check("al renovar el enlace, el antiguo deja de funcionar", await panel.getByText("Enlace no válido").isVisible());
  await panel.goto(`${BASE}/panel/${encodeURIComponent(trackLink.split("/seguimiento/")[1])}`);
  check("un enlace de seguimiento no abre el panel", await panel.getByText("Enlace no válido").isVisible());
  await adm.goto(`${BASE}/admin/configuracion`);
  check("Configuración explica cómo conectar Anthropic", await adm.getByTestId("ia-config").isVisible());

  // ── 8. Importar oportunidades desde el panel, dos veces: no duplica ──
  console.log("\n[oportunidades] importar CSV");
  {
    // Con E2E_OPPS_CSV se prueba un archivo real (p. ej. la tanda privada); si no, uno ficticio de 3 filas (una repetida).
    let csvPath = process.env.E2E_OPPS_CSV;
    if (!csvPath) {
      csvPath = path.join(outDir, "opps-prueba.csv");
      const H = "company;locality;sector;website;source_url;problem;evidence;evidence_type;recommended_service;next_step;researched_at;mobile_ok;https;has_contact_cta;google_rating;google_reviews";
      const R = (c, w, p) => `${c};Zaragoza;Comercio;${w};https://ejemplo.org/ficha;${p};Comprobado el 2026-12-01;hecho;Web Pro;Tel. 976 000 000;2026-12-01;;;;;`;
      fs.writeFileSync(csvPath, [H, R("Tienda Ficticia Uno", "http://uno.invalid", "La web no funciona"), R("Tienda Ficticia Dos", "https://www.facebook.com/dos", "Solo tiene página de Facebook o Instagram, sin web propia"), R("TIENDA FICTICIA UNO", "", "No consta web propia")].join("\n"));
    }
    const lines = fs.readFileSync(csvPath, "utf8").trim().split("\n").length - 1;
    const page = await admin.newPage();
    page.on("pageerror", (e) => errors.push(`oportunidades: ${e.message}`));
    const count = async () => Number((await q("select count(*)::int as n from opportunities")).rows[0].n);
    const before = await count();
    await page.goto(`${BASE}/admin/leads`);
    const box = page.getByTestId("import-opps");
    await box.locator("#opps-file").setInputFiles(csvPath);
    await box.getByRole("button", { name: /Comprobar/ }).click();
    await page.getByTestId("import-result").waitFor({ timeout: 20000 });
    check("«Comprobar» no guarda nada", (await count()) === before && /Se importarían/.test(await page.getByTestId("import-result").innerText()));
    await box.locator("#opps-file").setInputFiles(csvPath);
    await page.getByTestId("import-apply").click();
    await page.getByText(/Importadas \d+ oportunidades nuevas/).waitFor({ timeout: 20000 });
    const afterFirst = await count();
    check(`la primera importación guarda las ${afterFirst - before} empresas distintas del archivo (${lines} filas)`, afterFirst > before);
    await page.goto(`${BASE}/admin/leads`);
    const listed = await page.locator("#opps-h").innerText();
    check("las oportunidades aparecen en el panel", listed.includes(`(${afterFirst})`), listed);
    await page.locator("#opps-file").setInputFiles(csvPath);
    await page.getByTestId("import-apply").click();
    await page.getByText(/Importadas 0 oportunidades nuevas/).waitFor({ timeout: 20000 });
    check("importar el MISMO archivo otra vez no duplica nada", (await count()) === afterFirst, await page.getByTestId("import-result").innerText());
    await page.screenshot({ path: path.join(outDir, "oportunidades.png"), fullPage: false });

    // Tabla: paginado, búsqueda, filtros y borrado múltiple.
    await page.goto(`${BASE}/admin/leads`);
    const total = afterFirst;
    const rowsShown = () => page.getByTestId("opp-row").count();
    check("la tabla enseña 15 por página por defecto", (await rowsShown()) === Math.min(15, total));
    await page.getByTestId("opps-size").selectOption("10");
    check("se puede cambiar a 10 por página", (await rowsShown()) === Math.min(10, total));
    if (total > 10) {
      await page.getByTestId("opps-next").click();
      check("«Siguiente» pasa a la página 2", (await page.getByTestId("opps-page").inputValue()) === "2" && /^11–/.test(await page.getByTestId("opps-count").innerText()));
    }
    const firstName = (await q("select company from opportunities order by score desc limit 1")).rows[0].company;
    await page.getByTestId("opps-search").fill(firstName.slice(0, 12));
    check("la búsqueda filtra al instante", (await rowsShown()) >= 1 && (await rowsShown()) < Math.min(10, total) + 1 && (await page.getByTestId("opp-row").first().innerText()).includes(firstName.slice(0, 12)));
    const phone = (await q("select next_step from opportunities where next_step like 'Tel.%' limit 1")).rows[0]?.next_step?.match(/Tel\. ([\d ]+)/)?.[1]?.replace(/\s/g, "");
    if (phone) {
      await page.getByTestId("opps-search").fill(phone);
      check("se encuentra por teléfono aunque se escriba sin espacios", (await rowsShown()) >= 1);
    }
    await page.getByTestId("opps-search").fill("");
    await page.getByTestId("opps-select-page").check();
    await page.screenshot({ path: path.join(outDir, "oportunidades-tabla.png"), fullPage: false });
    const n = await rowsShown();
    await page.getByTestId("opps-bulk-delete").click();
    await page.getByTestId("opps-bulk-confirm").click();
    await page.getByText(`${n} eliminada(s).`).waitFor({ timeout: 15000 });
    check(`borrar en bloque elimina las ${n} seleccionadas de la base de datos`, (await count()) === total - n);
  }

  check("sin errores de JavaScript en las páginas", errors.length === 0, errors.join(" | "));
} catch (e) {
  check("la prueba se ejecutó sin excepciones", false, String(e?.stack ?? e));
} finally {
  await browser.close();
  next.kill();
  await supa.close();
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} comprobaciones correctas. Capturas en ${outDir}`);
  process.exit(fail.length ? 1 : 0);
}
