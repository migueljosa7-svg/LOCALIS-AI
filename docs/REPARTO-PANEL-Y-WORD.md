# Reparto con GPS propio, panel de empresa, Stella con Word y plantillas animadas

Guía de lo añadido en la rama `feat/stella-word-gps-plantillas` (1-dic-2026). Todo probado con `npm test` (unitarias) y `npm run test:e2e:reparto` (Chrome real + Supabase simulado, 34 comprobaciones).

## 0. Preparar Supabase (una vez)

1. Supabase → **SQL Editor** → New query → pega `supabase/reparto.sql` → **Run** (requiere haber ejecutado antes `supabase/stella.sql`). Es seguro repetirlo y no toca datos existentes.
2. Comprueba en Table Editor: `business_panels`, `fleet_drivers`, `fleet_deliveries`.

Variables nuevas (todas opcionales, ver `.env.example`): `PANEL_SIGNING_SECRET`, `REPARTO_GEOCODING`, `NEXT_PUBLIC_MAP_TILES_URL`, `NEXT_PUBLIC_MAP_TILES_ATTRIBUTION`.

## 1. Stella «se lo traga»: texto y Word

- **Alta en el panel** (`/admin/stella/nuevo`): cuadro «Dale la información a Stella». Pega texto (WhatsApp, email, carta de precios…) o sube un **Word (.docx)** o .txt → la ficha se rellena como **borrador**. Nada se guarda ni se activa hasta que lo revises.
- **Desde «Diseña tu web»**: si el cliente marca «Quiero Stella», puede contar su horario, preguntas frecuentes, etc. y adjuntar su Word. Al enviar el diseño, la web genera el **dossier en Word** con todo lo que ha rellenado, Stella lo lee y se crea un **borrador de negocio DESACTIVADO** en `/admin/stella`. El lead lo indica con «Stella: borrador creado → …».
- **Descargar en Word**: ficha de cada negocio (botón en su página de Stella) y dossier de cada diseño (`/api/admin/dossier?diseno=<id>`).
- **Sin clave de Anthropic** la lectura es por reglas (gratis): entiende etiquetas («Nombre:», «Horario:»…), secciones («Servicios», «Preguntas frecuentes», «Lo que no hacemos»), líneas con precio y preguntas «¿…?». **Con `ANTHROPIC_API_KEY`** el panel usa IA para textos desordenados (solo desde el panel autenticado; la web pública nunca gasta IA). Los Word antiguos `.doc` no se leen: «Guardar como» .docx.

## 2. Panel de cada empresa

- `/admin/empresas` → **Nueva empresa** (o cualquier ficha de Stella) → copia **su enlace al panel** y envíaselo. Sin usuario ni contraseña: el enlace es la llave (firmado). **Renovar enlace** anula el anterior.
- Por empresa: color de marca y módulos visibles (Reparto, Stella).
- La empresa ve: **Resumen** (pedidos de hoy, en camino, mensajes y contactos de Stella), **Reparto en directo**, **Stella** (contactos recogidos), **Mi negocio** (lo que sabe Stella).

## 3. Reparto con GPS propio (tipo «Burger King con sus propios repartidores»)

1. En su panel, la empresa añade repartidores (nombre + móvil) y les envía su enlace por WhatsApp con un clic.
2. El repartidor abre el enlace en el móvil y pulsa **Empezar**: su posición se envía cada ~8 s mientras la pantalla está abierta (se guarda SOLO la última posición, no el histórico).
3. La empresa crea pedidos (cliente, teléfono, dirección, notas) y los asigna. Ve a sus repartidores en el mapa «en directo».
4. **Enviar al cliente** abre WhatsApp con el enlace de **seguimiento**: el cliente ve el estado, el mapa y el tiempo estimado, sin ver el teléfono del repartidor ni otros pedidos.
5. El repartidor marca «Recogido, voy de camino» y «Entregado».

Límites actuales (honestos): sin optimización automática de rutas, sin cobro en la entrega, y el GPS solo funciona con la página del repartidor abierta (es una web, no una app nativa). Las direcciones se sitúan en el mapa con Nominatim/OpenStreetMap (solo se envía la dirección; `REPARTO_GEOCODING=off` lo desactiva).

**Mapas:** CARTO (el proveedor anterior) ahora exige clave y mostraba «API KEY REQUIRED». Se usa OpenStreetMap (gratis, uso moderado). Con mucho tráfico, pega la URL de un proveedor con clave en `NEXT_PUBLIC_MAP_TILES_URL` y haz Redeploy.

## 4. Plantillas premium animadas

6 plantillas nuevas (Noche dorada, Aurora digital, Boutique pastel, Urbano neón, Costa fresca, Artesano cálido) + las 8 clásicas, todas con **animación de entrada** y **fondo animado de portada** configurables en «Letras y estilo». La pantalla de inicio enseña las plantillas y permite **«Usar esta plantilla y poner mis datos»** (atajo para quien no quiere decidir mucho). Al pedir la web, el briefing técnico incluye la plantilla, los 6 colores, tipografías, la animación y el efecto de portada con instrucciones para construirlos.

## 5. Inteligencia artificial: «enchufar» Anthropic

`/admin/configuracion` muestra el estado y los pasos. Basta con `ANTHROPIC_API_KEY` en Vercel + Redeploy: se encienden el chat de Stella y la lectura con IA. Límites de gasto ya activos (`STELLA_GLOBAL_DAILY_USD`, `STELLA_GLOBAL_MONTHLY_USD`).

## 6. Un cliente te contrata el reparto con GPS: qué haces tú (lista)

**Una sola vez (ya para siempre):** Supabase → SQL Editor → ejecutar `supabase/reparto.sql`.

Con cada cliente (unos 15 minutos):
1. **Acuerda** con él el precio del piloto (no hay cobro automático).
2. `/admin/empresas` → **Nueva empresa** (nombre y ciudad). Si además quiere Stella, dale de alta desde Stella → «Dar de alta» con su Word o su texto: sale también en Empresas.
3. Elige **su color** y deja marcados los módulos que ha contratado (Reparto, Stella) → Guardar.
4. **Copia su enlace al panel** y envíaselo por WhatsApp. Es su llave: que no lo comparta. Si lo pierde o lo comparte, pulsa «Renovar enlace» y le mandas el nuevo.
5. Quédate 10 minutos con él (en persona o por videollamada): en su panel → «Reparto en directo» → añade a sus repartidores con su móvil → botón «Enviárselo por WhatsApp».
6. Cada repartidor abre su enlace en el móvil, pulsa **Empezar** y acepta «Permitir ubicación». Comprobáis juntos que aparece en el mapa «en directo».
7. Crea con él un **pedido de prueba**, asígnalo y pulsa **Enviar al cliente**: abre el enlace de seguimiento en tu móvil y mira que se ve el repartidor.
8. Listo. Su día a día: crear pedidos → asignar → «Enviar al cliente». Los repartidores: «Empezar», «Recogido» y «Entregado».

Si algo falla: el repartidor tiene que dejar la página abierta (si cierra el navegador, deja de enviar posición); y si un enlace «no es válido», se ha renovado o el repartidor se ha pausado/borrado.
