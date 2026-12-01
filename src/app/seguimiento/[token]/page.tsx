import type { Metadata } from "next";
import TrackingView, { type TrackData } from "@/components/fleet/TrackingView";
import { trackFromToken, trackState } from "@/lib/fleet/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sigue tu pedido", robots: { index: false, follow: false }, referrer: "strict-origin" };

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await trackFromToken(token);
  if (!auth) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div role="alert" className="rounded-2xl border border-white/10 p-6">
          <h1 className="font-display text-2xl font-bold">Pedido no encontrado</h1>
          <p className="mt-2 text-sm text-muted">El enlace de seguimiento no es válido. Contacta con la tienda.</p>
        </div>
      </main>
    );
  }
  const data = (await trackState(auth.business, auth.delivery)) as TrackData;
  return <TrackingView token={token} initial={data} />;
}
