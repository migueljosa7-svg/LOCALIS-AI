// Dossier de empresa a partir de lo que el cliente rellena en «Diseña tu web». Es el Word que se le pasa a
// Stella para que tenga un boceto del negocio desde el primer día. Funciones puras.
import { SECTORS, type SiteConfig } from "./model";
import type { DossierData } from "@/lib/stella/ingest";
import type { StellaBusiness } from "@/lib/stella/ficha";

export function designDossier(cfg: SiteConfig, opts: { contactEmail?: string; reference?: string } = {}): DossierData {
  const b = cfg.business;
  const notes = [
    opts.reference ? `Diseño ${opts.reference.slice(0, 8)} enviado desde «Diseña tu web».` : "Creado desde «Diseña tu web».",
    b.goal ? `Objetivo de su web: ${b.goal}.` : "",
    b.instagram || b.facebook ? `Redes: ${[b.instagram && `Instagram ${b.instagram}`, b.facebook && `Facebook ${b.facebook}`].filter(Boolean).join(" · ")}.` : "",
    cfg.comments ? `Comentarios del cliente: ${cfg.comments}` : "",
  ].filter(Boolean);
  return {
    name: b.name,
    sector: SECTORS.find((s) => s.id === b.sector)?.label ?? "",
    area: b.city,
    address: b.address,
    phone: b.phone,
    whatsapp: b.whatsapp,
    email: b.email || opts.contactEmail,
    web: b.domain,
    about: b.description,
    tagline: b.tagline,
    services: b.services.map((s) => ({ name: s.name, price: s.price, detail: s.desc })),
    extraInfo: cfg.wants.stellaInfo,
    internalNotes: notes,
    source: "Generado automáticamente por LOCALIS AI a partir de «Diseña tu web»",
  };
}

export function businessDossier(b: StellaBusiness): DossierData {
  return {
    name: b.name,
    sector: b.sector,
    area: b.area,
    phone: b.phone,
    whatsapp: b.whatsapp,
    email: b.notifyEmail,
    web: b.domains.join(", "),
    hours: b.hours,
    about: b.about,
    services: b.services,
    faqs: b.faqs,
    notAvailable: b.notAvailable,
    greeting: b.greeting,
    internalNotes: b.notes ? [b.notes] : [],
    source: `Ficha de Stella exportada desde el panel de LOCALIS AI (${b.id})`,
  };
}
