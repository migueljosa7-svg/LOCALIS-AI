/**
 * Datos estructurados JSON-LD (Schema.org). Solo se publica lo que es verdad y verificable:
 *  - ProfessionalService: negocio local de Zaragoza (sin valoraciones ni precios inventados).
 *  - WebSite.
 *  - FAQPage: las mismas preguntas visibles en /preguntas-frecuentes.
 *  - BreadcrumbList en las páginas interiores.
 * No se publica AggregateRating (no hay reseñas verificadas). Los precios son los de src/lib/pricing.ts, los mismos de /tarifas.
 * Sin horario de apertura hasta que el titular lo confirme (no se inventa).
 */
import { FAQS } from "@/lib/faqs";
import { CONTACT, SITE_URL } from "@/lib/site";
import { TARIFAS } from "@/lib/pricing";

const IVA = 0.21;
const AREAS: [string, "City" | "AdministrativeArea" | "Country"][] = [["Zaragoza", "City"], ["Utebo", "City"], ["Cuarte de Huerva", "City"], ["Zuera", "City"], ["Huesca", "City"], ["Teruel", "City"], ["Aragón", "AdministrativeArea"], ["España", "Country"]];
import { breadcrumbs, jsonLd } from "@/lib/seo";

const BUSINESS = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "@id": `${SITE_URL}/#negocio`,
  name: "LOCALIS AI",
  alternateName: "LOCALIS AI - Páginas Web, IA y GPS para PYMEs",
  slogan: "Páginas web, IA y GPS para PYMEs",
  description: "Diseño web para negocios, autónomos y empresas de Zaragoza y Aragón: webs profesionales con formulario de presupuesto, WhatsApp, Google Maps y SEO local.",
  url: SITE_URL,
  logo: `${SITE_URL}/google-business-assets/logo-720x720.png`,
  image: `${SITE_URL}/og-image.png`,
  telephone: CONTACT.phoneE164,
  email: CONTACT.email,
  address: { "@type": "PostalAddress", addressLocality: "Zaragoza", addressRegion: "Aragón", addressCountry: "ES" },
  // Rango real: de la Web Esencial (390 € IVA incl.) a la Web Pro (590 € + IVA = 713,90 €).
  priceRange: `${TARIFAS.esencial.price} € - ${Math.round(TARIFAS.pro.price * (1 + IVA))} €`,
  currenciesAccepted: "EUR",
  areaServed: AREAS.map(([name, type]) => ({ "@type": type, name })),
  knowsLanguage: "es-ES",
  makesOffer: [
    {
      "@type": "Offer",
      name: TARIFAS.esencial.name,
      price: TARIFAS.esencial.price,
      priceCurrency: "EUR",
      priceSpecification: { "@type": "PriceSpecification", price: TARIFAS.esencial.price, priceCurrency: "EUR", valueAddedTaxIncluded: true },
      itemOffered: { "@type": "Service", name: "Página web profesional para negocios locales (hasta 5 páginas)", url: `${SITE_URL}/tarifas` },
    },
    {
      "@type": "Offer",
      name: TARIFAS.pro.name,
      price: TARIFAS.pro.price,
      priceCurrency: "EUR",
      priceSpecification: { "@type": "PriceSpecification", price: TARIFAS.pro.price, priceCurrency: "EUR", valueAddedTaxIncluded: false },
      itemOffered: { "@type": "Service", name: "Página web profesional con más contenido y SEO local (hasta 10 páginas)", url: `${SITE_URL}/tarifas` },
    },
    { "@type": "Offer", itemOffered: { "@type": "Service", name: "Páginas web para restaurantes y bares", url: `${SITE_URL}/paginas-web-restaurantes-zaragoza` } },
    { "@type": "Offer", itemOffered: { "@type": "Service", name: "Reparto a domicilio con GPS propio y sin comisiones (piloto)", url: `${SITE_URL}/reparto-sin-comisiones` } },
    { "@type": "Offer", itemOffered: { "@type": "Service", name: "Stella, asistente con IA para la web del negocio (piloto)", url: `${SITE_URL}/plataforma#stella` } },
    { "@type": "Offer", itemOffered: { "@type": "Service", name: "Mantenimiento de páginas web" } },
  ],
};

const WEBSITE = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#web`,
  url: SITE_URL,
  name: "LOCALIS AI",
  inLanguage: "es-ES",
  publisher: { "@id": `${SITE_URL}/#negocio` },
};

const FAQ_PAGE = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })),
};

/** Negocio + sitio web (portada y contacto). */
export default function JsonLd() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(BUSINESS)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(WEBSITE)} />
    </>
  );
}

export function FaqJsonLd() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(FAQ_PAGE)} />;
}

export function BreadcrumbJsonLd({ items }: { items: { name: string; path: string }[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(breadcrumbs(items))} />;
}
