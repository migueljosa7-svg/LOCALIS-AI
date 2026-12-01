"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TILE_ATTRIBUTION, TILE_URL, TILES_ARE_DEFAULT } from "@/lib/mapTiles";

export interface MapDriver {
  id: string;
  name: string;
  lat: number;
  lng: number;
  live: boolean;
}
export interface MapDest {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

const ZARAGOZA: [number, number] = [41.6488, -0.8891];

const driverIcon = (name: string, live: boolean, color: string) =>
  L.divIcon({
    className: "",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="position:relative;width:34px;height:34px">${live ? `<span style="position:absolute;inset:0;border-radius:50%;background:${color};opacity:.35;animation:fleetPulse 1.8s ease-out infinite"></span>` : ""}<span style="position:absolute;inset:5px;border-radius:50%;background:${live ? color : "#64748b"};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;color:#0b0f17;font:800 11px system-ui">${name.slice(0, 1).toUpperCase()}</span></div>`,
  });
const destIcon = L.divIcon({
  className: "",
  iconSize: [26, 26],
  iconAnchor: [13, 26],
  html: '<div style="font-size:24px;line-height:26px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))">📍</div>',
});

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 15), { animate: true });
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

export default function FleetMap({ drivers, dests = [], height = 380, color = "#22d3ee", light = false, route = false }: { drivers: MapDriver[]; dests?: MapDest[]; height?: number; color?: string; light?: boolean; route?: boolean }) {
  const points = useMemo<[number, number][]>(() => [...drivers.map((d) => [d.lat, d.lng] as [number, number]), ...dests.map((d) => [d.lat, d.lng] as [number, number])], [drivers, dests]);
  return (
    <div className={"overflow-hidden rounded-2xl border border-white/10" + (!light && TILES_ARE_DEFAULT ? " map-dark" : "")} style={{ height }}>
      <style>{"@keyframes fleetPulse{from{transform:scale(.6);opacity:.6}to{transform:scale(1.8);opacity:0}}"}</style>
      <MapContainer center={points[0] ?? ZARAGOZA} zoom={13} scrollWheelZoom style={{ height: "100%", width: "100%" }}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
        {route && drivers[0] && dests[0] && <Polyline positions={[[drivers[0].lat, drivers[0].lng], [dests[0].lat, dests[0].lng]]} pathOptions={{ color, weight: 4, opacity: 0.7, dashArray: "8 10" }} />}
        {dests.map((d) => (
          <Marker key={d.id} position={[d.lat, d.lng]} icon={destIcon}>
            <Tooltip>{d.label}</Tooltip>
          </Marker>
        ))}
        {drivers.map((d) => (
          <Marker key={d.id} position={[d.lat, d.lng]} icon={driverIcon(d.name, d.live, color)}>
            <Tooltip>
              {d.name}
              {d.live ? " · en directo" : " · última posición"}
            </Tooltip>
          </Marker>
        ))}
        <Fit points={points} />
      </MapContainer>
    </div>
  );
}
