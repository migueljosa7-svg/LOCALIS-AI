"use client";

import { useEffect } from "react";

// Error dentro del panel interno: explica la causa más habitual (página abierta durante un despliegue) y deja recargar.
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[admin] Error de página:", error.message, error.digest ?? "");
  }, [error]);
  const stale = /server action|failed-to-find|not found on the server|unexpected response|chunk/i.test(error.message);
  return (
    <main className="mx-auto max-w-xl px-4 py-20">
      <h1 className="font-display text-2xl font-bold">No se ha podido completar la acción</h1>
      <p className="mt-3 text-muted">
        {stale
          ? "El panel se ha actualizado a una versión nueva mientras lo tenías abierto. Recarga la página y repite lo que estabas haciendo."
          : "Algo ha fallado al mostrar esta página. Recarga y vuelve a intentarlo; si se repite, revisa «Entorno» (conexión con la base de datos)."}
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted">Referencia del error: {error.digest} (aparece en los registros de Vercel)</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary min-h-[44px] px-5">
          Recargar la página
        </button>
        <button type="button" onClick={reset} className="btn btn-ghost min-h-[44px] px-5">
          Reintentar sin recargar
        </button>
      </div>
    </main>
  );
}
