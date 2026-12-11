# KEI-LEA · Tarjeta y Caja

KEI-LEA contiene dos aplicaciones React que comparten una API Hono y una base PostgreSQL nueva en Supabase:

- **Tarjeta** (apps/tarjeta): cuenta del cliente, saldo, movimientos, premios y escáner QR de visita.
- **Caja** (apps/caja): registro de sellos, canjes, clientes, códigos QR, premios y equipo.

## Instalación nueva

Esta rama está preparada para iniciar KEI-LEA desde cero en Supabase. No se conecta a Neon ni a Cloudflare R2 y no importa datos históricos.

- Clientes: cada cuenta nueva crea una tarjeta vacía al abrir Tarjeta por primera vez.
- Sellos y movimientos: comienzan en cero.
- Premios: se configuran nuevamente desde Caja.
- Personal: se registra nuevamente en Supabase y se asignan roles.
- Imágenes: se cargan desde Caja directamente al bucket privado de Supabase Storage.

La base anterior permanece independiente y no se modifica. No se transfieren clientes, saldos, sellos, movimientos, premios, personal ni imágenes.

## Stack
- React + Vite + Tailwind CSS
- Hono sobre Node.js
- Supabase Auth, Postgres y Storage
- React Query para datos de la interfaz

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

SUPABASE_SECRET_KEY es solo para el backend. Nunca debe llevar el prefijo VITE_ ni incluirse en el navegador o GitHub.

## Preparación inicial de Supabase

1. Aplica las migraciones de `supabase/migrations` en orden (el proyecto Keiken Tarjeta ya tiene el esquema aplicado).
2. En Authentication → URL Configuration, configura los dominios finales de Tarjeta y Caja en Site URL y Redirect URLs.
3. En Authentication → Providers, habilita Email.
4. Configura SMTP antes de invitar usuarios o solicitar recuperación de contraseña.
5. Crea el primer administrador:
   - En SQL Editor, registra primero su correo en `public.staff_members` con rol `admin` y nombre.
   - En Authentication → Users, crea/invita ese mismo correo.
   - El administrador inicia sesión en Caja; el backend vincula su cuenta con el registro de personal.
6. Desde Caja, el administrador agrega el resto del equipo y configura los premios.

Ejemplo para registrar el primer administrador (cambia el correo y nombre):

```sql
insert into public.staff_members (email, name, role)
values ('admin@tudominio.com', 'Administrador', 'admin')
on conflict (email) do update set name = excluded.name, role = 'admin';
```

Los clientes pueden crear su cuenta desde el botón “Crear una cuenta nueva” en Tarjeta. Si Supabase exige confirmar el correo, deben abrir el enlace recibido y después iniciar sesión. Al entrar por primera vez se crea automáticamente su tarjeta nueva con saldo cero. No se debe reutilizar una cuenta del personal como cuenta de cliente.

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

## Autenticación y privacidad
- El acceso usa Supabase Auth con correo y contraseña.
- En Tarjeta, el menú permite crear cuenta, iniciar sesión, solicitar restablecimiento y cerrar sesión. En Caja, el personal inicia sesión con una cuenta previamente invitada por el administrador.
- Los correos deben estar confirmados.
- Los clientes crean una tarjeta nueva al entrar por primera vez; no se vincula historial anterior.
- El personal se autoriza mediante `staff_members.role`, no por metadatos editables del usuario.
- RLS está activado y el acceso directo de anon y authenticated está revocado; Hono usa la clave privilegiada solo en servidor.
- El bucket `kei-lea-rewards` es privado. Las imágenes se suben desde Caja.

## Verificación
```bash
npm run typecheck
npm run build:tarjeta
npm run build:caja
```

Prueba login, recuperación de contraseña, creación de tarjeta nueva, asignación de sellos, canje, QR de visita, roles y carga/visualización de imágenes antes de publicar.

## Rama de trabajo
Los cambios viven en `feature/supabase-migration`. No se hace merge a `main` automáticamente.
