-- Esquema de la tarjeta de lealtad (Manga Café & Ramen)
-- Compartido por las dos apps: Caja (administración) y Mi tarjeta (clientes).
-- Motor: PostgreSQL (Glide usa Neon/Postgres).

-- Clientes con tarjeta. El id es el id del usuario que inició sesión.
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  code TEXT NOT NULL UNIQUE,            -- código de 6 caracteres que se dicta en caja
  created_at TIMESTAMPTZ DEFAULT NOW()
);
COMMENT ON TABLE customers IS 'Clientes con tarjeta de lealtad';

-- Premios canjeables con sellos.
CREATE TABLE IF NOT EXISTS rewards (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  stamps_cost INTEGER NOT NULL CHECK (stamps_cost > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,  -- FALSE = oculto para clientes, sin borrarlo
  image_key TEXT,                        -- llave del archivo en la tabla files
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
COMMENT ON TABLE rewards IS 'Recompensas que se canjean con sellos';

-- Movimientos de la tarjeta. El saldo de un cliente es la suma de amount.
--   stamp  -> sello dado en caja (amount > 0)
--   visit  -> sello por escanear el QR de visita (amount = 1)
--   redeem -> canje de premio (amount < 0)
CREATE TABLE IF NOT EXISTS stamp_events (
  id BIGSERIAL PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  kind TEXT NOT NULL CHECK (kind IN ('stamp','redeem','visit')),
  amount INTEGER NOT NULL,
  reward_id BIGINT,
  reward_name TEXT,                      -- se guarda el nombre por si el premio se borra
  staff_id TEXT,                         -- quién dio o canjeó el movimiento
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS stamp_events_customer_idx ON stamp_events (customer_id, created_at DESC);

-- Personal con acceso a Caja. Se registra por correo; el user_id se llena en su primer ingreso.
CREATE TABLE IF NOT EXISTS staff_members (
  email TEXT PRIMARY KEY,
  user_id TEXT UNIQUE,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin','staff')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Códigos QR de visita. Duran 3 minutos y se usan una sola vez.
CREATE TABLE IF NOT EXISTS visit_codes (
  token TEXT PRIMARY KEY,
  staff_id TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_by TEXT,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Metadatos de archivos subidos (imágenes de premios). El archivo vive en el almacenamiento del proyecto.
CREATE TABLE IF NOT EXISTS files (
  id BIGSERIAL PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  owner_id TEXT,
  name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Datos iniciales (ejemplos; puedes editarlos o borrarlos desde Caja > Premios)
INSERT INTO rewards (name, description, stamps_cost)
SELECT * FROM (VALUES
  ('Bebida gratis', 'Café, té o refresco a tu elección.', 5),
  ('1 hora de lectura de manga gratis', 'Una hora en la sala de manga, sin costo.', 8),
  ('Tazón de ramen gratis', 'Un tazón de ramen de la casa.', 10)
) AS v(name, description, stamps_cost)
WHERE NOT EXISTS (SELECT 1 FROM rewards);

-- Administración inicial
INSERT INTO staff_members (email, role) VALUES ('franciscosm451@gmail.com', 'admin')
ON CONFLICT (email) DO UPDATE SET role = 'admin';
