# Tarjeta de lealtad: Manga Café & Ramen

Dos apps que comparten una base de datos:

- **apps/tarjeta**: "Mi tarjeta", para clientes. Sellos, QR de visita, premios e inicio de sesión con correo.
- **apps/caja**: "Caja", para el personal y la administración. Da sellos, canjea premios, muestra el QR de visita, administra premios, clientes y equipo.

## Dónde cambiar cada cosa

| Qué | Dónde |
|---|---|
| Colores, sombras, radios | `apps/*/theme.css` (variables `--color-*`) |
| Color de acento (bermellón) | Ajustes del proyecto en Glide (`accent_color`, actualmente `#b7282e`) |
| Nombre del local y eslogan | `apps/tarjeta/client/pages/HomePage.tsx` (encabezado, textos del japonés) |
| Textos de Caja | `apps/caja/client/pages/HomePage.tsx` |
| Reglas de sellos y visitas | `apps/*/server.ts` (visita cada 20 horas, QR de 3 minutos, máximo 10 sellos por cobro) |
| Imágenes de premios | Subidas desde Caja > Premios (se guardan en el almacenamiento, no en el código) |
| Logo | Hoy no hay un campo para logo; se agrega como imagen en el encabezado de `tarjeta` |
| Esquema de la base de datos | `esquema_tarjeta_lealtad.sql` |

## Dependencias

- `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `hono`, `@neondatabase/serverless`: base de la app.
- `jsqr`: lee el QR con la cámara del teléfono.
- `qrcode`: genera el QR en Caja.

## Lo que no está en este zip

- `apps/*/auth.d.ts`, `client/auth.ts` y los componentes de interfaz (Button, Input, Dialog, etc.): los genera Glide y no se pueden copiar sin su proyecto.
- Las conexiones: la base de datos, el almacenamiento de imágenes (BUCKET) y el inicio de sesión. En otra plataforma hay que volver a conectarlas.
- Los archivos de Glide para publicar y los accesos de cada app.
