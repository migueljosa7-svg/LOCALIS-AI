import type { MetadataRoute } from "next";
import { INDEXABLE } from "@/lib/navigation";
import { SITE_URL } from "@/lib/site";

// Solo las páginas indexables. Legales, admin, alta, paneles y pruebas llevan noindex y no aparecen aquí.
// lastModified = fecha del despliegue (cada versión publicada actualiza el contenido).
const BUILT = new Date();
export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE.map((p) => ({
    url: `${SITE_URL}${p.path === "/" ? "" : p.path}`,
    lastModified: BUILT,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
