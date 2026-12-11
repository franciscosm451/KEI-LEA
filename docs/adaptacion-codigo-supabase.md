# Adaptación de KEI-LEA a Supabase

Esta etapa prepara la capa común de Supabase sin cambiar el sistema productivo.

## Añadido en esta rama

- `@supabase/supabase-js` fijado a una versión exacta.
- Tipos TypeScript generados desde el esquema real del proyecto `Keiken Tarjeta`.
- Cliente de navegador con clave publishable y persistencia/renovación de sesión.
- Cliente administrativo de servidor y validación remota del token mediante Auth.
- `apiFetch`, que envía el access token de Supabase a los endpoints Hono.
- Acciones de autenticación: inicio con correo/contraseña, recuperación, cambio de contraseña, sesión y cierre.

## Variables de entorno

Navegador (solo valores públicos):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Servidor (secretos exclusivamente en el entorno de Hono):
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`

No colocar `SUPABASE_SECRET_KEY` en variables `VITE_*`, archivos del cliente, commits ni capturas.

## Pendiente antes de ejecutar la aplicación

El repositorio disponible es un snapshot incompleto exportado desde Glide. Faltan archivos generados por Glide, entre ellos la implementación original de `auth`, componentes UI y configuración de compilación/despliegue. Por ello, los módulos nuevos son una base de integración y no sustituyen esos archivos ausentes.

Siguiente trabajo:
1. Recuperar o reconstruir los módulos de autenticación/UI que no vienen en el repositorio.
2. Añadir middleware Hono que valide `Authorization: Bearer` en cada solicitud.
3. Reescribir los endpoints de Tarjeta y Caja para usar el cliente Supabase de servidor en lugar de Neon.
4. Resolver identidad de cliente con `account_links`, conservando `customers.id` histórico.
5. Mantener autorización de caja por `staff_members.supabase_user_id`/correo confirmado y rol; nunca usar `user_metadata` para conceder permisos.
6. Configurar las rutas de recuperación de contraseña y probar enlaces de recuperación.
7. Añadir pruebas de las reglas: QR de 3 minutos y un solo uso, una visita cada 20 horas, máximo 10 sellos por cobro, canje con saldo suficiente y deshacer en 30 minutos.

## Estado de datos y producción

No se importaron datos, no se modificó Neon, no se cambió el proyecto Supabase de producción, no se desplegó la aplicación y no se tocó `main`. Todo el trabajo está en `feature/supabase-migration`.
