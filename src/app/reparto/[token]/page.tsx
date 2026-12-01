import type { Metadata, Viewport } from "next";
import DriverApp from "@/components/fleet/DriverApp";
import { driverFromToken, driverState } from "@/lib/fleet/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reparto", robots: { index: false, follow: false }, referrer: "strict-origin" };
export const viewport: Viewport = { themeColor: "#0b0f17" };

// App web del repartidor. La llave es su enlace firmado; deja de funcionar si la empresa lo pausa o lo quita.
export default async function DriverPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await driverFromToken(token);
  if (!auth) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-6 text-amber-100">
          <h1 className="font-display text-2xl font-bold">Enlace no válido</h1>
          <p className="mt-2 text-sm">Este enlace de repartidor no existe o está pausado. Pide uno nuevo a tu empresa.</p>
        </div>
      </main>
    );
  }
  const st = await driverState(auth.business.id, auth.driver);
  return <DriverApp token={token} driverName={auth.driver.name} businessName={auth.business.name} initial={st.deliveries} />;
}
