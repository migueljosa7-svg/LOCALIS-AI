import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { BreadcrumbJsonLd } from "@/components/JsonLd";
import { CtaBand, PageHeader } from "@/components/site/Blocks";
import { ROUTES } from "@/lib/navigation";
import { TARIFAS } from "@/lib/pricing";
import { SITE_URL } from "@/lib/site";
import { jsonLd, pageMeta } from "@/lib/seo";

const PATH = "/paginas-web-restaurantes-zaragoza";

export const metadata = pageMeta({
  path: PATH,
  title: "Páginas web para restaurantes y bares en Zaragoza",
  description: `Webs para restaurantes y bares de Zaragoza: carta, fotos, horario, mapa y reservas por WhatsApp o teléfono. Desde ${TARIFAS.esencial.price} € IVA incluido.`,
});

const SERVICE = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Páginas web para restaurantes, bares y cafeterías en Zaragoza",
  serviceType: "Diseño web para hostelería",
  provider: { "@id": `${SITE_URL}/#negocio` },
  areaServed: ["Zaragoza", "Utebo", "Cuarte de Huerva", "Zuera", "Aragón"].map((name) => ({ "@type": name === "Aragón" ? "AdministrativeArea" : "City", name })),
  url: `${SITE_URL}${PATH}`,
  offers: { "@type": "Offer", price: TARIFAS.esencial.price, priceCurrency: "EUR", description: `${TARIFAS.esencial.name}, IVA incluido` },
};

const INCLUDES = [
  "Tu carta o menú del día en la web, fácil de cambiar",
  "Fotos de tus platos y de tu local",
  "Horario, dirección y botón «Cómo llegar» con Google Maps",
  "Botones para reservar por WhatsApp o llamar con un toque",
  "Diseño pensado para el móvil (así te buscan tus clientes)",
  "Textos y datos preparados para aparecer en búsquedas de Zaragoza",
];

export default function RestaurantesPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(SERVICE)} />
      <BreadcrumbJsonLd items={[{ name: "Webs para restaurantes en Zaragoza", path: PATH }]} />
      <PageHeader
        eyebrow="Hostelería · Zaragoza"
        title="Páginas web para restaurantes"
        accent="y bares de Zaragoza"
        intro="Una web clara donde tus clientes ven la carta, las fotos y el horario, y te reservan por WhatsApp o por teléfono con un toque. Sin comisiones por reserva y con presupuesto por escrito."
        crumbs={[{ name: "Webs para restaurantes en Zaragoza" }]}
      />
      <article className="w-full pb-10">
        <div className="mx-auto w-full max-w-3xl space-y-10 px-4 text-[16px] leading-relaxed text-foreground/90 sm:px-6">
          <section aria-labelledby="incluye">
            <h2 id="incluye" className="font-display text-2xl font-bold">
              Qué tendrá la web de tu restaurante
            </h2>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {INCLUDES.map((i) => (
                <li key={i} className="flex gap-2.5">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-cyan-300" aria-hidden="true" /> {i}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="precio">
            <h2 id="precio" className="font-display text-2xl font-bold">
              Cuánto cuesta
            </h2>
            <p className="mt-3 text-muted">
              La <strong className="text-foreground">{TARIFAS.esencial.name}</strong> cuesta {TARIFAS.esencial.price} € con el IVA incluido (hasta {TARIFAS.esencial.pages} páginas y el dominio del primer año). Si tienes una carta grande o varios locales, la <strong className="text-foreground">{TARIFAS.pro.name}</strong> parte de {TARIFAS.pro.price} € + IVA. Todo se confirma con un presupuesto por escrito antes de empezar: mira las <Link href={ROUTES.tarifas} className="text-cyan-300 underline">tarifas</Link>.
            </p>
          </section>

          <section aria-labelledby="estilos">
            <h2 id="estilos" className="font-display text-2xl font-bold">
              Elige el estilo y mira cómo queda
            </h2>
            <p className="mt-3 text-muted">
              En <Link href={ROUTES.disena} className="text-cyan-300 underline">Diseña tu web</Link> eliges «Restaurante o bar» y ves al instante cómo quedaría con estilos como «Noche dorada» o «Artesano cálido». Pones tus datos y nos lo envías: te llamamos con el presupuesto.
            </p>
          </section>

          <section aria-labelledby="reparto">
            <h2 id="reparto" className="font-display text-2xl font-bold">
              ¿Repartes a domicilio con tu propia gente?
            </h2>
            <p className="mt-3 text-muted">
              Si llevas los pedidos con tus repartidores, puedes verlos en un mapa y enviar a tu cliente un enlace para que siga su pedido, sin pagar comisiones a plataformas. Está en fase piloto: te lo explicamos en <Link href={ROUTES.reparto} className="text-cyan-300 underline">reparto a domicilio sin comisiones</Link>.
            </p>
          </section>

          <p className="text-sm text-muted">Nadie puede garantizar una posición concreta en Google: depende de la competencia y del tiempo. Nos ocupamos de que la base técnica y los datos de tu negocio estén bien hechos.</p>
        </div>
      </article>
      <CtaBand title="¿Hablamos de la web de tu restaurante?" text="Diseña tu web en unos minutos o escríbenos: te respondemos con un presupuesto por escrito." />
    </>
  );
}
