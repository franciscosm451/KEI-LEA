# KEI-LEA · Tarjeta y Caja

KEI-LEA contiene dos aplicaciones React que comparten una API Hono y una base PostgreSQL en Supabase:

- **Tarjeta** (apps/tarjeta): cuenta del cliente, saldo, movimientos, premios y escáner QR de visita.
- **Caja** (apps/caja): registro de sellos, canjes, clientes, códigos QR, premios y equipo.

## Stack
- React + Vite + Tailwind CSS
- Hono sobre Node.js
- Supabase Auth, Postgres y Storage
- React Query para datos de la interfaz

Neon ya no se usa en los endpoints de la rama de migración.

## Configuración local
1. Instala Node.js 22 o superior.
2. Copia .env.example a .env.
3. Completa las variables:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

SUPABASE_SECRET_KEY es solo para el backend. Nunca debe llevar el prefijo VITE_.

## Desarrollo
```bash
npm install
npm run dev:tarjeta
npm run dev:caja
```
Tarjeta se abre en http://localhost:5173 y Caja en http://localhost:5174. Las API se ejecutan en 8787 y 8788.

## Compilar y ejecutar
```bash
npm run build:tarjeta
npm run start:tarjeta
npm run build:caja
npm run start:caja
```
Cada servidor entrega su frontend compilado y sus rutas /app-api/* desde el mismo origen. Configura cada aplicación como un servicio Node independiente.

## Autenticación
- El acceso usa Supabase Auth con correo y contraseña.
- El menú permite iniciar sesión, solicitar restablecimiento y cerrar sesión.
- Los correos deben estar confirmados.
- En Supabase Auth, agrega los dominios reales de Tarjeta y Caja a las URLs de redirección permitidas.
- Los clientes históricos se vinculan por correo confirmado mediante account_links; si coincide con varias tarjetas, se detiene el vínculo.
- El personal se autoriza mediante staff_members.role, no por metadatos editables del usuario.

## Migraciones SQL
Las migraciones están en supabase/migrations. El esquema usa RLS y revoca el acceso directo de anon y authenticated; Hono utiliza la clave privilegiada solo en servidor. Sellos, canjes, QR y deshacer movimiento usan funciones SQL transaccionales.

## Datos históricos y corte
**Todavía no se han importado datos desde Neon.** Antes de la migración real:
1. Obtener y verificar un respaldo de Neon.
2. Exportar clientes, premios, movimientos, personal, códigos y metadatos de archivos.
3. Migrar objetos del bucket R2 (files/<key>) al bucket privado kei-lea-rewards.
4. Importar conservando IDs, códigos y fechas; ajustar secuencias.
5. Comparar conteos y saldos por cliente.
6. Probar login, recuperación, roles, QR, canjes, archivos y rollback.
7. Cambiar producción solo después de aprobar las pruebas.

El repositorio no contiene credenciales de Neon ni del bucket R2. No guardes esas claves en GitHub; deben configurarse como secretos del entorno de migración.

## Rama de trabajo
Los cambios viven en feature/supabase-migration. No se hace merge a main automáticamente.
## Migración de datos Neon → Supabase

La herramienta scripts/migrate-neon-to-supabase.ts primero exporta un respaldo JSON local y verifica que el destino esté vacío. Sin --apply solo hace una simulación; nunca escribe en Neon. Para aplicar requiere además las credenciales R2 si existen archivos:

```env
NEON_DATABASE_URL=postgresql://...
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET_NAME=...
```

```bash
npm run migrate:historical
npm run migrate:historical -- --apply
```

El script guarda el respaldo en migration-backups/ (excluido de Git), copia los objetos R2 files/<key> al bucket privado, y llama una función SQL transaccional que conserva IDs y fechas. Verifica conteos y saldos. Se detiene si el destino no está vacío o si el respaldo supera 4 MB; no importa usuarios ni contraseñas. El comando --apply solo debe ejecutarse después de verificar el archivo de respaldo y contar con autorización para el corte.
### Provisionar cuentas de Auth para que los clientes restablezcan contraseña

Después de importar y verificar las tarjetas, el script de provisionamiento crea cuentas Supabase Auth con contraseñas aleatorias que no se guardan ni se envían. No manda correos automáticamente. Las personas usan “Olvidé mi contraseña” en la app para recibir su enlace:

```bash
npm run provision:auth
npm run provision:auth -- --apply
```

Los correos asociados a varias tarjetas se excluyen y se reportan para resolverlos manualmente antes de vincular historial. Configura primero el proveedor de correo y las URLs de redirección de Supabase Auth.
