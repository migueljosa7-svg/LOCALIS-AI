"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin, Navigation, Phone, Play, Square } from "lucide-react";
import { STATUS_LABEL, mapsDirections, type Delivery } from "@/lib/fleet/model";

// App del repartidor (web, sin instalar nada): comparte su posición GPS mientras trabaja y marca sus entregas.
export default function DriverApp({ token, driverName, businessName, initial }: { token: string; driverName: string; businessName: string; initial: Delivery[] }) {
  const [deliveries, setDeliveries] = useState<Delivery[]>(initial);
  const [sharing, setSharing] = useState(false);
  const [gps, setGps] = useState<{ acc: number; at: number } | null>(null);
  const [error, setError] = useState("");
  const watchRef = useRef<number | null>(null);
  const lastSent = useRef(0);
  const wakeRef = useRef<{ release: () => Promise<void> } | null>(null);

  const post = useCallback((payload: Record<string, unknown>) => fetch("/api/reparto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, ...payload }), keepalive: true }), [token]);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/reparto?t=${encodeURIComponent(token)}`, { cache: "no-store" });
      const j = (await r.json()) as { ok: boolean; deliveries?: Delivery[]; error?: string };
      if (j.ok && j.deliveries) setDeliveries(j.deliveries);
      else if (j.error) setError(j.error);
    } catch {}
  }, [token]);

  useEffect(() => {
    const id = window.setInterval(() => !document.hidden && refresh(), 15000);
    return () => window.clearInterval(id);
  }, [refresh]);

  function start() {
    setError("");
    if (!("geolocation" in navigator)) return setError("Este móvil no permite usar el GPS desde el navegador.");
    watchRef.current = navigator.geolocation.watchPosition(
      (p) => {
        setGps({ acc: Math.round(p.coords.accuracy), at: Date.now() });
        const now = Date.now();
        if (now - lastSent.current < 8000) return; // una posición cada ~8 s es suficiente y ahorra batería
        lastSent.current = now;
        post({ action: "pos", lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed }).catch(() => {});
      },
      (e) => setError(e.code === 1 ? "Has denegado el permiso de ubicación. Actívalo en los ajustes del navegador para esta web." : "No se pudo obtener la ubicación. Comprueba que el GPS está encendido."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    setSharing(true);
    // Mantener la pantalla encendida mientras reparte (si el móvil lo permite).
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((w) => (wakeRef.current = w)).catch(() => {});
  }
  function stop() {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    setSharing(false);
    wakeRef.current?.release().catch(() => {});
    post({ action: "stop" }).catch(() => {});
  }
  useEffect(() => () => void (watchRef.current !== null && navigator.geolocation.clearWatch(watchRef.current)), []);

  async function setStatus(id: string, status: "en_camino" | "entregado") {
    try {
      const r = await post({ action: "estado", id, status });
      const j = (await r.json()) as { ok: boolean; deliveries?: Delivery[]; error?: string };
      if (j.deliveries) setDeliveries(j.deliveries);
      if (!r.ok) setError(j.error ?? "No se pudo actualizar.");
    } catch {
      setError("Sin conexión.");
    }
  }

  return (
    <main className="mx-auto min-h-dvh max-w-md space-y-4 bg-background px-4 py-6 text-foreground">
      <header>
        <p className="text-xs text-muted">{businessName} · reparto</p>
        <h1 className="font-display text-2xl font-bold">Hola, {driverName.split(" ")[0]}</h1>
      </header>

      <section className={"rounded-3xl border p-5 text-center " + (sharing ? "border-emerald-400/40 bg-emerald-500/10" : "border-white/10 bg-white/[0.03]")}>
        <p className="text-sm text-muted">{sharing ? "Estás compartiendo tu ubicación con la tienda" : "Pulsa Empezar cuando salgas a repartir"}</p>
        {sharing ? (
          <button type="button" onClick={stop} className="mt-4 inline-flex min-h-[64px] w-full items-center justify-center gap-2 rounded-2xl bg-red-500/20 text-lg font-bold text-red-100">
            <Square size={20} aria-hidden="true" /> Terminar
          </button>
        ) : (
          <button type="button" onClick={start} className="mt-4 inline-flex min-h-[64px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-lg font-bold text-[#04130b]" data-testid="empezar">
            <Play size={20} aria-hidden="true" /> Empezar
          </button>
        )}
        {gps && sharing && <p className="mt-2 text-xs text-emerald-100/80">GPS activo · precisión ±{gps.acc} m</p>}
        {error && (
          <p role="alert" className="mt-3 text-sm text-amber-100">
            {error}
          </p>
        )}
        <p className="mt-3 text-[11px] text-muted">Solo se comparte tu posición mientras esté pulsado «Empezar». Deja esta pantalla abierta.</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">Tus entregas ({deliveries.length})</h2>
        {deliveries.length === 0 && <p className="rounded-2xl border border-white/10 p-4 text-sm text-muted">No tienes entregas asignadas ahora mismo.</p>}
        {deliveries.map((d) => (
          <article key={d.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">{STATUS_LABEL[d.status]}</p>
            <p className="mt-1 text-lg font-semibold">{d.customer_name}</p>
            <p className="mt-1 flex gap-1.5 text-sm">
              <MapPin size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {d.address}
            </p>
            {d.notes && <p className="mt-1 text-sm text-muted">{d.notes}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={mapsDirections(d.address, d.dest_lat != null && d.dest_lng != null ? { lat: d.dest_lat, lng: d.dest_lng } : null)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-white/15 text-sm font-semibold">
                <Navigation size={16} aria-hidden="true" /> Cómo llegar
              </a>
              {d.customer_phone ? (
                <a href={`tel:${d.customer_phone.replace(/\s/g, "")}`} className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-white/15 text-sm font-semibold">
                  <Phone size={16} aria-hidden="true" /> Llamar
                </a>
              ) : (
                <span />
              )}
              {d.status === "asignado" && (
                <button type="button" onClick={() => setStatus(d.id, "en_camino")} className="col-span-2 min-h-[52px] rounded-xl bg-cyan-400 font-bold text-[#04121a]">
                  Recogido, voy de camino
                </button>
              )}
              {d.status === "en_camino" && (
                <button type="button" onClick={() => setStatus(d.id, "entregado")} className="col-span-2 min-h-[52px] rounded-xl bg-emerald-500 font-bold text-[#04130b]">
                  Entregado
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
