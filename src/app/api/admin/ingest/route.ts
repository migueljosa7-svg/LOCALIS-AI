import { NextResponse } from "next/server";
import { docxToText, looksLikeZip, MAX_DOCX_BYTES } from "@/lib/docx/docx";
import { MAX_INGEST_CHARS } from "@/lib/stella/ingest";
import { aiIngestAvailable, ingestText } from "@/lib/stella/ingestAi";

// «Stella se lo traga»: recibe texto pegado y/o un Word (.docx, .txt, .md) y devuelve un BORRADOR de ficha.
// Protegido por src/middleware.ts (usuario y contraseña del panel). No guarda nada: el panel rellena el formulario.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  let originHost = "";
  try {
    originHost = new URL(origin ?? "").host;
  } catch {}
  if (!host || originHost !== host) return NextResponse.json({ ok: false, error: "Origen no permitido." }, { status: 403 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Solicitud no válida." }, { status: 400 });
  }
  const parts: string[] = [];
  const pasted = form.get("text");
  if (typeof pasted === "string" && pasted.trim()) parts.push(pasted.slice(0, MAX_INGEST_CHARS));

  const file = form.get("file");
  let fileName = "";
  if (file instanceof File && file.size > 0) {
    fileName = file.name;
    if (file.size > MAX_DOCX_BYTES) return NextResponse.json({ ok: false, error: "El archivo pesa demasiado (máx. 3 MB)." }, { status: 413 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (looksLikeZip(bytes)) {
      const t = docxToText(bytes);
      if (!t) return NextResponse.json({ ok: false, error: "No se ha podido leer el Word. Guárdalo como .docx (no .doc antiguo) o pega el texto." }, { status: 422 });
      parts.push(t);
    } else if (/\.(txt|md|csv)$/i.test(file.name) || file.type.startsWith("text/")) {
      parts.push(new TextDecoder("utf-8").decode(bytes).slice(0, MAX_INGEST_CHARS));
    } else if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
      return NextResponse.json({ ok: false, error: "Es un Word antiguo (.doc). Ábrelo en Word y «Guardar como» .docx, o pega el texto." }, { status: 422 });
    } else {
      return NextResponse.json({ ok: false, error: "Formato no admitido. Usa un Word (.docx) o un archivo de texto." }, { status: 415 });
    }
  }
  const text = parts.join("\n\n").trim();
  if (text.length < 10) return NextResponse.json({ ok: false, error: "No hay información que leer: pega un texto o sube un Word." }, { status: 400 });

  const useAi = form.get("ai") !== "0";
  const r = await ingestText(text, { useAi });
  return NextResponse.json(
    { ok: true, ...r, chars: text.length, fileName, aiAvailable: aiIngestAvailable(), preview: text.slice(0, 1500) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
