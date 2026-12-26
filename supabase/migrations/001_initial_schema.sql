-- =============================================================================
-- FIXONIX: Local Electronics Repair Technician Marketplace
-- Complete Idempotent PostgreSQL / Supabase Schema, Trigger, View & RLS Policies
-- Paste and run this entire script once in Supabase Dashboard -> SQL Editor.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid TEXT UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT UNIQUE,
  email TEXT,
  gender TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'technician', 'admin')),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON public.profiles(phone);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- 2. CUSTOMER ADDRESSES TABLE
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  house_no TEXT DEFAULT '',
  full_address TEXT,
  locality TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '',
  pincode TEXT NOT NULL CHECK (pincode ~ '^[0-9]{6}$'),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Upgrade existing installations safely
ALTER TABLE public.customer_addresses
  ADD COLUMN IF NOT EXISTS house_no TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON public.customer_addresses(customer_id);

-- 3. TECHNICIAN PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.technician_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  experience_years INTEGER NOT NULL DEFAULT 1 CHECK (experience_years >= 0),
  professional_description TEXT NOT NULL DEFAULT '',
  skills TEXT NOT NULL DEFAULT '',
  device_specialization TEXT NOT NULL DEFAULT 'both' CHECK (device_specialization IN ('mobile', 'laptop', 'both')),
  has_shop BOOLEAN NOT NULL DEFAULT false,
  shop_name TEXT,
  shop_address TEXT,
  shop_location TEXT,
  shop_contact TEXT,
  service_mode TEXT NOT NULL DEFAULT 'both',
  full_address TEXT,
  service_area TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  service_radius_km INTEGER NOT NULL DEFAULT 10 CHECK (service_radius_km BETWEEN 1 AND 100),
  profile_image TEXT,
  break_time TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tech_verification ON public.technician_profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_tech_city ON public.technician_profiles(city);
CREATE INDEX IF NOT EXISTS idx_tech_coords ON public.technician_profiles(latitude, longitude);

-- 4. TECHNICIAN SERVICES TABLE
CREATE TABLE IF NOT EXISTS public.technician_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id UUID NOT NULL REFERENCES public.technician_profiles(id) ON DELETE CASCADE,
  device_type TEXT NOT NULL,
  repair_category TEXT NOT NULL,
  supported_brands TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_tech_services_tech ON public.technician_services(technician_id);

-- 5. TECHNICIAN AVAILABILITY TABLE
CREATE TABLE IF NOT EXISTS public.technician_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id UUID NOT NULL REFERENCES public.technician_profiles(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL,
  start_time TEXT NOT NULL DEFAULT '09:30',
  end_time TEXT NOT NULL DEFAULT '19:30',
  is_available BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_tech_avail_tech ON public.technician_availability(technician_id);

-- 6. SERVICE CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_type TEXT NOT NULL,
  category_name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_service_categories_device_name
  ON public.service_categories(device_type, category_name);

-- 7. BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES public.technician_profiles(id) ON DELETE CASCADE,
  device_type TEXT NOT NULL,
  device_brand TEXT NOT NULL,
  device_model TEXT,
  repair_problem TEXT NOT NULL,
  problem_description TEXT NOT NULL,
  problem_photo TEXT,
  customer_address TEXT NOT NULL,
  customer_latitude DOUBLE PRECISION,
  customer_longitude DOUBLE PRECISION,
  preferred_date TEXT NOT NULL,
  preferred_time TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Pay Technician Directly',
  booking_status TEXT NOT NULL DEFAULT 'Pending' CHECK (booking_status IN ('Pending', 'Accepted', 'Rejected', 'In Progress', 'Completed', 'Cancelled')),
  customer_rating INTEGER CHECK (customer_rating BETWEEN 1 AND 5),
  customer_review TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_technician ON public.bookings(technician_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(booking_status);

-- 8. SAVED TECHNICIANS TABLE
CREATE TABLE IF NOT EXISTS public.saved_technicians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES public.technician_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_saved_tech_customer UNIQUE (customer_id, technician_id)
);

-- =============================================================================
-- HAVERSINE DISTANCE POSTGRESQL FUNCTION
-- =============================================================================
CREATE OR REPLACE FUNCTION public.calculate_haversine_km(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
) RETURNS DOUBLE PRECISION
LANGUAGE sql IMMUTABLE
AS $$
  SELECT ROUND(
    (
      6371 * 2 * ASIN(
        SQRT(
          POWER(SIN(RADIANS(lat2 - lat1) / 2), 2) +
          COS(RADIANS(lat1)) * COS(RADIANS(lat2)) *
          POWER(SIN(RADIANS(lon2 - lon1) / 2), 2)
        )
      )
    )::numeric,
    1
  )::double precision;
$$;

-- =============================================================================
-- AUTO-CREATE PROFILE ON SUPABASE AUTH SIGNUP (EMAIL OR PHONE)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_role TEXT;
  resolved_name TEXT;
  resolved_phone TEXT;
BEGIN
  IF lower(COALESCE(NEW.email, '')) = 'ytamboli943@gmail.com' THEN
    resolved_role := 'admin';
  ELSIF COALESCE(NEW.raw_user_meta_data->>'role', '') = 'technician' THEN
    resolved_role := 'technician';
  ELSE
    resolved_role := 'customer';
  END IF;

  resolved_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'FIXONIX User'
  );

  resolved_phone := NULLIF(
    trim(COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone', '')),
    ''
  );

  INSERT INTO public.profiles (id, full_name, phone, email, role)
  VALUES (
    NEW.id,
    resolved_name,
    resolved_phone,
    NULLIF(trim(COALESCE(NEW.email, '')), ''),
    resolved_role
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- ADMIN VIEW: PENDING TECHNICIAN REQUESTS (Visible in Supabase Table Editor)
-- =============================================================================
CREATE OR REPLACE VIEW public.pending_technician_requests AS
SELECT
  tp.id AS technician_profile_id,
  tp.user_id,
  p.full_name,
  p.phone,
  p.email,
  tp.city,
  tp.state,
  tp.pincode,
  tp.service_area,
  tp.experience_years,
  tp.device_specialization,
  tp.has_shop,
  tp.shop_name,
  tp.shop_address,
  tp.skills,
  tp.service_radius_km,
  tp.verification_status,
  tp.is_available,
  tp.created_at
FROM public.technician_profiles tp
JOIN public.profiles p ON p.id = tp.user_id
WHERE tp.verification_status = 'pending'
ORDER BY tp.created_at DESC;

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES (Idempotent)
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_technicians ENABLE ROW LEVEL SECURITY;

-- Helper function to check admin role securely
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Profiles
DROP POLICY IF EXISTS "Users view own profile or admin views all" ON public.profiles;
CREATE POLICY "Users view own profile or admin views all"
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users insert own non-admin profile" ON public.profiles;
CREATE POLICY "Users insert own non-admin profile"
  ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid() AND role IN ('customer', 'technician'));

DROP POLICY IF EXISTS "Users update own non-role fields" ON public.profiles;
CREATE POLICY "Users update own non-role fields"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role IN ('customer', 'technician'));

-- Customer Addresses
DROP POLICY IF EXISTS "Customers manage own addresses" ON public.customer_addresses;
CREATE POLICY "Customers manage own addresses"
  ON public.customer_addresses FOR ALL
  USING (customer_id = auth.uid() OR public.is_admin())
  WITH CHECK (customer_id = auth.uid() OR public.is_admin());

-- Technician Profiles
DROP POLICY IF EXISTS "Public discovery of approved technicians" ON public.technician_profiles;
CREATE POLICY "Public discovery of approved technicians"
  ON public.technician_profiles FOR SELECT
  USING (
    (verification_status = 'approved' AND is_active = true)
    OR user_id = auth.uid()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Technicians insert own pending profile" ON public.technician_profiles;
CREATE POLICY "Technicians insert own pending profile"
  ON public.technician_profiles FOR INSERT
  WITH CHECK (user_id = auth.uid() AND verification_status = 'pending');

DROP POLICY IF EXISTS "Technicians update own profile without self-approval" ON public.technician_profiles;
CREATE POLICY "Technicians update own profile without self-approval"
  ON public.technician_profiles FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND verification_status = (SELECT tp.verification_status FROM public.technician_profiles tp WHERE tp.id = id)
    )
  );

-- Service Categories
DROP POLICY IF EXISTS "Public read service categories" ON public.service_categories;
CREATE POLICY "Public read service categories"
  ON public.service_categories FOR SELECT
  USING (is_active = true OR public.is_admin());

-- Technician Services
DROP POLICY IF EXISTS "Public read technician services" ON public.technician_services;
CREATE POLICY "Public read technician services"
  ON public.technician_services FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Technicians manage own services" ON public.technician_services;
CREATE POLICY "Technicians manage own services"
  ON public.technician_services FOR ALL
  USING (
    technician_id IN (SELECT id FROM public.technician_profiles WHERE user_id = auth.uid())
    OR public.is_admin()
  )
  WITH CHECK (
    technician_id IN (SELECT id FROM public.technician_profiles WHERE user_id = auth.uid())
    OR public.is_admin()
  );

-- Technician Availability
DROP POLICY IF EXISTS "Public read technician availability" ON public.technician_availability;
CREATE POLICY "Public read technician availability"
  ON public.technician_availability FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Technicians manage own availability" ON public.technician_availability;
CREATE POLICY "Technicians manage own availability"
  ON public.technician_availability FOR ALL
  USING (
    technician_id IN (SELECT id FROM public.technician_profiles WHERE user_id = auth.uid())
    OR public.is_admin()
  )
  WITH CHECK (
    technician_id IN (SELECT id FROM public.technician_profiles WHERE user_id = auth.uid())
    OR public.is_admin()
  );

-- Bookings
DROP POLICY IF EXISTS "Customers and assigned technicians read bookings" ON public.bookings;
CREATE POLICY "Customers and assigned technicians read bookings"
  ON public.bookings FOR SELECT
  USING (
    customer_id = auth.uid()
    OR technician_id IN (SELECT id FROM public.technician_profiles WHERE user_id = auth.uid())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Customers create own bookings" ON public.bookings;
CREATE POLICY "Customers create own bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (customer_id = auth.uid());

DROP POLICY IF EXISTS "Customers or assigned technicians update bookings" ON public.bookings;
CREATE POLICY "Customers or assigned technicians update bookings"
  ON public.bookings FOR UPDATE
  USING (
    customer_id = auth.uid()
    OR technician_id IN (SELECT id FROM public.technician_profiles WHERE user_id = auth.uid())
    OR public.is_admin()
  );

-- Saved Technicians
DROP POLICY IF EXISTS "Customers manage saved technicians" ON public.saved_technicians;
CREATE POLICY "Customers manage saved technicians"
  ON public.saved_technicians FOR ALL
  USING (customer_id = auth.uid())
  WITH CHECK (customer_id = auth.uid());

-- =============================================================================
-- SEED SERVICE CATEGORIES (Mobile & Laptop)
-- =============================================================================
INSERT INTO public.service_categories (device_type, category_name, description, is_active) VALUES
  ('Mobile Phone', 'Screen damage', 'Cracked glass, dead touch, OLED or LCD display replacement.', true),
  ('Mobile Phone', 'Battery replacement', 'Fast drain, swelling, or charging cycle degradation replacement.', true),
  ('Mobile Phone', 'Charging port issue', 'Loose USB-C/Lightning port, slow charging, or IC repair.', true),
  ('Mobile Phone', 'Speaker or microphone issue', 'Distorted sound, low earpiece volume, or mic failure.', true),
  ('Mobile Phone', 'Software problem', 'Bootloop, OS update failure, flashing, or virus removal.', true),
  ('Mobile Phone', 'Phone not turning on', 'Motherboard power diagnostics and dead-device recovery.', true),
  ('Mobile Phone', 'Camera issue', 'Blurry focus, cracked lens, or front/rear sensor replacement.', true),
  ('Mobile Phone', 'Other', 'Custom mobile hardware or diagnostic request.', true),
  ('Laptop', 'Display problem', 'Flickering LCD, dead pixels, broken hinge, or backlight repair.', true),
  ('Laptop', 'Battery problem', 'Swollen battery, poor backup, or power adapter detection fault.', true),
  ('Laptop', 'Keyboard problem', 'Unresponsive keys, liquid spill keyboard swap, or trackpad repair.', true),
  ('Laptop', 'Charging issue', 'DC jack repair, USB-C PD charging fault, or motherboard rail fix.', true),
  ('Laptop', 'Hardware damage', 'Body shell, hinge, cooling fan, RAM, or SSD upgrade/replacement.', true),
  ('Laptop', 'Software or operating system problem', 'Windows/macOS/Linux reinstall, driver errors, or malware cleanup.', true),
  ('Laptop', 'Performance issue', 'Overheating thermal repasting, SSD migration, or slow boot tune-up.', true),
  ('Laptop', 'Other', 'Custom laptop or desktop hardware/diagnostic request.', true)
ON CONFLICT (device_type, category_name) DO NOTHING;

-- =============================================================================
-- MANUAL ADMIN COMMANDS (Run individually when needed in SQL Editor)
-- =============================================================================
-- 1) View all pending technician applications:
--    SELECT * FROM public.pending_technician_requests;
--
-- 2) Approve a technician request manually:
--    UPDATE public.technician_profiles
--    SET verification_status = 'approved', is_active = true, updated_at = now()
--    WHERE id = '<technician_profile_id>';
--
-- 3) Reject a technician request manually:
--    UPDATE public.technician_profiles
--    SET verification_status = 'rejected', updated_at = now()
--    WHERE id = '<technician_profile_id>';
--
-- 4) Promote an existing user to admin (auto-done for ytamboli943@gmail.com):
--    UPDATE public.profiles SET role = 'admin' WHERE lower(email) = 'ytamboli943@gmail.com';
