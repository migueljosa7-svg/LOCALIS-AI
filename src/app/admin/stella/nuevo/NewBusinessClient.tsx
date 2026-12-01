"use client";

import { useRef, useState } from "react";
import BusinessForm, { type FormDefaults } from "../BusinessForm";

interface IngestResponse {
  ok: boolean;
  error?: string;
  fields?: Partial<FormDefaults>;
  found?: string[];
  warnings?: string[];
  mode?: "reglas" | "ia";
  chars?: number;
  fileName?: string;
  aiAvailable?: boolean;
}

// Alta de negocio con «Stella se lo traga»: pega texto o sube un Word y la ficha se rellena sola (borrador).
export default function NewBusinessClient({ defaults, leadId }: { defaults: FormDefaults; leadId?: string }) {
  const [values, setValues] = useState<FormDefaults>(defaults);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<IngestResponse | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function ingest(useAi: boolean) {
    if (!text.trim() && !file) return setRes({ ok: false, error: "Pega un texto o elige un Word." });
    setBusy(true);
    setRes(null);
    try {
      const fd = new FormData();
      fd.set("text", text);
      if (file) fd.set("file", file);
      fd.set("ai", useAi ? "1" : "0");
      const r = await fetch("/api/admin/ingest", { method: "POST", body: fd });
      const data = (await r.json().catch(() => ({ ok: false, error: "Respuesta no válida del servidor." }))) as IngestResponse;
      setRes(data);
      if (data.ok && data.fields) {
        const f = data.fields;
        setValues((v) => {
          const next = { ...v };
          for (const [k, val] of Object.entries(f) as [keyof FormDefaults, string][]) {
            if (!val) continue;
            if (k === "id" && v.id) continue; // no cambiar un identificador ya elegido
            next[k] = k === "notes" && v.notes ? `${v.notes}\n${val}` : val;
          }
          const origin = `Ficha leída ${data.mode === "ia" ? "con IA" : "automáticamente"} de ${data.fileName ? `«${data.fileName}»` : "texto pegado"} el ${new Date().toLocaleDateString("es-ES")}: REVISAR antes de activar.`;
          next.notes = next.notes ? `${next.notes}\n${origin}` : origin;
          if (!next.greeting && next.name) next.greeting = `¡Hola! Soy Stella, la asistente virtual con IA de ${next.name}. ¿En qué puedo ayudarte?`;
          return next;
        });
        setVersion((n) => n + 1);
      }
    } catch {
      setRes({ ok: false, error: "No hay conexión con el servidor." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="space-y-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-4" aria-labelledby="ing-h" data-testid="ingest-box">
        <div>
          <h2 id="ing-h" className="font-display text-base font-bold">Dale la información a Stella y que se la trague</h2>
          <p className="text-xs text-muted">
            Pega lo que te haya mandado el cliente (WhatsApp, email, carta de precios…) o sube su Word. Se rellena la ficha de abajo como <strong>borrador</strong>: no se guarda ni se activa nada hasta que tú lo revises.
          </p>
        </div>
        <label className="block text-sm font-semibold" htmlFor="ing-text">
          Texto del negocio
        </label>
        <textarea
          id="ing-text"
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Nombre: Peluquería Ana\nZona: Delicias, Zaragoza\nHorario: L-V 9:30-20:00\n\nServicios\n- Corte de pelo – 15 €\n- Tinte desde 35 €\n\n¿Aceptáis tarjeta? Sí, todas."}
          className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-sm"
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) setFile(f);
          }}
          className={"flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-4 text-center text-sm " + (drag ? "border-cyan-400 bg-cyan-400/10" : "border-white/15")}
        >
          <input ref={fileRef} id="ing-file" type="file" accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <label htmlFor="ing-file" className="btn btn-ghost min-h-[44px] cursor-pointer px-5">
            {file ? "Cambiar archivo" : "Subir Word (.docx) o texto"}
          </label>
          <span className="text-xs text-muted">{file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : "o arrástralo aquí"}</span>
          {file && (
            <button
              type="button"
              className="text-xs text-red-200 underline"
              onClick={() => {
                setFile(null);
                if (fileRef.current) fileRef.current.value = "";
              }}
            >
              Quitar archivo
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" disabled={busy} onClick={() => ingest(true)} className="btn btn-primary min-h-[44px] flex-1 disabled:opacity-50" data-testid="ingest-go">
            {busy ? "Leyendo…" : "Rellenar la ficha con esta información"}
          </button>
          {res?.aiAvailable && (
            <button type="button" disabled={busy} onClick={() => ingest(false)} className="btn btn-ghost min-h-[44px] disabled:opacity-50">
              Sin IA (gratis)
            </button>
          )}
        </div>
        {res && !res.ok && (
          <p role="alert" className="text-sm text-red-200">
            {res.error}
          </p>
        )}
        {res?.ok && (
          <div role="status" className="space-y-1 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-100" data-testid="ingest-ok">
            <p>
              <strong>Listo ({res.mode === "ia" ? "leído con IA" : "lectura automática"}).</strong> Encontrado: {res.found?.length ? res.found.join(", ") : "poca información"}. Revisa cada paso del formulario.
            </p>
            {!!res.warnings?.length && (
              <ul className="list-disc pl-5 text-amber-100">
                {res.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            {!res.aiAvailable && <p className="text-xs text-emerald-100/70">Con una clave de Anthropic (ANTHROPIC_API_KEY en Vercel) la lectura se hace con IA y entiende textos más desordenados.</p>}
          </div>
        )}
      </section>
      <BusinessForm key={version} mode="create" defaults={values} leadId={leadId} />
    </>
  );
}
