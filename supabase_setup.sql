-- =========================================
-- Supabase setup for gastos-pwa
-- Ejecutar en: SQL Editor de tu proyecto Supabase
-- https://app.supabase.com/project/lqvbthbftbfuenqznfrg/sql
-- =========================================

-- 1. Tabla: movimientos
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  category TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabla: metas
CREATE TABLE IF NOT EXISTS goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  name TEXT NOT NULL,
  target_amount NUMERIC NOT NULL,
  current_amount NUMERIC DEFAULT 0,
  deadline DATE,
  type TEXT DEFAULT 'savings' CHECK (type IN ('savings', 'expense_limit')),
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabla: configuración
CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(device_id, key)
);

-- 4. Índices para consultas rápidas por dispositivo
CREATE INDEX IF NOT EXISTS idx_transactions_device_id ON transactions(device_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_goals_device_id ON goals(device_id);
CREATE INDEX IF NOT EXISTS idx_settings_device_id ON settings(device_id);

-- 5. Habilitar Row Level Security (RLS)
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- 6. Políticas RLS para el rol anon (MVP sin autenticación de usuarios)
--    Nota: estas políticas permiten lectura/escritura a cualquiera que tenga la anon key.
--    Para producción con varios usuarios, habilita Supabase Auth y reemplaza
--    'USING (true)' por 'USING (device_id = auth.uid()::text)' o similar.
CREATE POLICY "anon_all_transactions" ON transactions
  FOR ALL TO anon USING (true) WITH CHECK (true);

CREATE POLICY "anon_all_goals" ON goals
  FOR ALL TO anon USING (true) WITH CHECK (true);

CREATE POLICY "anon_all_settings" ON settings
  FOR ALL TO anon USING (true) WITH CHECK (true);

-- 7. Mensaje de confirmación
SELECT 'Tablas y políticas creadas correctamente' AS status;
