// Reparto con GPS propio y panel de empresa: reglas, enlaces firmados y el SQL REAL de supabase/reparto.sql (PGlite).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { accessSecret, signAccess, verifyAccess } from "../src/lib/fleet/access";
import { canMove, distanceM, etaMinutes, fmtDistance, isLive, mapsDirections, parseNewDelivery, parseNewDriver, validCoords, waLink } from "../src/lib/fleet/model";

const S = "secreto-de-pruebas-reparto";

test("enlaces firmados: cada tipo solo abre su página y no se pueden falsificar", async () => {
  const panel = await signAccess(S, { k: "panel", b: "burger-delicias", v: 1 });
  assert.deepEqual(await verifyAccess(S, panel, "panel"), { k: "panel", b: "burger-delicias", v: 1 });
  assert.equal(await verifyAccess(S, panel, "driver"), null, "un enlace de panel no sirve como enlace de repartidor");
  assert.equal(await verifyAccess("otro-secreto", panel, "panel"), null);
  const [body, sig] = panel.split(".");
  const forged = Buffer.from(JSON.stringify({ k: "panel", b: "otra-empresa", v: 1 })).toString("base64url");
  assert.equal(await verifyAccess(S, `${forged}.${sig}`, "panel"), null, "cambiar la empresa invalida la firma");
  assert.equal(await verifyAccess(S, `${body}.${sig}x`, "panel"), null);
  assert.equal(await verifyAccess(S, "basura", "panel"), null);
  assert.equal(await verifyAccess(S, 42, "panel"), null);
  const track = await signAccess(S, { k: "track", b: "burger-delicias", d: "0b9c2a52-5d5e-4f0a-9b1e-3f0e8b7c6d5a" });
  assert.equal((await verifyAccess(S, track, "track"))?.d, "0b9c2a52-5d5e-4f0a-9b1e-3f0e8b7c6d5a");
  assert.ok(track.length < 200, "los enlaces son cortos para enviarlos por WhatsApp");
});

test("secreto de los enlaces: prioridad y ausencia", () => {
  assert.equal(accessSecret({ PANEL_SIGNING_SECRET: "a", STELLA_SIGNING_SECRET: "b" }), "a");
  assert.equal(accessSecret({ STELLA_SIGNING_SECRET: "b" }), "b");
  assert.equal(accessSecret({ SUPABASE_SERVICE_ROLE_KEY: "k" }), "panel:k");
  assert.equal(accessSecret({}), null);
});

test("estados de un pedido: solo cambios con sentido", () => {
  assert.ok(canMove("pendiente", "asignado"));
  assert.ok(canMove("asignado", "en_camino"));
  assert.ok(canMove("en_camino", "entregado"));
  assert.ok(!canMove("entregado", "pendiente"), "un pedido entregado no se reabre");
  assert.ok(!canMove("pendiente", "entregado"), "no se entrega sin haber salido");
  assert.ok(canMove("cancelado", "pendiente"));
});

test("GPS: coordenadas, distancia, tiempo estimado y «en directo»", () => {
  assert.deepEqual(validCoords("41.6488", -0.8891), { lat: 41.6488, lng: -0.8891 });
  assert.equal(validCoords(0, 0), null);
  assert.equal(validCoords(91, 0), null);
  assert.equal(validCoords("x", 1), null);
  const pilar = { lat: 41.6566, lng: -0.8786 };
  const aljaferia = { lat: 41.6564, lng: -0.8967 };
  const m = distanceM(pilar, aljaferia);
  assert.ok(m > 1400 && m < 1600, `≈1,5 km (salió ${m})`);
  assert.ok(etaMinutes(m) >= 4 && etaMinutes(m) <= 7);
  assert.equal(etaMinutes(5), 1);
  assert.equal(fmtDistance(850), "850 m");
  assert.equal(fmtDistance(1530), "1,5 km");
  const now = Date.now();
  assert.ok(isLive({ sharing: true, last_at: new Date(now - 30_000).toISOString() }, now));
  assert.ok(!isLive({ sharing: true, last_at: new Date(now - 5 * 60_000).toISOString() }, now));
  assert.ok(!isLive({ sharing: false, last_at: new Date(now).toISOString() }, now));
});

test("formularios del panel: pedidos y repartidores se validan", () => {
  assert.equal(parseNewDelivery({ customer_name: "", address: "Calle Mayor 1" }).ok, false);
  assert.equal(parseNewDelivery({ customer_name: "Ana", address: "x" }).ok, false);
  assert.equal(parseNewDelivery({ customer_name: "Ana", address: "Calle Mayor 1", driver_id: "no-uuid" }).ok, false);
  const ok = parseNewDelivery({ customer_name: " Ana López ", address: "Calle Mayor 1, 3ºB", customer_phone: "640 80 92 38", notes: "", driver_id: "" });
  assert.ok(ok.ok && ok.value.customer_name === "Ana López" && ok.value.driver_id === null && ok.value.notes === null);
  assert.equal(parseNewDriver({ name: "Luis", phone: "<script>" }).ok, false);
  assert.ok(parseNewDriver({ name: "Luis", phone: "" }).ok);
  assert.equal(waLink("640 80 92 38", "hola"), "https://wa.me/34640809238?text=hola");
  assert.match(mapsDirections("Calle Mayor 1", { lat: 41.6, lng: -0.8 }), /destination=41\.6%2C-0\.8/);
});

test("sql reparto: se ejecuta dos veces, RLS, sin permisos para anon y cada pedido pertenece a una empresa", async () => {
  const db = new PGlite();
  await db.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin;");
  await db.exec(readFileSync(new URL("../supabase/stella.sql", import.meta.url), "utf8"));
  const sql = readFileSync(new URL("../supabase/reparto.sql", import.meta.url), "utf8").replace(/create extension if not exists pgcrypto;/i, "");
  await db.exec(sql);
  await db.exec(sql);
  const rls = await db.query<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relname in ('business_panels','fleet_drivers','fleet_deliveries')");
  assert.equal(rls.rows.length, 3);
  assert.ok(rls.rows.every((r) => r.relrowsecurity));
  const priv = async (role: string, t: string) => (await db.query<{ h: boolean }>("select has_table_privilege($1, $2, 'select') as h", [role, t])).rows[0].h;
  assert.equal(await priv("anon", "public.fleet_drivers"), false);
  assert.equal(await priv("service_role", "public.fleet_deliveries"), true);
  await db.exec("insert into stella_businesses (id, name) values ('burger-delicias', 'Burger Delicias')");
  const d = await db.query<{ id: string }>("insert into fleet_drivers (business_id, name) values ('burger-delicias', 'Luis') returning id");
  await db.query("insert into fleet_deliveries (business_id, customer_name, address, driver_id, status) values ('burger-delicias', 'Ana', 'Calle Mayor 1', $1, 'asignado')", [d.rows[0].id]);
  await assert.rejects(db.exec("insert into fleet_deliveries (business_id, customer_name, address) values ('no-existe', 'X', 'Calle 1')"), "una empresa inexistente no puede tener pedidos");
  await assert.rejects(db.exec("insert into fleet_deliveries (business_id, customer_name, address, status) values ('burger-delicias', 'X', 'Calle 1', 'perdido')"));
  await assert.rejects(db.exec("insert into business_panels (business_id, brand_color) values ('burger-delicias', 'rojo')"));
  // Borrar la empresa borra su flota (no quedan datos huérfanos).
  await db.exec("delete from stella_businesses where id = 'burger-delicias'");
  assert.equal((await db.query("select * from fleet_deliveries")).rows.length, 0);
  await db.close();
});
