// «Stella se lo traga»: Word (lectura/escritura), extractor por reglas, dossier del configurador y plantillas animadas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { buildDocx, docxToText } from "../src/lib/docx/docx";
import { crc32, readZipEntry, writeZip } from "../src/lib/docx/zip";
import { blocksToText, dossierBlocks, draftToFichaInput, extractFromText, mergeDrafts, serviceLine, toWhatsapp } from "../src/lib/stella/ingest";
import { buildFicha } from "../src/lib/stella/ficha";
import { designDossier } from "../src/lib/builder/dossier";
import { applyTemplate, defaultConfig, TEMPLATES } from "../src/lib/builder/model";
import { sanitizeConfig } from "../src/lib/builder/validate";
import { summarize, techBrief } from "../src/lib/builder/summary";

test("ZIP: escribe y vuelve a leer; CRC-32 correcto", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const zip = writeZip([{ name: "a.txt", data: new TextEncoder().encode("hola ñ") }]);
  assert.equal(new TextDecoder().decode(readZipEntry(zip, "a.txt")!), "hola ñ");
  assert.equal(readZipEntry(zip, "no-existe"), null);
  assert.equal(readZipEntry(new Uint8Array([1, 2, 3]), "a.txt"), null);
});

test("Word: lee un .docx comprimido (como los de Microsoft Word) con párrafos, saltos y tablas", () => {
  const xml = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>
    <w:p><w:r><w:t>Nombre: Bar Pepe &amp; Hijos</w:t></w:r></w:p>
    <w:p><w:r><w:t xml:space="preserve">Línea </w:t></w:r><w:r><w:t>uno</w:t><w:br/><w:t>dos</w:t></w:r></w:p>
    <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Menú del día</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>12 €</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body></w:document>`;
  // ZIP con deflate (método 8) a mano, como lo genera Word.
  const enc = new TextEncoder();
  const raw = enc.encode(xml);
  const comp = deflateRawSync(raw);
  const name = enc.encode("word/document.xml");
  const lh = new Uint8Array(30 + name.length);
  const lv = new DataView(lh.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(8, 8, true);
  lv.setUint32(14, crc32(raw), true);
  lv.setUint32(18, comp.length, true);
  lv.setUint32(22, raw.length, true);
  lv.setUint16(26, name.length, true);
  lh.set(name, 30);
  const ch = new Uint8Array(46 + name.length);
  const cv = new DataView(ch.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(10, 8, true);
  cv.setUint32(16, crc32(raw), true);
  cv.setUint32(20, comp.length, true);
  cv.setUint32(24, raw.length, true);
  cv.setUint16(28, name.length, true);
  ch.set(name, 46);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, ch.length, true);
  ev.setUint32(16, lh.length + comp.length, true);
  const zip = new Uint8Array([...lh, ...comp, ...ch, ...end]);
  const text = docxToText(zip)!;
  assert.match(text, /Nombre: Bar Pepe & Hijos/);
  assert.match(text, /Línea uno\ndos/);
  assert.match(text, /Menú del día \| 12 €/);
});

test("Word: lo que genera buildDocx se vuelve a leer igual (ida y vuelta)", () => {
  const blocks = dossierBlocks({ name: "Peluquería Ana", phone: "976 123 456", services: [{ name: "Corte", price: "15 €" }], faqs: [{ q: "¿Aceptáis tarjeta?", a: "Sí." }], source: "prueba" });
  const docx = buildDocx(blocks, { title: "x" });
  assert.equal(docx[0], 0x50);
  const back = docxToText(docx)!;
  for (const b of blocks) assert.ok(back.includes(b.text.split("\n")[0]), `falta «${b.text}»`);
  assert.equal(docxToText(new TextEncoder().encode("no soy un word")), null);
});

test("extractor: texto libre de un cliente → ficha válida", () => {
  const r = extractFromText(`Nombre: Peluquería Ana
Sector: Peluquería
Zona: Delicias, Zaragoza
Teléfono: 976 12 34 56
WhatsApp: 640 80 92 38
Email: hola@peluqueriaana.es
Web: https://www.peluqueriaana.es/inicio
Horario: L-V 9:30-20:00, S 10-14

Somos una peluquería de barrio con más de 20 años cuidando el pelo de nuestras clientas.

Servicios
- Corte de pelo – 15 € (incluye lavado)
- Tinte desde 35 €
- Peinado de fiesta: con cita previa

Preguntas frecuentes
¿Aceptáis tarjeta? Sí, Visa y Mastercard.
¿Hay aparcamiento?
Sí, en la calle de atrás.

Lo que no hacemos
- Extensiones`);
  const f = r.fields;
  assert.equal(f.name, "Peluquería Ana");
  assert.equal(f.id, "peluqueria-ana");
  assert.equal(f.area, "Delicias, Zaragoza");
  assert.equal(f.whatsapp, "34640809238");
  assert.equal(f.notifyEmail, "hola@peluqueriaana.es");
  assert.equal(f.domains, "peluqueriaana.es");
  assert.match(f.hours!, /L-V 9:30-20:00/);
  assert.match(f.about!, /peluquería de barrio/);
  const services = f.services!.split("\n");
  assert.equal(services.length, 3);
  assert.equal(services[0], "Corte de pelo | 15 € | incluye lavado");
  assert.match(services[1], /^Tinte \| desde 35 €/);
  assert.match(services[2], /^Peinado de fiesta \|\s+\| con cita previa$/);
  assert.deepEqual(f.faqs!.split("\n"), ["¿Aceptáis tarjeta? | Sí, Visa y Mastercard.", "¿Hay aparcamiento? | Sí, en la calle de atrás."]);
  assert.equal(f.notAvailable, "Extensiones");
  // El borrador pasa la validación real de la ficha de Stella.
  const built = buildFicha(draftToFichaInput(f, { name: "x", notes: "auto" }));
  assert.ok(built.ok, built.ok ? "" : built.errors.join(" / "));
});

test("extractor: sin etiquetas también saca precios, teléfono y avisa de lo que falta", () => {
  const r = extractFromText("Hacemos menús caseros todos los días en el centro.\nMenú del día 12,50 €\nLlámanos al 640809238");
  assert.match(r.fields.services!, /Menú del día \| 12,50 €/);
  assert.equal(r.fields.whatsapp, "34640809238");
  assert.ok(r.warnings.some((w) => /nombre/.test(w)));
  assert.ok(r.warnings.some((w) => /privacidad/.test(w)));
});

test("utilidades: servicios, WhatsApp y unión de borradores", () => {
  assert.equal(serviceLine("Revisión ITV: 45 euros"), "Revisión ITV | 45 euros");
  assert.equal(serviceLine("Cambio de aceite | 60 € | Incluye filtro"), "Cambio de aceite | 60 € | Incluye filtro");
  assert.equal(toWhatsapp("+34 640 80 92 38"), "34640809238");
  assert.equal(toWhatsapp("976 12 34 56"), "34976123456");
  assert.equal(toWhatsapp("12"), "");
  assert.deepEqual(mergeDrafts({ name: "IA", notes: "n1" }, { name: "Reglas", about: "x", notes: "n2" }), { name: "IA", about: "x", notes: "n1\nn2" });
});

test("configurador → Word → Stella: el dossier del diseño se convierte en una ficha válida", () => {
  let cfg = defaultConfig("peluqueria");
  cfg = {
    ...cfg,
    business: { ...cfg.business, name: "Estudio Lúa", city: "Huesca", description: "Estética y uñas con cita previa en el centro de Huesca.", whatsapp: "611 22 33 44", email: "hola@estudiolua.es", domain: "estudiolua.es", services: [{ name: "Manicura", price: "18 €", desc: "Semipermanente" }] },
    wants: { stella: true, interests: [], stellaInfo: "Horario: M-S 10:00-20:00\n¿Se puede pagar con Bizum? Sí." },
  };
  const blocks = dossierBlocks(designDossier(cfg, { reference: "12345678-aaaa" }));
  const text = docxToText(buildDocx(blocks, { title: "t" }))!;
  assert.equal(text.replace(/\n+/g, "\n").trim(), blocksToText(blocks).replace(/^- /gm, "• ").replace(/\n+/g, "\n").trim());
  const r = extractFromText(text);
  assert.equal(r.fields.name, "Estudio Lúa");
  assert.equal(r.fields.area, "Huesca");
  assert.equal(r.fields.whatsapp, "34611223344");
  assert.equal(r.fields.services, "Manicura | 18 € | Semipermanente");
  assert.equal(r.fields.faqs, "¿Se puede pagar con Bizum? | Sí.");
  assert.match(r.fields.hours!, /M-S 10:00-20:00/);
  assert.match(r.fields.about!, /Estética y uñas/);
  assert.doesNotMatch(r.fields.about!, /Dossier|Pendiente|Borrador/);
  const built = buildFicha(draftToFichaInput(r.fields, { name: "Estudio Lúa", notes: "[borrador automático]" }));
  assert.ok(built.ok, built.ok ? "" : built.errors.join(" / "));
});

test("plantillas premium: animaciones y efectos llegan al prompt y se validan", () => {
  for (const t of TEMPLATES) {
    const c = applyTemplate(defaultConfig("otro"), t.id);
    assert.equal(c.theme.animation, t.animation);
    assert.equal(c.theme.heroFx, t.heroFx);
  }
  const c = applyTemplate(defaultConfig("restaurante"), "lujo");
  const brief = techBrief(c);
  assert.match(brief, /Noche dorada \(premium, animada\)/);
  assert.match(brief, /Animación de secciones: Aparición suave/);
  assert.match(brief, /Efecto de portada: Destello/);
  assert.match(brief, /principal #e3b65b/);
  assert.match(summarize(c), /Animación: Aparición suave · Portada: Destello/);
  const bad = sanitizeConfig({ ...c, theme: { ...c.theme, animation: "<script>", heroFx: "x" }, wants: { stella: true, stellaInfo: "a".repeat(9000) } })!;
  assert.equal(bad.theme.animation, defaultConfig("restaurante").theme.animation, "valor desconocido → el de la plantilla del sector");
  assert.equal(bad.wants.stellaInfo.length, 4000);
});
