import type { Metadata } from "next";
import { headers } from "next/headers";
import CompanyPanel, { type PanelContact } from "@/components/fleet/CompanyPanel";
import { listLeadsBySource } from "@/lib/db";
import { originOf, panelFromToken, panelState } from "@/lib/fleet/auth";
import { monthUsage } from "@/lib/stella/store";
import { microToUsd } from "@/lib/stella/cost";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Panel de tu empresa", robots: { index: false, follow: false }, referrer: "strict-origin" };

// Panel de cada empresa (Stella + reparto con GPS propio). Sin usuario ni contraseña: la llave es el enlace
// firmado que LOCALIS entrega a la empresa (se puede anular y regenerar desde /admin/empresas).
export default async function PanelPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await panelFromToken(token);
  if (!auth) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-6 text-amber-100">
          <h1 className="font-display text-2xl font-bold">Enlace no válido</h1>
          <p className="mt-2 text-sm">Este enlace al panel no existe o se ha renovado. Pide el enlace actual a LOCALIS AI.</p>
        </div>
      </main>
    );
  }
  const { business, panel } = auth;
  const origin = originOf({ headers: await headers() });
  const [state, usage, leads] = await Promise.all([panelState(business.id, origin), monthUsage(business.id), listLeadsBySource(`stella:${business.id}`, 30)]);
  const rows = usage.ok ? usage.data : [];
  const contacts: PanelContact[] = leads.ok ? leads.data.map((l) => ({ id: l.id, name: l.contact_name, phone: l.phone, email: l.email, date: l.created_at, details: l.details })) : [];
  return (
    <CompanyPanel
      token={token}
      color={panel.brand_color}
      modules={panel.modules}
      initial={state}
      stats={{ messages: rows.reduce((a, r) => a + r.messages, 0), contacts: rows.reduce((a, r) => a + r.contacts, 0), costUsd: microToUsd(rows.reduce((a, r) => a + Number(r.cost_micro), 0)) }}
      contacts={contacts}
      business={{ id: business.id, name: business.name, sector: business.sector, area: business.area, about: business.about, hours: business.hours ?? null, phone: business.phone ?? null, whatsapp: business.whatsapp, services: business.services.map((s) => ({ name: s.name, price: s.price })), faqs: business.faqs.length, stellaActive: business.active }}
    />
  );
}
