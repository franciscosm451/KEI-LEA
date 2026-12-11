# KEI-LEA: instalación nueva en Supabase

## Decisión de producto

La instalación comenzará con datos nuevos. No se importará información de Neon ni objetos de Cloudflare R2. La base anterior queda independiente y sin modificaciones.

Todos los clientes comienzan con tarjeta nueva, cero sellos y cero movimientos. Los premios, el personal y las imágenes se volverán a configurar/cargar desde la nueva aplicación.

## Estado del destino

El proyecto Supabase `Keiken Tarjeta` está activo. El esquema de siete tablas está aplicado, RLS está activado y las tablas de negocio están vacías. El bucket privado `kei-lea-rewards` está creado. Los asesores de seguridad, rendimiento y salud no reportaron incidencias en la última comprobación.

## Arquitectura

- `apps/tarjeta/server.ts` y `apps/caja/server.ts`: endpoints Hono sobre Supabase.
- `apps/shared/supabase-server.ts`: cliente privilegiado solo servidor y verificación de token.
- `supabase/migrations`: esquema, RLS, Storage y operaciones SQL transaccionales.
- El frontend utiliza únicamente URL y publishable key.
- `SUPABASE_SECRET_KEY` se configura solo en el backend.

## Puesta en marcha inicial

1. Configurar variables de entorno siguiendo `.env.example`.
2. Configurar Authentication → URL Configuration con los dominios de Tarjeta y Caja.
3. Habilitar Email y configurar SMTP en Supabase Auth.
4. Registrar el correo del primer administrador en `staff_members` con rol `admin`.
5. Crear/invitar el mismo correo desde Authentication → Users.
6. Iniciar sesión en Caja para que el backend vincule la cuenta al registro de personal.
7. Los clientes crean su propia cuenta desde el botón “Crear una cuenta nueva” en Tarjeta. Tras confirmar el correo e iniciar sesión, `kei_resolve_customer` crea una tarjeta nueva con identificador Auth, código aleatorio y saldo cero.
8. Desde Caja, cargar catálogo de premios, imágenes y demás personal.

Ejemplo para el primer administrador:

```sql
insert into public.staff_members (email, name, role)
values ('admin@tudominio.com', 'Administrador', 'admin')
on conflict (email) do update set name = excluded.name, role = 'admin';
```

La aplicación no debe tratar como cliente una cuenta de personal. Usa una dirección de correo distinta para cada identidad cuando una persona necesite ambos roles.

## Seguridad

- RLS está activado en todas las tablas de negocio.
- El acceso directo de anon y authenticated está revocado.
- Las funciones transaccionales solo conceden EXECUTE a service_role.
- La clave privilegiada nunca se envía al navegador.
- El bucket `kei-lea-rewards` es privado y acepta imágenes JPG, PNG, WEBP o GIF de hasta 5 MB.
- El rol del personal se lee desde `staff_members.role`, no desde user_metadata.

## Pruebas antes de publicar

- Inicio de sesión, cierre de sesión y recuperación de contraseña.
- Creación automática de tarjeta nueva para un cliente.
- Saldo inicial en cero y ausencia de movimientos históricos.
- Registro de sellos (máximo 10 por operación).
- Canje con saldo suficiente y protección ante operaciones concurrentes.
- QR de visita de un solo uso, vencimiento a 3 minutos y cooldown de 20 horas.
- Deshacer solo el último movimiento dentro de 30 minutos.
- Roles: personal no administrador sin acceso a gestión de premios/equipo.
- Carga, visualización y acceso privado a imágenes.

## Lo que no se hará

- No conectar Neon.
- No conectar Cloudflare R2.
- No ejecutar scripts de importación histórica.
- No copiar clientes, tarjetas, sellos, movimientos, premios, personal, archivos ni contraseñas anteriores.
- No modificar la base anterior.
- No hacer merge a `main` sin autorización expresa.

## Publicación

El despliegue se hará como dos servicios Node independientes, uno para Tarjeta y otro para Caja. La publicación y el cambio de dominio/producción requieren una revisión final y autorización expresa.
