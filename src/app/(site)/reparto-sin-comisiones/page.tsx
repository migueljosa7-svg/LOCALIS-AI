import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { BreadcrumbJsonLd } from "@/components/JsonLd";
import { CtaBand, PageHeader } from "@/components/site/Blocks";
import { ROUTES } from "@/lib/navigation";
import { SITE_URL } from "@/lib/site";
import { jsonLd, pageMeta } from "@/lib/seo";

const PATH = "/reparto-sin-comisiones";

export const metadata = pageMeta({
  path: PATH,
  title: "Reparto a domicilio sin comisiones con GPS propio",
  description: "Reparto a domicilio con tus propios repartidores en Zaragoza: los ves en el mapa y tu cliente sigue su pedido en directo. Sin comisiones por pedido.",
});

const SERVICE = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Reparto a domicilio con GPS propio y sin comisiones por pedido",
  serviceType: "Software de gestión de repartos",
  provider: { "@id": `${SITE_URL}/#negocio` },
  areaServed: ["Zaragoza", "Utebo", "Cuarte de Huerva", "Zuera", "Aragón"].map((name) => ({ "@type": name === "Aragón" ? "AdministrativeArea" : "City", name })),
  url: `${SITE_URL}${PATH}`,
};

const STEPS = [
  ["Tu panel", "Creas los pedidos, los asignas y ves a tus repartidores moverse en el mapa en directo."],
  ["La app del repartidor", "Un enlace que abre en su móvil, sin instalar nada: pulsa «Empezar», ve sus entregas y marca «Entregado»."],
  ["El seguimiento para tu cliente", "Le envías por WhatsApp un enlace donde ve su pedido en el mapa y el tiempo estimado de llegada."],
];

export default function RepartoPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(SERVICE)} />
      <BreadcrumbJsonLd items={[{ name: "Reparto sin comisiones", path: PATH }]} />
      <PageHeader
        eyebrow="Reparto propio · piloto"
        title="Reparto a domicilio"
        accent="sin comisiones por pedido"
        intro="Para restaurantes, tiendas y negocios de Zaragoza que reparten con su propia gente. Organiza los pedidos, mira a tus repartidores en el mapa y deja que tu cliente siga su pedido en directo. Lo que ganas en cada pedido es tuyo."
        crumbs={[{ name: "Reparto sin comisiones" }]}
      />
      <article className="w-full pb-10">
        <div className="mx-auto w-full max-w-3xl space-y-10 px-4 text-[16px] leading-relaxed text-foreground/90 sm:px-6">
          <section aria-labelledby="como">
            <h2 id="como" className="font-display text-2xl font-bold">
              Cómo funciona
            </h2>
            <ol className="mt-4 space-y-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-400 font-bold text-[#04121a]">{i + 1}</span>
                  <span>
                    <strong className="block text-foreground">{t}</strong>
                    <span className="text-muted">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="ventajas">
            <h2 id="ventajas" className="font-display text-2xl font-bold">
              Por qué con tus propios repartidores
            </h2>
            <ul className="mt-4 space-y-2.5">
              {["Sin porcentaje por pedido: las plataformas de reparto cobran comisión por cada pedido", "Tus clientes son tuyos: hablan contigo, no con una plataforma", "Menos llamadas de «¿dónde está mi pedido?»: lo ven en el mapa", "Sin apps que instalar: todo funciona desde el navegador del móvil"].map((i) => (
                <li key={i} className="flex gap-2.5">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-cyan-300" aria-hidden="true" /> {i}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="estado">
            <h2 id="estado" className="font-display text-2xl font-bold">
              Lo que hay hoy (y lo que no)
            </h2>
            <p className="mt-3 text-muted">
              Está en <strong className="text-foreground">fase piloto</strong> con las primeras empresas: lo ponemos en marcha contigo en una mañana y el precio se ajusta a tu volumen de pedidos. Todavía no incluye optimización automática de rutas ni cobro en la entrega, y el repartidor debe tener la página abierta mientras reparte para que se vea su posición. Puedes ver la demostración en <Link href={`${ROUTES.plataforma}#gps`} className="text-cyan-300 underline">Plataforma</Link>.
            </p>
          </section>

          <section aria-labelledby="web">
            <h2 id="web" className="font-display text-2xl font-bold">
              ¿Todavía no tienes web?
            </h2>
            <p className="mt-3 text-muted">
              Te la hacemos con la carta, los pedidos por WhatsApp y el reparto integrado. Mira las <Link href={ROUTES.restaurantes} className="text-cyan-300 underline">webs para restaurantes en Zaragoza</Link> o las <Link href={ROUTES.tarifas} className="text-cyan-300 underline">tarifas</Link>.
            </p>
          </section>
        </div>
      </article>
      <CtaBand title="¿Repartes con tu propia gente?" text="Cuéntanos cuántos repartidores tienes y te lo enseñamos funcionando con tus pedidos." />
    </>
  );
}
