"use client";

import type { CSSProperties } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Choice, ColorField, Panel } from "./ui";
import { contrastRatio } from "@/lib/builder/contrast";
import {
  ANIMATIONS, FONTS, HEADERS, HERO_FX, HEROES, PALETTES, TEMPLATES, applyTemplate, fontCss, paletteById,
  type Colors, type FontId, type PaletteId, type SiteConfig, type TemplateId,
} from "@/lib/builder/model";

export interface StepProps {
  cfg: SiteConfig;
  set: (fn: (c: SiteConfig) => SiteConfig) => void;
}

// Tarjeta animada de plantilla: miniatura viva con sus colores, su tipografía y su efecto de portada.
const TPL_CSS = `
.tplc{position:relative;aspect-ratio:16/10;overflow:hidden;border-radius:12px;background:var(--bg);color:var(--tx);border:1px solid rgba(255,255,255,.12)}
.tplc .tp-nav{position:relative;z-index:2;display:flex;align-items:center;gap:6px;padding:7px 9px;border-bottom:1px solid color-mix(in srgb,var(--tx) 10%,transparent)}
.tplc .tp-logo{width:12px;height:12px;border-radius:4px;background:var(--p)}
.tplc .tp-l{width:16px;height:4px;border-radius:3px;background:var(--tx);opacity:.35}
.tplc .tp-pill{margin-left:auto;width:26px;height:9px;border-radius:99px;background:var(--btn)}
.tplc .tp-hero{position:relative;display:flex;gap:8px;align-items:center;padding:10px 10px 6px;height:55%}
.tplc.h-centrada .tp-hero,.tplc.h-imagen .tp-hero{justify-content:center;text-align:center}
.tplc.h-imagen .tp-hero{background:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.55)),linear-gradient(135deg,var(--p),var(--s));color:#fff}
.tplc .tp-txt{position:relative;z-index:1;display:flex;flex-direction:column;gap:5px;flex:1;align-items:flex-start}
.tplc.h-centrada .tp-txt,.tplc.h-imagen .tp-txt{align-items:center}
.tplc .tp-title{font-size:15px;line-height:1.05;font-weight:var(--fw);letter-spacing:-.01em}
.tplc .tp-sub{width:70%;height:4px;border-radius:3px;background:currentColor;opacity:.35}
.tplc .tp-btn{width:38px;height:11px;border-radius:var(--rd);background:var(--btn);margin-top:2px}
.tplc .tp-pic{position:relative;z-index:1;width:40%;height:88%;border-radius:var(--rd);background:linear-gradient(135deg,var(--p),var(--s));opacity:.9}
.tplc .tp-cards{position:relative;z-index:1;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 10px}
.tplc .tp-cards span{height:22px;border-radius:calc(var(--rd) * .8);background:var(--card);border:1px solid color-mix(in srgb,var(--tx) 10%,transparent)}
.tplc .tp-fx{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.tplc .tp-fx i{position:absolute;display:block;border-radius:50%}
.tplc.fx-degradado .tp-fx{background:linear-gradient(120deg,color-mix(in srgb,var(--p) 30%,transparent),color-mix(in srgb,var(--s) 30%,transparent),color-mix(in srgb,var(--p) 8%,transparent));background-size:300% 300%;animation:tpGrad 8s ease infinite}
.tplc.fx-aurora .tp-fx i{width:65%;height:160%;top:-30%;filter:blur(16px);opacity:.6}
.tplc.fx-aurora .tp-fx i:nth-child(1){left:-15%;background:radial-gradient(closest-side,var(--p),transparent);animation:tpDrift 7s ease-in-out infinite alternate}
.tplc.fx-aurora .tp-fx i:nth-child(2){left:45%;background:radial-gradient(closest-side,var(--s),transparent);animation:tpDrift 9s ease-in-out infinite alternate-reverse}
.tplc.fx-orbes .tp-fx i{background:color-mix(in srgb,var(--p) 30%,transparent)}
.tplc.fx-orbes .tp-fx i:nth-child(1){width:44px;height:44px;right:8%;top:8%;animation:tpFloat 5s ease-in-out infinite}
.tplc.fx-orbes .tp-fx i:nth-child(2){width:22px;height:22px;left:6%;bottom:6%;background:color-mix(in srgb,var(--s) 35%,transparent);animation:tpFloat 6s ease-in-out infinite reverse}
.tplc.fx-orbes .tp-fx i:nth-child(3){width:12px;height:12px;left:48%;top:10%;animation:tpFloat 4s 1s ease-in-out infinite}
.tplc.fx-brillo .tp-fx{background:linear-gradient(105deg,transparent 38%,color-mix(in srgb,var(--p) 45%,transparent) 50%,transparent 62%);background-size:260% 100%;animation:tpShine 3.5s linear infinite}
.tpl-pick:hover .tplc .tp-txt>*,.tpl-pick[aria-pressed="true"] .tplc .tp-txt>*{animation:tpRise .6s cubic-bezier(.2,.7,.2,1) both}
.tpl-pick:hover .tplc .tp-txt>:nth-child(2),.tpl-pick[aria-pressed="true"] .tplc .tp-txt>:nth-child(2){animation-delay:.08s}
.tpl-pick:hover .tplc .tp-txt>:nth-child(3),.tpl-pick[aria-pressed="true"] .tplc .tp-txt>:nth-child(3){animation-delay:.16s}
.tpl-pick:hover .tplc .tp-cards span,.tpl-pick[aria-pressed="true"] .tplc .tp-cards span{animation:tpRise .55s cubic-bezier(.2,.7,.2,1) both}
.tpl-pick:hover .tplc .tp-cards span:nth-child(2),.tpl-pick[aria-pressed="true"] .tplc .tp-cards span:nth-child(2){animation-delay:.1s}
.tpl-pick:hover .tplc .tp-cards span:nth-child(3),.tpl-pick[aria-pressed="true"] .tplc .tp-cards span:nth-child(3){animation-delay:.2s}
.tpl-pick{transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}
.tpl-pick:hover{transform:translateY(-3px);box-shadow:0 16px 36px -18px rgba(34,211,238,.45)}
@keyframes tpGrad{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes tpDrift{from{transform:translate(0,0) scale(1)}to{transform:translate(14%,10%) scale(1.2)}}
@keyframes tpFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
@keyframes tpShine{from{background-position:130% 0}to{background-position:-130% 0}}
@keyframes tpRise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.tplc *,.tplc .tp-fx{animation:none!important}.tpl-pick:hover{transform:none}}
`;

const RD: Record<string, string> = { recto: "2px", suave: "6px", redondo: "12px" };
const FWT: Record<string, number> = { normal: 400, bold: 700, black: 900 };

export function TemplateStyles() {
  return <style>{TPL_CSS}</style>;
}

export function TemplateCard({ t, on, onPick, recommended = false }: { t: (typeof TEMPLATES)[number]; on: boolean; onPick: () => void; recommended?: boolean }) {
  const p = paletteById(t.palette).colors;
  const vars = { "--p": p.primary, "--s": p.secondary, "--bg": p.background, "--tx": p.text, "--card": p.card, "--btn": p.button, "--rd": RD[t.radius], "--fw": FWT[t.headingWeight] } as CSSProperties;
  return (
    <button type="button" aria-pressed={on} onClick={onPick} data-testid={`tpl-${t.id}`} className={cn("tpl-pick rounded-2xl border p-2.5 text-left", on ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25")}>
      <div className={`tplc fx-${t.heroFx} h-${t.hero}`} style={vars} aria-hidden="true">
        <div className="tp-nav">
          <span className="tp-logo" />
          <span className="tp-l" />
          <span className="tp-l" />
          <span className="tp-l" />
          <span className="tp-pill" />
        </div>
        <div className="tp-hero">
          {t.heroFx !== "ninguno" && (
            <div className="tp-fx">
              <i />
              <i />
              <i />
            </div>
          )}
          <div className="tp-txt">
            <span className="tp-title" style={{ fontFamily: fontCss(t.fontHeading) }}>
              Tu negocio
            </span>
            <span className="tp-sub" />
            <span className="tp-btn" />
          </div>
          {t.hero === "dividida" && <div className="tp-pic" />}
        </div>
        <div className="tp-cards">
          <span />
          <span />
          <span />
        </div>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-base font-semibold">
        {on && <Check size={14} className="text-cyan-300" aria-hidden="true" />} {t.label}
        {recommended && <span className="ml-auto rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-100">Recomendada</span>}
        {t.premium && !recommended && <span className="ml-auto rounded-full bg-gradient-to-r from-amber-300/25 to-fuchsia-400/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-100">Premium</span>}
      </p>
      <p className="text-sm text-muted">{t.hint}</p>
      {t.ideal && <p className="mt-0.5 text-[13px] text-cyan-200/80">Ideal para: {t.ideal}</p>}
      <p className="mt-1 text-xs text-muted">
        ✨ {ANIMATIONS.find((a) => a.id === t.animation)?.label}
        {t.heroFx !== "ninguno" && ` · ${HERO_FX.find((h) => h.id === t.heroFx)?.label}`}
      </p>
    </button>
  );
}

export function TemplateStep({ cfg, set }: StepProps) {
  const premium = TEMPLATES.filter((t) => t.premium);
  const classic = TEMPLATES.filter((t) => !t.premium);
  const pick = (id: TemplateId) => set((c) => applyTemplate(c, id));
  return (
    <Panel title="Elige una plantilla de partida" hint="Con una plantilla ya tienes colores, letras, animaciones y secciones listos. Después puedes cambiar lo que quieras… o enviarla tal cual.">
      <TemplateStyles />
      <h3 className="text-sm font-semibold">Premium animadas</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {premium.map((t) => (
          <TemplateCard key={t.id} t={t} on={cfg.template === t.id} onPick={() => pick(t.id)} />
        ))}
      </div>
      <h3 className="pt-2 text-sm font-semibold">Clásicas</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {classic.map((t) => (
          <TemplateCard key={t.id} t={t} on={cfg.template === t.id} onPick={() => pick(t.id)} />
        ))}
      </div>
    </Panel>
  );
}

const COLOR_FIELDS: { key: keyof Colors; label: string }[] = [
  { key: "primary", label: "Color principal" },
  { key: "secondary", label: "Color secundario" },
  { key: "background", label: "Fondo" },
  { key: "text", label: "Textos" },
  { key: "card", label: "Tarjetas y secciones" },
  { key: "button", label: "Botones" },
];

export function ColorsStep({ cfg, set }: StepProps) {
  const c = cfg.theme.colors;
  const low = contrastRatio(c.text, c.background) < 4.5;
  const lowCard = contrastRatio(c.text, c.card) < 4.5;
  return (
    <Panel title="Colores" hint="Elige una paleta o ajusta cada color. Verás el resultado al instante en la vista previa.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PALETTES.map((p) => {
          const on = cfg.theme.palette === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => set((s) => ({ ...s, theme: { ...s.theme, palette: p.id as PaletteId, colors: { ...p.colors } } }))}
              className={cn("min-h-[44px] rounded-xl border p-2 text-left transition-colors", on ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25")}
            >
              <span className="flex h-6 overflow-hidden rounded-md border border-white/10" aria-hidden="true">
                {[p.colors.primary, p.colors.secondary, p.colors.background, p.colors.card].map((h, i) => (
                  <span key={i} className="flex-1" style={{ background: h }} />
                ))}
              </span>
              <span className="mt-1 block text-xs font-semibold">{p.label}</span>
            </button>
          );
        })}
      </div>
      {cfg.theme.palette === "custom" && <p className="text-xs text-cyan-200">Estás usando colores personalizados.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {COLOR_FIELDS.map((f) => (
          <ColorField key={f.key} label={f.label} value={c[f.key]} onChange={(hex) => set((s) => ({ ...s, theme: { ...s.theme, palette: "custom", colors: { ...s.theme.colors, [f.key]: hex } } }))} />
        ))}
      </div>
      {(low || lowCard) && (
        <p role="status" className="flex gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          El texto se leerá con dificultad sobre {low ? "el fondo" : "las tarjetas"}. Prueba un texto más oscuro sobre fondo claro (o al revés).
        </p>
      )}
    </Panel>
  );
}

export function TypeStep({ cfg, set }: StepProps) {
  const t = cfg.theme;
  const setTheme = (patch: Partial<SiteConfig["theme"]>) => set((s) => ({ ...s, theme: { ...s.theme, ...patch } }));
  const FontPick = ({ label, value, onPick }: { label: string; value: FontId; onPick: (f: FontId) => void }) => (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {FONTS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={value === f.id}
            onClick={() => onPick(f.id)}
            className={cn("min-h-[56px] rounded-xl border px-3 py-2 text-left transition-colors", value === f.id ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25")}
          >
            <span className="block text-lg leading-tight" style={{ fontFamily: fontCss(f.id) }}>
              {f.label}
            </span>
            <span className="block text-xs text-muted">{f.sample}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <Panel title="Tipografía y estilo" hint="Cómo se escriben los títulos y los textos, y cómo es la cabecera y la portada.">
      <FontPick label="Tipografía de los títulos" value={t.fontHeading} onPick={(f) => setTheme({ fontHeading: f })} />
      <FontPick label="Tipografía de los textos" value={t.fontBody} onPick={(f) => setTheme({ fontBody: f })} />
      <Choice label="Tamaño de los títulos" value={t.headingScale} onChange={(v) => setTheme({ headingScale: v })} options={[{ id: "sm", label: "Discreto" }, { id: "md", label: "Normal" }, { id: "lg", label: "Grande" }]} />
      <Choice label="Grosor de los títulos" value={t.headingWeight} onChange={(v) => setTheme({ headingWeight: v })} options={[{ id: "normal", label: "Fino" }, { id: "bold", label: "Negrita" }, { id: "black", label: "Muy grueso" }]} />
      <Choice label="Tamaño del texto" value={t.textSize} onChange={(v) => setTheme({ textSize: v })} options={[{ id: "sm", label: "Pequeño" }, { id: "md", label: "Normal" }, { id: "lg", label: "Grande" }]} />
      <Choice label="Esquinas" value={t.radius} onChange={(v) => setTheme({ radius: v })} options={[{ id: "recto", label: "Rectas" }, { id: "suave", label: "Suaves" }, { id: "redondo", label: "Redondas" }]} />
      <Choice label="Diseño de la cabecera" cols={4} value={t.header} onChange={(v) => setTheme({ header: v })} options={HEADERS} />
      <Choice label="Diseño de la portada" value={t.hero} onChange={(v) => setTheme({ hero: v })} options={HEROES} />
      <Choice label="Animación al desplazarse" value={t.animation} onChange={(v) => setTheme({ animation: v })} options={ANIMATIONS} />
      <Choice label="Fondo animado de la portada" value={t.heroFx} onChange={(v) => setTheme({ heroFx: v })} options={HERO_FX} />
    </Panel>
  );
}
