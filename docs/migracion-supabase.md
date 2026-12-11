# Migración de KEI-LEA a Supabase

## Estado

Esta rama prepara el esquema y el procedimiento. **No contiene datos de clientes, no se conecta a Neon y no ejecuta una migración.** El proyecto Supabase de staging todavía debe crearse y configurarse.

## Archivos

- `supabase/migrations/20261211000000_initial_schema.sql`: esquema de destino, RLS cerrado para acceso directo desde navegador y bucket privado de imágenes.
- `esquema_tarjeta_lealtad.sql`: esquema histórico de Neon; no se reemplaza.

## Reglas para preservar los datos

1. Hacer un respaldo completo de Neon y verificarlo antes de exportar.
2. Importar a Supabase conservando los valores de `customers.id`, `stamp_events.id`, `rewards.id` y `files.id`.
3. Mantener intactos códigos de cliente, movimientos, fechas, nombres históricos de premios y roles del personal.
4. Recalibrar las secuencias `BIGSERIAL` después de importar.
5. Comparar conteos por tabla, saldos por cliente y los últimos movimientos antes de aceptar el staging.
6. Mantener Neon sin cambios y disponible para rollback hasta completar la validación.

## Identidad y restablecimiento de contraseña

Las contraseñas actuales no se copian desde Glide. Los clientes establecerán una contraseña nueva mediante el flujo de recuperación de Supabase Auth.

- No crear una cuenta nueva de cliente basada únicamente en el correo escrito en un formulario.
- Tras iniciar sesión, exigir correo confirmado y vincular la identidad Supabase al cliente histórico por correo normalizado, usando una operación de servidor.
- Guardar la relación en `public.account_links`; no sustituir `customers.id` por el UUID de Supabase.
- Si hay correos duplicados, vacíos o ambiguos, detener el vínculo y resolverlo manualmente con verificación de titularidad.
- Para el personal, vincular `staff_members.supabase_user_id` únicamente después de verificar que el correo autenticado coincide con el correo autorizado de la fila.
- Nunca enviar `SUPABASE_SERVICE_ROLE_KEY` al navegador.

## Seguridad

El SQL activa RLS y revoca acceso directo de `anon` y `authenticated`. La aplicación debe pasar por la API Hono, que verifica el JWT de Supabase en cada petición y comprueba el rol del personal en el servidor. El rol de administrador nunca debe depender de datos enviados por el cliente.

El bucket `kei-lea-rewards` es privado. La API de servidor debe autorizar la lectura/subida y generar URLs firmadas cuando corresponda.

## Bloqueo actual antes de implementar la app

El repositorio es un snapshot parcial: faltan los módulos de autenticación de Glide (`apps/*/auth.d.ts`, `client/auth.ts`) y varios componentes UI importados por las pantallas. Por eso todavía no es seguro reemplazar imports de autenticación ni afirmar que la aplicación puede compilarse/publicarse tal como está. Hace falta recuperar esos archivos desde el proyecto Glide o reconstruirlos antes de completar la integración.

## Pruebas obligatorias en staging

- Recuperación de contraseña y confirmación de correo.
- Vinculación de cuenta sin duplicar cliente ni perder saldo.
- Visita: QR de 3 minutos, un solo uso y límite de 20 horas por cliente.
- Sellos: máximo 10 por operación.
- Canje: saldo suficiente y operación atómica para evitar doble canje concurrente.
- Deshacer movimiento: solo dentro de 30 minutos.
- Roles: personal no puede administrar premios, clientes ni equipo.
- Archivos: tipo MIME permitido, máximo 5 MB, bucket privado.
- Comparación de conteos, saldos e IDs contra el respaldo de Neon.

## Corte a producción

No cambiar variables de producción ni desactivar Neon hasta que staging pase todas las pruebas, se haya realizado una exportación final consistente y exista un plan de reversión aprobado.
