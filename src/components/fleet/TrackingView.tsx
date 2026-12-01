"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Check, MessageCircle, Phone } from "lucide-react";
import { STATUS_LABEL, fmtDistance, waLink, type DeliveryStatus } from "@/lib/fleet/model";

const FleetMap = dynamic(() => import("./FleetMap"), { ssr: false, loading: () => <div className="h-[340px] animate-pulse rounded-2xl bg-white/5" /> });

export interface TrackData {
  ok: boolean;
  business: { name: string; phone: string | null; whatsapp: string | null };
  delivery: { status: DeliveryStatus; created_at: string; picked_at: string | null; delivered_at: string | null; address: string; customer: string; dest: { lat: number; lng: number } | null };
  driver: { lat: number; lng: number; live: boolean; name: string } | null;
  eta: { minutes: number; meters: number } | null;
}

const STEPS: { id: DeliveryStatus; label: string }[] = [
  { id: "pendiente", label: "Pedido recibido" },
  { id: "asignado", label: "Preparando" },
  { id: "en_camino", label: "En camino" },
  { id: "entregado", label: "Entregado" },
];
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "");

// Seguimiento en directo para el cliente final (enlace que le envía la empresa).
export default function TrackingView({ token, initial }: { token: string; initial: TrackData }) {
  const [d, setD] = useState(initial);
  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/seguimiento?t=${encodeURIComponent(token)}`, { cache: "no-store" });
      const j = (await r.json()) as TrackData;
      if (j.ok) setD(j);
    } catch {}
  }, [token]);
  const done = d.delivery.status === "entregado" || d.delivery.status === "cancelado";
  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => !document.hidden && refresh(), 8000);
    return () => window.clearInterval(id);
  }, [refresh, done]);

  const idx = STEPS.findIndex((s) => s.id === d.delivery.status);
  return (
    <main className="mx-auto min-h-dvh max-w-lg space-y-5 px-4 py-6">
      <header>
        <p className="text-xs text-muted">Seguimiento de tu pedido</p>
        <h1 className="font-display text-2xl font-bold">{d.business.name}</h1>
      </header>

      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5" aria-live="polite">
        {d.delivery.status === "cancelado" ? (
          <p className="text-lg font-semibold">Este pedido se ha cancelado. Si tienes dudas, contacta con {d.business.name}.</p>
        ) : (
          <>
            <p className="text-sm text-muted">Hola {d.delivery.customer}, tu pedido está</p>
            <p className="font-display text-3xl font-bold text-cyan-200">{STATUS_LABEL[d.delivery.status]}</p>
            {d.delivery.status === "en_camino" && d.eta && (
              <p className="mt-1 text-sm">
                Llega en unos <strong>{d.eta.minutes} min</strong> · a {fmtDistance(d.eta.meters)}
              </p>
            )}
            {d.delivery.status === "entregado" && <p className="mt-1 text-sm">Entregado a las {hhmm(d.delivery.delivered_at)}. ¡Que lo disfrutes!</p>}
            <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="Estado del pedido">
              {STEPS.map((s, i) => (
                <li key={s.id} className="text-center">
                  <span className={"mx-auto flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold " + (i <= idx ? "border-cyan-300 bg-cyan-400 text-[#04121a]" : "border-white/20 text-muted")}>{i < idx || d.delivery.status === "entregado" ? <Check size={15} aria-hidden="true" /> : i + 1}</span>
                  <span className={"mt-1 block text-[11px] leading-tight " + (i <= idx ? "text-foreground" : "text-muted")}>{s.label}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      {!done && (d.driver || d.delivery.dest) && (
        <FleetMap
          light
          route
          height={340}
          drivers={d.driver ? [{ id: "r", name: d.driver.name, lat: d.driver.lat, lng: d.driver.lng, live: d.driver.live }] : []}
          dests={d.delivery.dest ? [{ id: "dest", label: "Tu dirección", lat: d.delivery.dest.lat, lng: d.delivery.dest.lng }] : []}
        />
      )}
      {!done && !d.driver && d.delivery.status === "en_camino" && <p className="text-sm text-muted">El repartidor va de camino; su posición aparecerá aquí en cuanto el GPS envíe señal.</p>}
      <p className="text-sm text-muted">Entrega en: {d.delivery.address}</p>

      <div className="grid grid-cols-2 gap-2">
        {d.business.phone && (
          <a href={`tel:${d.business.phone.replace(/\s/g, "")}`} className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-white/15 text-sm font-semibold">
            <Phone size={16} aria-hidden="true" /> Llamar
          </a>
        )}
        {d.business.whatsapp && (
          <a href={waLink(d.business.whatsapp, `Hola, pregunto por mi pedido (a nombre de ${d.delivery.customer}).`)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-white/15 text-sm font-semibold">
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
        )}
      </div>
      <p className="pt-4 text-center text-[11px] text-muted">Seguimiento propio de {d.business.name} · tecnología LOCALIS AI</p>
    </main>
  );
}
