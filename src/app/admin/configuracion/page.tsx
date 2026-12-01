import type { Metadata } from "next";
import Link from "next/link";
import { readConfig } from "@/lib/stella/config";
import { aiIngestAvailable } from "@/lib/stella/ingestAi";

export const metadata: Metadata = { title: "Configuración", robots: { index: false, follow: false } };

const ROWS: { name: string; status: "real" | "demo" | "pendiente"; note: string }[] = [
  { name: "Captación de leads (formularios, WhatsApp)", status: "real", note: "Se guardan en Supabase y avisan por email con Resend." },
  { name: "Diseña tu web (configurador)", status: "real", note: "Guarda el diseño, las imágenes en almacenamiento privado y crea el lead." },
  { name: "Stella (asistente con IA)", status: "pendiente", note: "Código y protecciones probados con Anthropic simulado; falta crédito para la prueba real. En Producción debe seguir desactivada." },
  { name: "Panel de cada empresa", status: "real", note: "Enlace privado por empresa (/admin/empresas) con reparto en directo y contactos de Stella. Requiere supabase/reparto.sql." },
  { name: "Reparto con GPS propio", status: "real", note: "App web del repartidor, mapa en directo en el panel y enlace de seguimiento para el cliente. En piloto." },
  { name: "Stella lee texto y Word", status: "real", note: "Alta de negocio pegando texto o subiendo un .docx; «Diseña tu web» genera el dossier en Word y un borrador de Stella. Con clave de Anthropic, la lectura se hace con IA." },
  { name: "Plantillas premium animadas", status: "real", note: "6 plantillas nuevas con animaciones de entrada y fondos animados; las animaciones van en el briefing técnico." },
  { name: "Mapas y «Cómo llegar»", status: "real", note: "Enlaces gratuitos de Google Maps, sin clave de pago." },
];
const TONE = { real: "bg-emerald-500/15 text-emerald-200", demo: "bg-amber-500/15 text-amber-100", pendiente: "bg-white/10 text-foreground" } as const;
const LABEL = { real: "Real", demo: "Demostración", pendiente: "Pendiente de prueba real" } as const;

export default function ConfiguracionPage() {
  const ai = readConfig();
  const hasKey = aiIngestAvailable();
  return (
    <main className="space-y-8 px-4 py-8 lg:px-8">
      <header>
        <h1 className="font-display text-3xl font-bold">Configuración</h1>
        <p className="mt-1 text-sm text-muted">Qué es real y qué es demostración en el producto. Las variables y conexiones (Supabase, Resend, Anthropic) se comprueban en <Link href="/admin/entorno" className="text-cyan-300 underline">Entorno</Link>.</p>
      </header>
      <ul className="grid gap-3 md:grid-cols-2">
        {ROWS.map((r) => (
          <li key={r.name} className="rounded-2xl border border-white/10 p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">{r.name}</p>
              <span className={"shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold " + TONE[r.status]}>{LABEL[r.status]}</span>
            </div>
            <p className="mt-1 text-sm text-muted">{r.note}</p>
          </li>
        ))}
      </ul>
      <section className="space-y-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-4 text-sm" aria-labelledby="ia-h" data-testid="ia-config">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="ia-h" className="font-display text-lg font-bold">Inteligencia artificial (Anthropic · Claude)</h2>
          <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-bold " + (hasKey ? "bg-emerald-500/15 text-emerald-200" : "bg-white/10 text-foreground")}>{hasKey ? "Clave configurada" : "Sin clave: modo gratuito"}</span>
        </div>
        <p className="text-muted">Todo está preparado para «enchufar» la IA: en cuanto pegues la clave, se encienden solas estas funciones (sin tocar código).</p>
        <ul className="grid gap-2 md:grid-cols-3">
          <li className="rounded-xl border border-white/10 p-3"><strong>Chat de Stella</strong><br /><span className="text-muted">Responde en la web de cada cliente con su ficha. Sin clave: apagada.</span></li>
          <li className="rounded-xl border border-white/10 p-3"><strong>Lectura de Word y textos</strong><br /><span className="text-muted">Entiende documentos desordenados y propone preguntas frecuentes. Sin clave: lectura por reglas (gratis).</span></li>
          <li className="rounded-xl border border-white/10 p-3"><strong>Límites de gasto</strong><br /><span className="text-muted">Topes diarios y mensuales por negocio y globales ya activos.</span></li>
        </ul>
        <ol className="list-decimal space-y-1 pl-5 text-muted">
          <li>En <span className="text-foreground">platform.claude.com</span> → Settings → API keys → Create key. Pon un límite de gasto mensual bajo en Billing/Limits.</li>
          <li>Vercel → Settings → Environment Variables → <code className="text-foreground">ANTHROPIC_API_KEY</code> = la clave (Production y Preview).</li>
          <li>Opcional: <code className="text-foreground">STELLA_MODEL</code> (ahora: <code className="text-foreground">{ai.model}</code>), <code className="text-foreground">STELLA_GLOBAL_DAILY_USD</code>, <code className="text-foreground">STELLA_GLOBAL_MONTHLY_USD</code>.</li>
          <li>Deployments → ⋯ → Redeploy. Comprueba en <Link href="/admin/stella/diagnostico" className="text-cyan-300 underline">Diagnóstico de Stella</Link>.</li>
        </ol>
        <p className="text-xs text-muted">La clave nunca se escribe en el panel ni en el código: solo en Vercel. Apagado de emergencia: <code>STELLA_ENABLED=false</code> + Redeploy.</p>
      </section>
      <section className="rounded-2xl border border-white/10 p-4 text-sm text-muted">
        <h2 className="font-display text-lg font-bold text-foreground">Accesos</h2>
        <ul className="mt-2 space-y-1">
          <li><Link href="/admin/entorno" className="text-cyan-300 underline">Entorno: variables y pruebas de conexión</Link></li>
          <li><Link href="/admin/stella/diagnostico" className="text-cyan-300 underline">Diagnóstico de Stella</Link></li>
        </ul>
        <p className="mt-3">Usuario y contraseña del panel, claves y dominio se gestionan en Vercel (variables de entorno); desde aquí nunca se muestran ni se modifican.</p>
      </section>
    </main>
  );
}
