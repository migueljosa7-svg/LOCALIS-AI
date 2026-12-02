"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search, Trash2, X } from "lucide-react";
import type { OpportunityRow } from "@/lib/db";
import RowEditor from "../RowEditor";
import { deleteOpportunitiesAction, setOpportunitiesStatusAction } from "./actions";
import { describeClientError } from "./clientErrors";

// Tabla de oportunidades: búsqueda instantánea, filtros por tipo de problema, paginado, selección múltiple y acciones en bloque.
type Kind = "todos" | "caida" | "movil" | "facebook" | "sinweb" | "otros";
const KINDS: { id: Kind; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "caida", label: "Web caída" },
  { id: "movil", label: "Sin móvil / HTTPS" },
  { id: "facebook", label: "Solo Facebook" },
  { id: "sinweb", label: "Sin web" },
  { id: "otros", label: "Otros" },
];
export function problemKind(o: Pick<OpportunityRow, "problem" | "website">): Exclude<Kind, "todos"> {
  const p = o.problem.toLowerCase();
  if (/no funciona|construcci|sin contenido/.test(p)) return "caida";
  if (/solo tiene|facebook|instagram|blog/.test(p)) return "facebook";
  if (/m[oó]vil|https|bot[oó]n|actualizar|segura/.test(p)) return "movil";
  if (/no consta web|sin web|no tiene web/.test(p) || !o.website) return "sinweb";
  return "otros";
}
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const STATUS_LABEL: Record<string, string> = { investigada: "Investigada", auditoria_lista: "Auditoría lista", propuesta_lista: "Propuesta lista", contactada: "Contactada", descartada: "Descartada", cliente: "Cliente" };

export default function OpportunitiesTable({ rows: initial, statuses }: { rows: OpportunityRow[]; statuses: readonly string[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  // Tras importar una tanda, el servidor manda la lista nueva: la tabla la recoge sin recargar.
  useEffect(() => setRows(initial), [initial]);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("todos");
  const [status, setStatus] = useState("");
  const [size, setSize] = useState(15);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [confirmRow, setConfirmRow] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: rows.length };
    for (const r of rows) c[problemKind(r)] = (c[problemKind(r)] ?? 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    const digits = q.replace(/\D/g, "");
    return rows.filter((r) => {
      if (kind !== "todos" && problemKind(r) !== kind) return false;
      if (status && r.status !== status) return false;
      if (!words.length) return true;
      const hay = norm([r.company, r.sector, r.locality, r.website ?? "", r.next_step ?? "", r.evidence, r.notes ?? ""].join(" "));
      // El teléfono se busca también sin espacios («976254948» encuentra «976 254 948»).
      return words.every((w) => hay.includes(w)) || (digits.length >= 4 && (r.next_step ?? "").replace(/\D/g, "").includes(digits));
    });
  }, [rows, q, kind, status]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages);
  const visible = filtered.slice((cur - 1) * size, cur * size);
  const allOnPage = visible.length > 0 && visible.every((r) => sel.has(r.id));
  const go = (n: number) => setPage(Math.min(pages, Math.max(1, n)));
  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  function toggle(id: string) {
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    setConfirmBulk(false);
  }
  function togglePage() {
    setSel((s) => {
      const n = new Set(s);
      if (allOnPage) visible.forEach((r) => n.delete(r.id));
      else visible.forEach((r) => n.add(r.id));
      return n;
    });
    setConfirmBulk(false);
  }

  function remove(ids: string[]) {
    start(async () => {
      const r = await deleteOpportunitiesAction(ids).catch((e) => ({ ok: false, message: describeClientError(e).message }));
      if (r.ok) {
        setRows((all) => all.filter((x) => !ids.includes(x.id)));
        setSel((s) => new Set([...s].filter((id) => !ids.includes(id))));
        setMsg({ ok: true, text: `${ids.length} eliminada(s).` });
        router.refresh();
      } else setMsg({ ok: false, text: r.message ?? "No se pudo borrar." });
      setConfirmBulk(false);
      setConfirmRow(null);
    });
  }
  function mark(st: string) {
    const ids = [...sel];
    start(async () => {
      const r = await setOpportunitiesStatusAction(ids, st).catch((e) => ({ ok: false, message: describeClientError(e).message }));
      if (r.ok) {
        setRows((all) => all.map((x) => (ids.includes(x.id) ? { ...x, status: st as OpportunityRow["status"] } : x)));
        setSel(new Set());
        setMsg({ ok: true, text: `${ids.length} marcada(s) como «${STATUS_LABEL[st] ?? st}».` });
        router.refresh();
      } else setMsg({ ok: false, text: r.message ?? "No se pudo actualizar." });
    });
  }

  const chip = (on: boolean) => "inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 text-xs " + (on ? "border-cyan-400 bg-cyan-400/15 text-cyan-50" : "border-white/10 hover:bg-white/5");

  return (
    <div className="mt-4 space-y-3" data-testid="opps-table">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar oportunidades</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => resetPage(setQ)(e.target.value)} placeholder="Buscar por nombre, teléfono o calle…" className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-3 text-base" data-testid="opps-search" />
        </label>
        <select aria-label="Filtrar por estado" value={status} onChange={(e) => resetPage(setStatus)(e.target.value)} className="min-h-[44px] rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm">
          <option value="">Todos los estados</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s] ?? s}
            </option>
          ))}
        </select>
        <select aria-label="Oportunidades por página" value={size} onChange={(e) => resetPage(setSize)(Number(e.target.value))} className="min-h-[44px] rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm" data-testid="opps-size">
          {[10, 15, 25].map((n) => (
            <option key={n} value={n}>
              {n} por página
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo de problema">
        {KINDS.filter((k) => k.id === "todos" || counts[k.id]).map((k) => (
          <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => resetPage(setKind)(k.id)} className={chip(kind === k.id)}>
            {k.label} <strong>{counts[k.id] ?? 0}</strong>
          </button>
        ))}
      </div>
      {msg && (
        <p role="status" className={"rounded-xl border px-3 py-2 text-sm " + (msg.ok ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100" : "border-red-400/30 bg-red-500/10 text-red-100")}>
          {msg.text}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/[0.04] text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="w-10 p-3">
                <input type="checkbox" aria-label="Seleccionar las de esta página" checked={allOnPage} onChange={togglePage} className="h-5 w-5 accent-cyan-400" data-testid="opps-select-page" />
              </th>
              <th className="p-3">Puntos</th>
              <th className="p-3">Empresa</th>
              <th className="p-3">Problema y evidencia</th>
              <th className="p-3">Servicio y contacto</th>
              <th className="p-3">Seguimiento</th>
              <th className="w-12 p-3">
                <span className="sr-only">Eliminar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-muted">
                  Ninguna oportunidad coincide con la búsqueda.
                </td>
              </tr>
            )}
            {visible.map((o) => (
              <tr key={o.id} className={"border-t border-white/[0.07] align-top " + (sel.has(o.id) ? "bg-cyan-400/[0.06]" : "")} data-testid="opp-row">
                <td className="p-3">
                  <input type="checkbox" aria-label={`Seleccionar ${o.company}`} checked={sel.has(o.id)} onChange={() => toggle(o.id)} className="h-5 w-5 accent-cyan-400" />
                </td>
                <td className="p-3">
                  <p className="font-display text-xl font-bold">{o.score}</p>
                  <p className="text-xs text-muted">{o.priority}</p>
                </td>
                <td className="p-3">
                  <p className="font-semibold">{o.company}</p>
                  <p className="text-xs text-muted">
                    {o.sector} · {o.locality}
                  </p>
                  {o.website ? (
                    <a className="break-all text-xs text-cyan-300 underline" href={o.website} target="_blank" rel="noopener noreferrer nofollow">
                      {o.website}
                    </a>
                  ) : (
                    <p className="text-xs text-amber-200">Sin web</p>
                  )}
                </td>
                <td className="max-w-md p-3">
                  <p>{o.problem}</p>
                  <p className="mt-1 text-xs text-muted">
                    <span className={o.evidence_type === "hecho" ? "text-emerald-300" : "text-amber-200"}>{o.evidence_type}</span> · {o.evidence}
                  </p>
                  <a className="text-xs text-cyan-300 underline" href={o.source_url} target="_blank" rel="noopener noreferrer nofollow">
                    fuente
                  </a>
                </td>
                <td className="p-3">
                  <p>{o.recommended_service}</p>
                  {o.next_step && <p className="mt-1 text-xs text-muted">{o.next_step}</p>}
                </td>
                <td className="p-3">
                  <RowEditor key={o.status} kind="opportunities" id={o.id} status={o.status} notes={o.notes} options={statuses} />
                </td>
                <td className="p-3">
                  {confirmRow === o.id ? (
                    <button type="button" disabled={pending} onClick={() => remove([o.id])} className="rounded-lg bg-red-500/25 px-2 py-2 text-xs font-semibold text-red-100" aria-label={`Confirmar eliminar ${o.company}`}>
                      ¿Borrar?
                    </button>
                  ) : (
                    <button type="button" onClick={() => setConfirmRow(o.id)} className="rounded-lg p-2 text-muted hover:bg-red-500/10 hover:text-red-200" aria-label={`Eliminar ${o.company}`}>
                      <Trash2 size={17} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Páginas de oportunidades">
        <p className="text-muted" data-testid="opps-count">
          {filtered.length === 0 ? "0 resultados" : `${(cur - 1) * size + 1}–${Math.min(cur * size, filtered.length)} de ${filtered.length}`}
          {filtered.length !== rows.length && ` (filtradas de ${rows.length})`}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => go(cur - 1)} disabled={cur <= 1} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/10 px-3 disabled:opacity-40">
            <ChevronLeft size={16} aria-hidden="true" /> Anterior
          </button>
          <span>
            Página{" "}
            <input type="number" min={1} max={pages} value={cur} onChange={(e) => go(Number(e.target.value) || 1)} aria-label="Ir a la página" className="w-14 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-center" data-testid="opps-page" /> de {pages}
          </span>
          <button type="button" onClick={() => go(cur + 1)} disabled={cur >= pages} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/10 px-3 disabled:opacity-40" data-testid="opps-next">
            Siguiente <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </nav>

      {sel.size > 0 && (
        <div className="fixed inset-x-3 bottom-4 z-50 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-cyan-400/40 bg-[#0B0F17]/95 p-3 shadow-2xl backdrop-blur" role="region" aria-label="Acciones con las seleccionadas" data-testid="opps-bulk">
          <strong className="mr-1 text-sm">{sel.size} seleccionada(s)</strong>
          <button type="button" disabled={pending} onClick={() => mark("contactada")} className="min-h-[40px] rounded-lg border border-white/10 px-3 text-sm hover:bg-white/5">
            Marcar contactadas
          </button>
          <button type="button" disabled={pending} onClick={() => mark("descartada")} className="min-h-[40px] rounded-lg border border-white/10 px-3 text-sm hover:bg-white/5">
            Marcar descartadas
          </button>
          {confirmBulk ? (
            <button type="button" disabled={pending} onClick={() => remove([...sel])} className="min-h-[40px] rounded-lg bg-red-500 px-3 text-sm font-bold text-white" data-testid="opps-bulk-confirm">
              Sí, eliminar {sel.size}
            </button>
          ) : (
            <button type="button" onClick={() => setConfirmBulk(true)} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-red-500/20 px-3 text-sm font-semibold text-red-100" data-testid="opps-bulk-delete">
              <Trash2 size={15} aria-hidden="true" /> Eliminar seleccionadas
            </button>
          )}
          <button type="button" onClick={() => { setSel(new Set()); setConfirmBulk(false); }} className="ml-auto rounded-lg p-2 text-muted hover:text-foreground" aria-label="Quitar la selección">
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
