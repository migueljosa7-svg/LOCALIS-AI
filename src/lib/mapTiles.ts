// Teselas del mapa (Leaflet). Por defecto OpenStreetMap: gratis, sin clave, con atribución obligatoria y para uso
// moderado (perfecto para el piloto). Cuando haya mucho tráfico, basta con pegar en Vercel la URL de un proveedor con
// clave (MapTiler, Stadia, CARTO…): NEXT_PUBLIC_MAP_TILES_URL y NEXT_PUBLIC_MAP_TILES_ATTRIBUTION, y Redeploy.
// Nota: OpenStreetMap exige que el navegador envíe la cabecera Referer (por eso las páginas con mapa usan «strict-origin»).
export const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILES_URL?.trim() || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = process.env.NEXT_PUBLIC_MAP_TILES_ATTRIBUTION?.trim() || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
/** Con el proveedor por defecto (claro) el modo oscuro se consigue con un filtro CSS (.map-dark en globals.css). */
export const TILES_ARE_DEFAULT = !process.env.NEXT_PUBLIC_MAP_TILES_URL?.trim();
