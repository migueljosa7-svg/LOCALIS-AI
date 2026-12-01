"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bot, CheckCircle2, Circle, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, Panel, Toggle, inputCls } from "./ui";
import { TemplateCard, TemplateStyles, type StepProps } from "./StepsDesign";
import type { ImageStore } from "./imageStore";
import { estimate, euro, KIND_LABEL, type LineKind } from "@/lib/builder/estimate";
import { LIMITS } from "@/lib/builder/validate";
import { validateEmail, validatePhone } from "@/lib/lead";
import {
  FONTS, INTERESTS, PAGE_TYPES, SECTION_DEFS, SECTORS, TEMPLATES, applyTemplate, buttonPending, changeSector, enabledSections,
  type PageTypeId, type SectorId, type SiteConfig,
} from "@/lib/builder/model";

// ── Pantalla de inicio: solo 2 decisiones (negocio y estilo) y un botón siempre visible ──
/** onStart(true) = camino corto: con la plantilla elegida, directamente a «Tu negocio». */
export function StartScreen({ cfg, set, onStart }: StepProps & { onStart: (quick?: boolean) => void }) {
  const [more, setMore] = useState(false);
  const recommended = SECTORS.find((s) => s.id === cfg.business.sector)?.template ?? "moderno";
  const ordered = [TEMPLATES.find((t) => t.id === recommended)!, ...TEMPLATES.filter((t) => t.premium && t.id !== recommended), ...TEMPLATES.filter((t) => !t.premium && t.id !== recommended)];
  const shown = more ? ordered : ordered.slice(0, 4);
  const chosen = TEMPLATES.find((t) => t.id === cfg.template);
  const pt = PAGE_TYPES.find((p) => p.id === cfg.pageType);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 pb-44 sm:px-6 sm:py-12 lg:px-8">
      <p className="eyebrow">Diseña tu web</p>
      <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
        Tu web en <span className="gradient-text">3 pasos sencillos</span>
      </h1>
      <ol className="mt-4 flex flex-wrap gap-2 text-sm sm:text-base" aria-label="Cómo funciona">
        {["Elige tu tipo de negocio", "Elige el estilo que te guste", "Escribe los datos de tu negocio"].map((t, i) => (
          <li key={t} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-400 text-xs font-bold text-[#04121a]">{i + 1}</span> {t}
          </li>
        ))}
      </ol>
      <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">Verás cómo queda tu web mientras la preparas. Al final nos la envías y te llamamos con el presupuesto. <strong className="text-foreground">No se cobra nada.</strong></p>

      <h2 className="mt-10 font-display text-2xl font-bold">1. ¿Qué tipo de negocio tienes?</h2>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SECTORS.map((s) => {
          const on = cfg.business.sector === s.id;
          return (
            <button key={s.id} type="button" aria-pressed={on} onClick={() => set((c) => changeSector(c, s.id as SectorId))} className={cn("min-h-[72px] rounded-2xl border-2 p-4 text-left transition-colors", on ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25")}>
              <span className="flex items-center gap-2 text-base font-semibold">
                {on && <CheckCircle2 size={18} className="shrink-0 text-cyan-300" aria-hidden="true" />} {s.label}
              </span>
              <span className="mt-0.5 block text-sm text-muted">{s.hint}</span>
            </button>
          );
        })}
      </div>

      <TemplateStyles />
      <h2 className="mt-10 font-display text-2xl font-bold">2. Elige el estilo que más te guste</h2>
      <p className="mt-1 text-base text-muted">El primero es el que recomendamos para tu negocio. Luego podrás cambiar colores y textos si quieres.</p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((t) => (
          <TemplateCard key={t.id} t={t} recommended={t.id === recommended} on={cfg.template === t.id} onPick={() => set((c) => applyTemplate(c, t.id))} />
        ))}
      </div>
      <button type="button" onClick={() => setMore((v) => !v)} className="mt-3 min-h-[48px] w-full rounded-xl border border-white/10 px-4 text-base text-cyan-200 hover:bg-white/5 sm:w-auto">
        {more ? "Ver menos estilos" : `Ver más estilos (${TEMPLATES.length - 4} más)`}
      </button>

      <details className="mt-8 rounded-2xl border border-white/10 p-4">
        <summary className="cursor-pointer text-base">
          Tipo de página: <strong>{pt?.label}</strong> <span className="text-sm text-cyan-200 underline">(cambiar)</span>
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {PAGE_TYPES.map((p) => {
            const on = cfg.pageType === p.id;
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => set((c) => ({ ...c, pageType: p.id as PageTypeId, pages: p.pages }))} className={cn("min-h-[64px] rounded-2xl border p-3.5 text-left transition-colors", on ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25")}>
                <span className="block text-base font-semibold">{p.label}</span>
                <span className="block text-sm text-muted">{p.hint}</span>
              </button>
            );
          })}
        </div>
      </details>

      {/* Botón siempre a la vista (abajo en el móvil): nadie tiene que buscar cómo seguir. */}
      <div className="fixed inset-x-0 bottom-0 z-[62] border-t border-white/10 bg-background/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-1.5 sm:flex-row sm:justify-between">
          <p className="hidden text-sm text-muted sm:block">
            Has elegido: <strong className="text-foreground">{SECTORS.find((s) => s.id === cfg.business.sector)?.label}</strong> · estilo <strong className="text-foreground">{chosen?.label}</strong>
          </p>
          <div className="flex w-full flex-col items-center gap-1 sm:w-auto sm:flex-row sm:gap-3">
            <button type="button" onClick={() => onStart(true)} className="btn btn-primary min-h-[56px] w-full px-8 text-lg sm:w-auto" data-testid="atajo-plantilla">
              Continuar: poner mis datos <ArrowRight size={20} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onStart(false)} className="min-h-[40px] px-2 text-sm text-muted underline hover:text-foreground">
              Empezar a diseñar paso a paso (colores, letras…)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Stella: paso propio, claro y con lo que ya sabe del negocio ──
const STELLA_CHIPS = ["Horario", "Formas de pago", "Cómo pedir cita", "Dónde aparcar", "Lo que no hacemos"];

export function StellaStep({ cfg, set, stellaDoc, setStellaDoc, goBusiness }: StepProps & { stellaDoc: File | null; setStellaDoc: (f: File | null) => void; goBusiness: () => void }) {
  const b = cfg.business;
  const want = cfg.wants.stella;
  const area = useRef<HTMLTextAreaElement>(null);
  const setWant = (v: boolean) => set((c) => ({ ...c, wants: { ...c.wants, stella: v } }));
  const known: { label: string; ok: boolean; value: string }[] = [
    { label: "Nombre del negocio", ok: !!b.name.trim(), value: b.name },
    { label: "Ciudad o zona", ok: !!b.city.trim(), value: b.city },
    { label: "A qué te dedicas", ok: b.description.trim().length > 10, value: b.description ? `${b.description.slice(0, 60)}${b.description.length > 60 ? "…" : ""}` : "" },
    { label: "Servicios y precios", ok: b.services.some((s) => s.name.trim()), value: b.services.filter((s) => s.name.trim()).map((s) => s.name).join(", ") },
    { label: "Teléfono o WhatsApp", ok: !!(b.phone.trim() || b.whatsapp.trim()), value: b.whatsapp || b.phone },
  ];
  const missing = known.filter((k) => !k.ok).length;
  function addChip(label: string) {
    set((c) => ({ ...c, wants: { ...c.wants, stellaInfo: `${c.wants.stellaInfo.trimEnd()}${c.wants.stellaInfo.trim() ? "\n" : ""}${label}: ` } }));
    window.setTimeout(() => {
      const el = area.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 60);
  }
  const big = (on: boolean) => cn("min-h-[84px] flex-1 rounded-2xl border-2 p-4 text-left transition-colors", on ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25");

  return (
    <Panel title="¿Quieres a Stella en tu web?" hint="Stella es una asistente con inteligencia artificial que contesta por escrito a quien visita tu web: precios, horarios, cómo llegar… Y si alguien quiere que le llames, te deja sus datos.">
      <div className="flex flex-col gap-3 sm:flex-row" role="radiogroup" aria-label="¿Quieres a Stella?">
        <button type="button" role="radio" aria-checked={want} onClick={() => setWant(true)} className={big(want)} data-testid="stella-si">
          <span className="flex items-center gap-2 text-lg font-bold">
            <Bot size={22} className="text-cyan-300" aria-hidden="true" /> Sí, quiero Stella
          </span>
          <span className="mt-1 block text-sm text-muted">Se presupuesta aparte y sin compromiso.</span>
        </button>
        <button type="button" role="radio" aria-checked={!want} onClick={() => setWant(false)} className={big(!want)}>
          <span className="text-lg font-bold">No, por ahora no</span>
          <span className="mt-1 block text-sm text-muted">Puedes pedirla más adelante.</span>
        </button>
      </div>

      {want && (
        <div className="space-y-4" data-testid="stella-info">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-base font-semibold">Esto es lo que Stella ya sabe de tu negocio</p>
            <p className="text-sm text-muted">Lo coge de lo que has escrito en «Tu negocio». No hace falta repetirlo.</p>
            <ul className="mt-3 space-y-2">
              {known.map((k) => (
                <li key={k.label} className="flex items-start gap-2.5 text-base">
                  {k.ok ? <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" /> : <Circle size={20} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />}
                  <span>
                    {k.label}
                    {k.ok ? <span className="block text-sm text-muted">{k.value}</span> : <span className="block text-sm text-amber-200">Falta</span>}
                  </span>
                </li>
              ))}
            </ul>
            {missing > 0 && (
              <button type="button" onClick={goBusiness} className="btn btn-ghost mt-3 min-h-[48px] w-full text-base">
                Completar lo que falta
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <label htmlFor="stella-extra" className="block text-base font-semibold">
              ¿Algo más que deba saber Stella? <span className="text-sm font-normal text-muted">(opcional)</span>
            </label>
            <p className="text-sm text-muted">Pulsa un botón y escribe a continuación. Ejemplo: «Horario: de lunes a viernes de 9 a 14».</p>
            <div className="flex flex-wrap gap-2">
              {STELLA_CHIPS.map((c) => (
                <button key={c} type="button" onClick={() => addChip(c)} className="min-h-[44px] rounded-full border border-cyan-400/30 bg-cyan-400/10 px-4 text-sm font-semibold text-cyan-100 hover:bg-cyan-400/20">
                  + {c}
                </button>
              ))}
            </div>
            <textarea
              id="stella-extra"
              ref={area}
              rows={5}
              maxLength={4000}
              className={inputCls}
              placeholder={"Horario: de lunes a viernes de 9:00 a 20:00\nFormas de pago: efectivo, tarjeta y Bizum\nCómo pedir cita: por WhatsApp o llamando"}
              value={cfg.wants.stellaInfo}
              onChange={(e) => set((c) => ({ ...c, wants: { ...c.wants, stellaInfo: e.target.value } }))}
            />
          </div>

          <div className="rounded-2xl border border-dashed border-white/15 p-4 text-center">
            <p className="text-base font-semibold">¿Tienes un documento Word con tu información?</p>
            <p className="text-sm text-muted">Por ejemplo tu carta, tu lista de precios o tus normas. Stella lo leerá.</p>
            <input id="stella-doc" type="file" accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setStellaDoc(f && f.size <= 3_000_000 ? f : null);
            }} />
            <label htmlFor="stella-doc" className="btn btn-ghost mt-3 min-h-[48px] w-full cursor-pointer text-base">
              {stellaDoc ? `Adjuntado: ${stellaDoc.name}` : "Adjuntar mi Word"}
            </label>
            {stellaDoc && (
              <button type="button" onClick={() => setStellaDoc(null)} className="mt-2 min-h-[40px] text-sm text-red-200 underline">
                Quitar el documento
              </button>
            )}
          </div>
          <p className="text-sm text-muted">Con todo esto preparamos un documento con la ficha de tu negocio para Stella. La revisamos contigo antes de ponerla en marcha.</p>
        </div>
      )}

      <div className="space-y-2.5 rounded-2xl border border-white/10 p-4">
        <p className="text-base font-semibold">¿Te interesa algo más?</p>
        <p className="text-sm text-muted">Todavía no están disponibles. Si los marcas, te avisamos cuando lo estén (no se cobra nada).</p>
        {INTERESTS.map((i) => (
          <Toggle key={i.id} label={i.label} checked={cfg.wants.interests.includes(i.id)} onChange={(v) => set((c) => ({ ...c, wants: { ...c.wants, interests: v ? [...c.wants.interests, i.id] : c.wants.interests.filter((x) => x !== i.id) } }))} />
        ))}
      </div>
    </Panel>
  );
}

// ── Información del negocio ───────────────────────────────────────
export function BusinessStep({ cfg, set, store }: StepProps & { store: ImageStore }) {
  const b = cfg.business;
  const up = (patch: Partial<SiteConfig["business"]>) => set((c) => ({ ...c, business: { ...c.business, ...patch } }));
  const [logoMsg, setLogoMsg] = useState("");
  const text = (key: keyof SiteConfig["business"], label: string, opts: { hint?: string; type?: string; max?: number; optional?: boolean; auto?: string; mode?: "tel" | "email" | "url" | "text" } = {}) => (
    <Field label={label} hint={opts.hint} optional={opts.optional ?? true}>
      {(id) => <input id={id} className={inputCls} type={opts.type ?? "text"} inputMode={opts.mode} autoComplete={opts.auto} maxLength={opts.max ?? 120} value={String(b[key] ?? "")} onChange={(e) => up({ [key]: e.target.value } as never)} />}
    </Field>
  );

  async function onLogo(files: FileList | null) {
    if (!files?.[0]) return;
    setLogoMsg("");
    const { added, errors } = await store.add([files[0]]);
    if (added[0]) {
      set((c) => ({ ...c, images: [...c.images, { id: added[0].id, kind: "upload", name: `Logotipo · ${added[0].name}` }], logoImage: added[0].id, business: { ...c.business, hasLogo: true } }));
      setLogoMsg("Logotipo añadido.");
    } else setLogoMsg(errors[0] ?? "No se ha podido añadir.");
  }

  return (
    <Panel title="Tu negocio" hint="Con esto rellenamos tu web de ejemplo y preparamos tu presupuesto. Puedes dejar en blanco lo que no sepas: lo vemos juntos.">
      {text("name", "Nombre del negocio", { auto: "organization" })}
      {text("city", "Ciudad o zona", { auto: "address-level2" })}
      {text("tagline", "Frase principal", { hint: "El titular grande de tu portada. Ej.: «Tu mejor versión, con cita previa»", max: 140 })}
      <Field label="Descripción del negocio" optional>
        {(id) => <textarea id={id} rows={4} maxLength={700} className={inputCls} value={b.description} onChange={(e) => up({ description: e.target.value })} />}
      </Field>

      <div className="space-y-3 rounded-2xl border border-white/10 p-3.5">
        <p className="text-sm font-semibold">Servicios o productos <span className="text-xs font-normal text-muted">(opcional)</span></p>
        {b.services.map((s, i) => (
          <div key={i} className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="flex gap-2">
              <input aria-label={`Servicio ${i + 1}: nombre`} placeholder="Nombre" className={inputCls} maxLength={80} value={s.name} onChange={(e) => up({ services: b.services.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
              <input aria-label={`Servicio ${i + 1}: precio`} placeholder="Precio (opcional)" className={cn(inputCls, "max-w-[9rem]")} maxLength={60} value={s.price} onChange={(e) => up({ services: b.services.map((x, k) => (k === i ? { ...x, price: e.target.value } : x)) })} />
              <button type="button" aria-label={`Quitar servicio ${i + 1}`} onClick={() => up({ services: b.services.filter((_, k) => k !== i) })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-muted hover:text-red-300">
                <Trash2 size={16} />
              </button>
            </div>
            <input aria-label={`Servicio ${i + 1}: descripción`} placeholder="Descripción corta (opcional)" className={inputCls} maxLength={200} value={s.desc} onChange={(e) => up({ services: b.services.map((x, k) => (k === i ? { ...x, desc: e.target.value } : x)) })} />
          </div>
        ))}
        <button type="button" disabled={b.services.length >= LIMITS.maxServices} onClick={() => up({ services: [...b.services, { name: "", price: "", desc: "" }] })} className="btn btn-ghost min-h-[44px] w-full disabled:opacity-40">
          <Plus size={16} aria-hidden="true" /> Añadir servicio o producto
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {text("phone", "Teléfono", { type: "tel", mode: "tel", auto: "tel", max: 40, hint: "Para el botón «Llamar»" })}
        {text("whatsapp", "WhatsApp", { type: "tel", mode: "tel", max: 40, hint: "Para el botón de WhatsApp" })}
        {text("email", "Email del negocio", { type: "email", mode: "email", auto: "email", max: 160 })}
        {text("address", "Dirección", { auto: "street-address", max: 200, hint: "Si tienes local abierto al público" })}
        {text("instagram", "Instagram", { max: 120 })}
        {text("facebook", "Facebook", { max: 120 })}
        {text("domain", "Dominio (si ya tienes uno)", { hint: "Ej.: minegocio.es", max: 120 })}
      </div>
      <Field label="¿Cuál es el objetivo principal de tu web?" optional>
        {(id) => (
          <select id={id} className={inputCls} value={b.goal} onChange={(e) => up({ goal: e.target.value })}>
            <option value="">Elige uno…</option>
            {["Conseguir llamadas", "Conseguir reservas o citas", "Pedir presupuestos", "Vender productos", "Mostrar mi trabajo", "Que me encuentren en Google", "Otro"].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        )}
      </Field>

      <div>
        <p className="text-sm font-semibold">Logotipo <span className="text-xs font-normal text-muted">(opcional)</span></p>
        <input id="logo-input" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onLogo(e.target.files)} />
        <label htmlFor="logo-input" className="btn btn-ghost mt-1.5 min-h-[44px] w-full cursor-pointer">
          {b.hasLogo ? "Cambiar logotipo" : "Subir mi logotipo"}
        </label>
        {logoMsg && <p className="mt-1.5 text-xs text-muted" role="status">{logoMsg}</p>}
        {!b.hasLogo && <Toggle label="Tengo logotipo, lo enviaré después" checked={false} onChange={(v) => up({ hasLogo: v })} />}
      </div>

      <Field label="Comentarios adicionales" optional hint="Cualquier cosa que quieras que sepamos (webs que te gustan, plazos, dudas…)">
        {(id) => <textarea id={id} rows={3} maxLength={1500} className={inputCls} value={cfg.comments} onChange={(e) => set((c) => ({ ...c, comments: e.target.value }))} />}
      </Field>
    </Panel>
  );
}

// ── Revisión y envío ──────────────────────────────────────────────
const KIND_STYLE: Record<LineKind, string> = {
  definido: "bg-emerald-500/15 text-emerald-200",
  opcional: "bg-cyan-500/15 text-cyan-200",
  valorar: "bg-amber-500/15 text-amber-100",
  "no-disponible": "bg-white/10 text-muted",
};

export function Estimate({ cfg, compact = false }: { cfg: SiteConfig; compact?: boolean }) {
  const e = estimate(cfg);
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5" aria-label="Estimación orientativa">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs uppercase tracking-wider text-muted">Estimación orientativa</p>
        <p className="text-right font-display text-xl font-bold leading-tight">{e.priceLabel}</p>
      </div>
      <p className="text-xs text-muted">{e.packName} para {e.pages} páginas. Precio de referencia: no es un presupuesto cerrado ni se cobra nada; el presupuesto final se ajusta a tu proyecto tras revisar tu diseño. El alojamiento y el mantenimiento no están incluidos.</p>
      {!compact && (
        <ul className="mt-3 space-y-2">
          {e.lines.map((l, i) => (
            <li key={i} className="flex items-start justify-between gap-3 text-sm">
              <span>
                <span className={cn("mr-2 rounded-full px-2 py-0.5 text-[10.5px] font-semibold", KIND_STYLE[l.kind])}>{KIND_LABEL[l.kind]}</span>
                {l.label}
                {l.detail && <span className="block text-xs text-muted">{l.detail}</span>}
              </span>
              {l.amount !== undefined && <span className="shrink-0 font-semibold">{l.amount > 0 ? "+" : ""}{euro(l.amount)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface SubmitState {
  status: "idle" | "sending" | "done";
  error: string | null;
  reference: string | null;
}

export function ReviewStep({ cfg, store, submit, state }: { cfg: SiteConfig; store: ImageStore; submit: (c: ContactForm) => void; state: SubmitState }) {
  const [form, setForm] = useState<ContactForm>({ businessName: cfg.business.name, contactName: "", phone: cfg.business.phone || cfg.business.whatsapp, email: cfg.business.email, consent: false, website: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const t = TEMPLATES.find((x) => x.id === cfg.template);
  const pend = cfg.buttons.map((b) => ({ b, p: buttonPending(b, cfg.business) })).filter((x) => x.p);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (form.businessName.trim().length < 2) er.businessName = "Indica el nombre de tu negocio.";
    if (form.contactName.trim().length < 2) er.contactName = "Indica tu nombre.";
    const p = validatePhone(form.phone);
    if (p) er.phone = p;
    const m = validateEmail(form.email);
    if (m) er.email = m;
    if (!form.consent) er.consent = "Necesitamos tu permiso para contactarte.";
    setErrs(er);
    if (Object.keys(er).length === 0) submit(form);
  }

  if (state.status === "done") {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 size={44} className="mx-auto text-emerald-400" aria-hidden="true" />
        <h2 className="font-display text-2xl font-bold">¡Hemos recibido tu diseño!</h2>
        <p className="text-muted">Revisaremos tus decisiones (colores, secciones, botones e imágenes) y te contactaremos con el presupuesto definitivo. No se ha cobrado nada ni se ha contratado nada todavía.</p>
        {state.reference && <p className="text-xs text-muted">Referencia: {state.reference.slice(0, 8)}</p>}
      </div>
    );
  }

  const sections = enabledSections(cfg).filter((s) => s !== "header" && s !== "footer");
  const uploads = store.items.length;
  const field = (name: keyof ContactForm, label: string, extra: { type?: string; mode?: "tel" | "email" | "text"; auto?: string } = {}) => (
    <Field label={label}>
      {(id) => (
        <>
          <input id={id} className={cn(inputCls, errs[name] && "border-red-400/60")} type={extra.type ?? "text"} inputMode={extra.mode} autoComplete={extra.auto} aria-invalid={!!errs[name]} value={String(form[name])} onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))} />
          {errs[name] && <p className="mt-1 text-xs text-red-300" role="alert">{errs[name]}</p>}
        </>
      )}
    </Field>
  );

  return (
    <Panel title="Revisa y pide tu web" hint="Esto es lo que vamos a recibir. Si algo no te convence, vuelve atrás: no hay prisa.">
      <ul className="space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-sm">
        <li><span className="text-muted">Plantilla:</span> {t?.label} · {cfg.pages} páginas</li>
        <li className="flex flex-wrap items-center gap-1.5"><span className="text-muted">Colores:</span> {Object.values(cfg.theme.colors).map((h, i) => <span key={i} className="inline-block h-5 w-5 rounded-md border border-white/20" style={{ background: h }} title={h} />)}</li>
        <li><span className="text-muted">Tipografías:</span> {FONTS.find((f) => f.id === cfg.theme.fontHeading)?.label} + {FONTS.find((f) => f.id === cfg.theme.fontBody)?.label}</li>
        <li><span className="text-muted">Secciones:</span> {sections.map((s) => SECTION_DEFS[s].label).join(" → ")}</li>
        <li><span className="text-muted">Botones:</span> {cfg.buttons.map((b) => `«${b.label}»`).join(", ") || "ninguno"}</li>
        <li><span className="text-muted">Imágenes:</span> {uploads} propias · {cfg.images.length - uploads} de ejemplo</li>
        <li><span className="text-muted">Stella:</span> {cfg.wants.stella ? "Sí, la quiero" : "No"}</li>
      </ul>
      {pend.length > 0 && (
        <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          Botones pendientes de configuración: {pend.map((x) => `«${x.b.label}» (${x.p!.toLowerCase()})`).join(", ")}. Puedes completarlos en «Tu negocio» o dejarlos así y lo vemos contigo.
        </p>
      )}
      <Estimate cfg={cfg} />

      <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-4">
        <h3 className="font-display text-lg font-bold">¿A quién enviamos tu diseño?</h3>
        {field("businessName", "Nombre del negocio", { auto: "organization" })}
        {field("contactName", "Tu nombre", { auto: "name" })}
        {field("phone", "Teléfono o WhatsApp", { type: "tel", mode: "tel", auto: "tel" })}
        {field("email", "Email", { type: "email", mode: "email", auto: "email" })}
        <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
          <label>No rellenar<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} /></label>
        </div>
        <label className="flex items-start gap-2.5 text-sm leading-snug">
          <input type="checkbox" checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} className="mt-0.5 h-5 w-5 shrink-0 accent-cyan-400" aria-invalid={!!errs.consent} />
          <span>
            Acepto que LOCALIS AI use estos datos y las imágenes que subo para preparar mi presupuesto y contactarme.{" "}
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">Política de privacidad</a>
          </span>
        </label>
        {errs.consent && <p className="text-xs text-red-300" role="alert">{errs.consent}</p>}
        {state.error && <p className="rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">{state.error}</p>}
        <button type="submit" disabled={state.status === "sending"} className="btn btn-primary min-h-[60px] w-full px-8 text-lg disabled:opacity-60">
          {state.status === "sending" ? (<><Loader2 size={20} className="animate-spin" aria-hidden="true" /> Enviando tu diseño…</>) : (<><Send size={20} aria-hidden="true" /> Quiero esta web</>)}
        </button>
        <p className="text-center text-xs text-muted">Sin compromiso. No se cobra nada. Revisaremos tu diseño antes de construir nada.</p>
      </form>
    </Panel>
  );
}

export interface ContactForm {
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  consent: boolean;
  website: string;
}

