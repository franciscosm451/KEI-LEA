# Migración de KEI-LEA a Supabase

## Estado

El esquema inicial y la capa de endpoints Supabase están preparados en la rama `feature/supabase-migration`. El proyecto `Keiken Tarjeta` está activo y sus tablas de negocio estaban vacías al inspeccionarlo. No se han importado datos desde Neon.

## Componentes

- `supabase/migrations/20261211101611_initial_kei_lea_schema.sql`: esquema destino, RLS cerrado para acceso directo desde navegador y bucket privado.
- `supabase/migrations/20261211102449_kei_lea_transactional_operations.sql`: funciones transaccionales de negocio.
- `supabase/migrations/20261211102600_kei_lea_customer_balance_helpers.sql`: agregaciones de saldo/actividad en base de datos.
- `apps/tarjeta/server.ts` y `apps/caja/server.ts`: endpoints usando Supabase.
- `apps/shared/supabase-server.ts`: cliente administrativo solo servidor y verificación de token.
- `esquema_tarjeta_lealtad.sql`: esquema histórico de Neon; se conserva como referencia.

## Reglas de preservación

1. Hacer un respaldo completo de Neon y verificarlo antes de exportar.
2. Importar conservando `customers.id`, `stamp_events.id`, `rewards.id` y `files.id`.
3. Mantener códigos, movimientos, fechas, nombres históricos de premios y roles del personal.
4. Recalibrar secuencias `BIGSERIAL` después de importar.
5. Comparar conteos por tabla, saldos por cliente y últimos movimientos.
6. Mantener Neon sin cambios y disponible para rollback hasta validar el staging.

## Identidad y contraseñas

Las contraseñas actuales no se copian desde Glide. Los clientes deberán restablecerlas con Supabase Auth. Tras iniciar sesión, el backend exige correo confirmado y vincula la identidad Supabase al cliente histórico por correo normalizado mediante `account_links`. Si el correo aparece en más de una tarjeta, el proceso se detiene para revisión manual. Los IDs históricos de clientes no se reemplazan por UUIDs de Auth.

El personal se vincula por correo confirmado a `staff_members.supabase_user_id`. La autorización se basa en `staff_members.role`, nunca en `user_metadata`.

## Seguridad

RLS está activado y el acceso directo de `anon` y `authenticated` está revocado. Los endpoints Hono usan la clave privilegiada solo en servidor. Las funciones transaccionales revocan EXECUTE a `PUBLIC`, `anon` y `authenticated`, y solo conceden ejecución a `service_role`. El bucket `kei-lea-rewards` es privado.

## Pruebas obligatorias antes del corte

- Recuperación y cambio de contraseña.
- Vinculación de cuenta sin duplicar clientes ni perder saldo.
- QR: vencimiento a los 3 minutos, un solo uso y cooldown de 20 horas.
- Sellos: máximo 10 por operación.
- Canje: saldo suficiente y protección ante solicitudes concurrentes.
- Deshacer: solo el último movimiento y dentro de 30 minutos.
- Roles: personal no administrador sin acceso a gestión de premios/equipo.
- Archivos: MIME permitido, máximo 5 MB y bucket privado.
- Comparación de conteos, IDs, secuencias y saldos contra el respaldo de Neon.

## Corte y rollback

No cambiar variables de producción ni desactivar Neon hasta que staging pase todas las pruebas, se realice una exportación final consistente y exista un plan de reversión aprobado. No hacer merge a `main` sin autorización expresa.
