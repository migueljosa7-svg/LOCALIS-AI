"use client";

import { useActionState, useState } from "react";
import { importOpportunitiesAction, type ImportState } from "./actions";
import { describeClientError } from "./clientErrors";

// Subir un CSV del Lead Engine: primero «Comprobar» (no guarda nada) y luego «Importar». Nunca duplica.
export default function ImportOpportunities() {
  // El envoltorio captura lo que falle en el navegador (p. ej. página desactualizada tras un despliegue): nunca la pantalla de error.
  const [state, action, pending] = useActionState<ImportState, FormData>(async (prev, fd) => {
    try {
      return await importOpportunitiesAction(prev, fd);
    } catch (e) {
      return { ok: false, ...describeClientError(e) };
    }
  }, {});
  const [name, setName] = useState("");
  return (
    <form action={action} className="mt-4 space-y-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-4" data-testid="import-opps">
      <p className="text-sm font-semibold">Importar oportunidades desde un CSV</p>
      <p className="text-xs text-muted">Formato del Lead Engine (lead-engine/README.md). Las empresas que ya están en el panel se saltan: no se duplican ni se pisan sus notas ni su estado.</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input id="opps-file" name="file" type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => setName(e.target.files?.[0]?.name ?? "")} />
        <label htmlFor="opps-file" className="btn btn-ghost min-h-[44px] cursor-pointer px-4">
          {name ? `Archivo: ${name}` : "Elegir archivo CSV"}
        </label>
        <button type="submit" name="mode" value="comprobar" disabled={pending} className="btn btn-ghost min-h-[44px] px-4 disabled:opacity-50">
          {pending ? "Trabajando…" : "Comprobar (no guarda)"}
        </button>
        <button type="submit" name="mode" value="importar" disabled={pending} className="btn btn-primary min-h-[44px] px-4 disabled:opacity-50" data-testid="import-apply">
          Importar al panel
        </button>
      </div>
      {state.message && (
        <div role="alert" className={"flex flex-wrap items-center gap-3 text-sm " + (state.ok ? "text-amber-100" : "text-red-200")} data-testid="import-message">
          <p>{state.message}</p>
          {state.stale && (
            <button type="button" onClick={() => window.location.reload()} className="min-h-[40px] rounded-lg bg-white/10 px-3 font-semibold text-foreground">
              Recargar la página
            </button>
          )}
        </div>
      )}
      {state.errors && (
        <ul className="list-disc pl-5 text-xs text-red-200">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {state.ok && (
        <div role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-100" data-testid="import-result">
          <p>
            <strong>{state.applied ? `Importadas ${state.inserted} oportunidades nuevas.` : `Se importarían ${state.inserted} oportunidades nuevas (aún no se ha guardado nada).`}</strong>{" "}
            {state.existing ? `${state.existing} ya estaban en el panel y se saltan. ` : ""}
            {state.repeated ? `${state.repeated} estaban repetidas en el archivo. ` : ""}
          </p>
          {!state.applied && !!state.preview?.length && (
            <ul className="mt-2 space-y-0.5 text-xs text-emerald-100/80">
              {state.preview.map((p, i) => (
                <li key={i}>
                  {p.score} · {p.priority} · {p.company} — {p.problem}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
