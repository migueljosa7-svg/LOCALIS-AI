import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { listBusinesses } from "@/lib/stella/store";
import { getPanel, listDeliveries, listDrivers, panelUrl } from "@/lib/fleet/store";
import { originOf } from "@/lib/fleet/auth";
import { accessSecret } from "@/lib/fleet/access";
import { isLive } from "@/lib/fleet/model";
import { createCompanyAction, rotatePanelAction, updatePanelAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Empresas y reparto", robots: { index: false, follow: false } };

const AVISOS: Record<string, [string, boolean]> = {
  creada: ["Empresa creada. Copia su enlace al panel y envíaselo.", true],
  guardado: ["Ajustes del panel guardados.", true],
  renovado: ["Enlace renovado: el anterior ya no funciona. Envía el nuevo a la empresa.", true],
  nombre: ["Escribe el nombre de la empresa.", false],
  error: ["No se pudo crear la empresa con esos datos.", false],
  bd: ["No se pudo guardar. ¿Has ejecutado supabase/stella.sql y supabase/reparto.sql en Supabase?", false],
};

export default async function EmpresasPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const { aviso } = await searchParams;
  const origin = originOf({ headers: await headers() });
  const list = await listBusinesses();
  const companies = list.ok ? list.data : [];
  const rows = await Promise.all(
    companies.map(async (b) => {
      const [{ ok, panel }, dr, de] = await Promise.all([getPanel(b.id), listDrivers(b.id), listDeliveries(b.id)]);
      return {
        b,
        panel,
        ready: ok,
        url: await panelUrl(origin, b.id, panel.link_version),
        drivers: dr.ok ? dr.data.length : 0,
        live: dr.ok ? dr.data.filter((d) => isLive(d)).length : 0,
        open: de.ok ? de.data.filter((d) => d.status !== "entregado" && d.status !== "cancelado").length : 0,
      };
    })
  );
  const notice = aviso ? AVISOS[aviso] : undefined;
  const fleetReady = rows.length === 0 || rows.some((r) => r.ready);

  return (
    <main className="space-y-8 px-4 py-8 lg:px-8">
      <header>
        <h1 className="font-display text-3xl font-bold">Empresas y reparto</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Cada empresa tiene <strong>su propio panel</strong> (enlace privado, sin contraseña) con su Stella y su <strong>reparto con GPS propio</strong>: sus repartidores comparten la ubicación desde el móvil, la empresa los ve en el mapa y sus clientes siguen el pedido en directo. Sin comisiones por pedido.
        </p>
      </header>
      {notice && <p role="status" className={"rounded-xl border px-4 py-3 text-sm " + (notice[1] ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-100" : "border-amber-400/40 bg-amber-500/10 text-amber-100")}>{notice[0]}</p>}
      {!list.ok && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">No se pudieron leer las empresas ({list.message}). ¿Está configurado Supabase y ejecutado supabase/stella.sql?</p>}
      {!fleetReady && <p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">Falta preparar la base de datos del reparto: Supabase → SQL Editor → pega <code>supabase/reparto.sql</code> → Run.</p>}
      {!accessSecret() && <p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">No se pueden generar enlaces: falta SUPABASE_SERVICE_ROLE_KEY (o PANEL_SIGNING_SECRET).</p>}

      <form action={createCompanyAction} className="grid gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-4 md:grid-cols-[1fr_1fr_1fr_auto]" aria-labelledby="nueva-h">
        <h2 id="nueva-h" className="font-display text-lg font-bold md:col-span-4">
          Nueva empresa
        </h2>
        <input name="name" required placeholder="Nombre (p. ej. Hamburguesería Delicias)" aria-label="Nombre de la empresa" className="min-h-[44px] rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base" />
        <input name="sector" placeholder="Sector (opcional)" aria-label="Sector" className="min-h-[44px] rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base" />
        <input name="area" placeholder="Ciudad o zona (ayuda a situar las direcciones)" aria-label="Zona" className="min-h-[44px] rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base" />
        <button type="submit" className="btn btn-primary min-h-[44px] px-6">
          Crear
        </button>
        <label className="flex items-center gap-2 text-sm md:col-span-4">
          <input type="checkbox" name="stella" defaultChecked className="h-5 w-5 accent-cyan-400" /> Mostrar también la sección de Stella en su panel
        </label>
        <p className="text-xs text-muted md:col-span-4">
          Para darle de alta con toda su información (Word, texto o su web), usa <Link href="/admin/stella/nuevo" className="text-cyan-300 underline">Stella → Dar de alta</Link>: todas las fichas de Stella aparecen aquí con su panel.
        </p>
      </form>

      <ul className="space-y-4">
        {rows.map(({ b, panel, url, drivers, live, open }) => (
          <li key={b.id} id={b.id} className="rounded-2xl border border-white/10 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="h-4 w-4 rounded-full" style={{ background: panel.brand_color }} aria-hidden="true" />
              <h2 className="font-display text-lg font-bold">{b.name}</h2>
              <span className="text-xs text-muted">
                {b.sector || "—"} · Stella {b.active ? "activa" : "desactivada"} · {drivers} repartidor(es), {live} en directo · {open} pedido(s) en curso
              </span>
              <Link href={`/admin/stella/${b.id}`} className="ml-auto text-sm text-cyan-300 underline">
                Ficha de Stella
              </Link>
            </div>
            {url ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-black/40 p-2.5 text-xs select-all" data-testid="enlace-panel">
                  {url}
                </pre>
                <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost min-h-[44px] shrink-0 px-4">
                  Abrir su panel
                </a>
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-end gap-4">
              <form action={updatePanelAction} className="flex flex-wrap items-center gap-3 text-sm">
                <input type="hidden" name="id" value={b.id} />
                <label className="flex items-center gap-2">
                  Color <input type="color" name="color" defaultValue={panel.brand_color} className="h-9 w-12 rounded border border-white/10 bg-transparent" />
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" name="m_reparto" defaultChecked={panel.modules.includes("reparto")} className="h-5 w-5 accent-cyan-400" /> Reparto
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" name="m_stella" defaultChecked={panel.modules.includes("stella")} className="h-5 w-5 accent-cyan-400" /> Stella
                </label>
                <button type="submit" className="min-h-[40px] rounded-lg border border-white/10 px-3 hover:bg-white/5">
                  Guardar
                </button>
              </form>
              <form action={rotatePanelAction}>
                <input type="hidden" name="id" value={b.id} />
                <button type="submit" className="min-h-[40px] rounded-lg px-3 text-sm text-amber-200 hover:bg-amber-500/10">
                  Renovar enlace (anula el actual)
                </button>
              </form>
            </div>
          </li>
        ))}
        {list.ok && rows.length === 0 && <li className="rounded-2xl border border-white/10 p-4 text-sm text-muted">Todavía no hay empresas. Crea la primera arriba.</li>}
      </ul>
    </main>
  );
}
