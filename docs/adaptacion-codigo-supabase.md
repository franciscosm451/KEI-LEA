# Adaptación de KEI-LEA a Supabase

## Estado de esta rama

Se sustituyeron las consultas de los servidores Hono de Tarjeta y Caja para que usen Supabase en lugar de Neon. Los cambios están en `feature/supabase-migration`; no se han desplegado.

## Implementado en código

- Cliente de navegador con clave publishable y persistencia/renovación de sesión.
- Validación del bearer token con Supabase Auth y exigencia de correo confirmado.
- Cliente administrativo exclusivamente de servidor.
- `apiFetch`, que envía el access token de Supabase a los endpoints Hono.
- Tarjeta: lectura de tarjeta/saldo/movimientos, vinculación o creación de cliente por correo confirmado, registro de visitas y lectura privada de imágenes.
- Caja: búsqueda y detalle de clientes, sellos, canjes, deshacer movimiento, códigos QR, CRUD de premios, archivos y personal.
- Funciones SQL transaccionales para resolver clientes, otorgar sellos, canjear, registrar visitas, deshacer y generar QR; funciones de agregación de saldos ejecutadas en PostgreSQL.
- Bucket privado `kei-lea-rewards` utilizado por el código de Storage.

## Variables de entorno

Navegador (solo valores públicos):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Servidor (secretos exclusivamente en el entorno de Hono):
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (clave privilegiada solo servidor)

No colocar `SUPABASE_SECRET_KEY` en variables `VITE_*`, archivos del cliente, commits ni capturas.

## Operaciones transaccionales

La migración `20261211102449_kei_lea_transactional_operations.sql` agrega funciones que solo pueden ejecutar `service_role`. Las funciones revocan ejecución a `PUBLIC`, `anon` y `authenticated`. Las reglas preservadas son:
- Máximo 10 sellos por cobro.
- Una visita cada 20 horas y QR de un solo uso/3 minutos.
- Canje con saldo suficiente y bloqueo por cliente para evitar doble canje concurrente.
- Deshacer el último movimiento dentro de 30 minutos.

## Pendiente antes de producción

1. Aplicar y verificar la migración SQL en el proyecto Supabase de staging.
2. Configurar las variables de entorno en el host de Hono y en el frontend.
3. Recuperar o reconstruir los módulos UI/auth que faltan del snapshot exportado de Glide.
4. Confirmar las rutas de recuperación de contraseña, redirecciones y plantillas de correo.
5. Ejecutar build/typecheck y pruebas de integración de ambas aplicaciones.
6. Exportar Neon con respaldo verificado, importar conservando IDs y validar conteos/saldos.
7. Probar storage y autorización con cuentas reales de prueba antes del corte.

## Estado de datos y producción

No se importaron clientes, premios, movimientos, personal ni archivos. No se modificó Neon, no se desplegó la aplicación y no se tocó `main`. No hacer merge ni cambiar variables de producción hasta completar pruebas y tener aprobación expresa.
