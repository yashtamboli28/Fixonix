-- =============================================================================
-- FIXONIX: Migration 002 - Complete GPS Location & Technician Matching System
-- Safe & Idempotent: Run in Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. CUSTOMER PROFILE GPS LOCATION COLUMNS (public.profiles)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS formatted_address TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS pincode TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS landmark TEXT,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_profiles_coords
  ON public.profiles (latitude, longitude);

-- 2. CUSTOMER ADDRESSES STRUCTURED FIELDS (public.customer_addresses)
ALTER TABLE public.customer_addresses
  ADD COLUMN IF NOT EXISTS house_no TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS street TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS landmark TEXT,
  ADD COLUMN IF NOT EXISTS formatted_address TEXT,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_customer_addresses_coords
  ON public.customer_addresses (latitude, longitude);

-- 3. TECHNICIAN PROFILE & SEPARATE SHOP GPS LOCATION COLUMNS (public.technician_profiles)
ALTER TABLE public.technician_profiles
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS landmark TEXT,
  ADD COLUMN IF NOT EXISTS formatted_address TEXT,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS shop_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS shop_longitude DOUBLE PRECISION;

CREATE INDEX IF NOT EXISTS idx_tech_shop_coords
  ON public.technician_profiles (shop_latitude, shop_longitude);

-- 4. BOOKINGS SNAPSHOT LOCATION COLUMNS (public.bookings)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS booking_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS booking_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS booking_address TEXT;

UPDATE public.bookings
SET
  booking_latitude = COALESCE(booking_latitude, customer_latitude),
  booking_longitude = COALESCE(booking_longitude, customer_longitude),
  booking_address = COALESCE(booking_address, customer_address)
WHERE booking_latitude IS NULL
   OR booking_longitude IS NULL
   OR booking_address IS NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_coords
  ON public.bookings (booking_latitude, booking_longitude);

-- 5. NEARBY TECHNICIANS HAVERSINE RPC FUNCTION (Server / Client Discovery)
CREATE OR REPLACE FUNCTION public.find_nearby_technicians(
  customer_lat DOUBLE PRECISION,
  customer_lng DOUBLE PRECISION,
  filter_device_type TEXT DEFAULT NULL,
  only_available BOOLEAN DEFAULT true,
  only_within_radius BOOLEAN DEFAULT false
)
RETURNS TABLE (
  technician_id UUID,
  full_name TEXT,
  city TEXT,
  district TEXT,
  state TEXT,
  service_area TEXT,
  service_radius_km INTEGER,
  device_specialization TEXT,
  has_shop BOOLEAN,
  shop_name TEXT,
  shop_location TEXT,
  is_available BOOLEAN,
  distance_km DOUBLE PRECISION,
  within_service_radius BOOLEAN
)
LANGUAGE sql STABLE
AS $$
  SELECT
    tp.id AS technician_id,
    p.full_name,
    tp.city,
    tp.district,
    tp.state,
    tp.service_area,
    tp.service_radius_km,
    tp.device_specialization,
    tp.has_shop,
    tp.shop_name,
    tp.shop_location,
    tp.is_available,
    public.calculate_haversine_km(customer_lat, customer_lng, tp.latitude, tp.longitude) AS distance_km,
    (public.calculate_haversine_km(customer_lat, customer_lng, tp.latitude, tp.longitude) <= tp.service_radius_km) AS within_service_radius
  FROM public.technician_profiles tp
  JOIN public.profiles p ON p.id = tp.user_id
  WHERE tp.verification_status = 'approved'
    AND tp.is_active = true
    AND (NOT only_available OR tp.is_available = true)
    AND (
      filter_device_type IS NULL
      OR filter_device_type = 'all'
      OR (lower(filter_device_type) LIKE '%mobile%' AND tp.device_specialization IN ('mobile', 'both'))
      OR (lower(filter_device_type) LIKE '%laptop%' AND tp.device_specialization IN ('laptop', 'both'))
    )
    AND (
      NOT only_within_radius
      OR public.calculate_haversine_km(customer_lat, customer_lng, tp.latitude, tp.longitude) <= tp.service_radius_km
    )
  ORDER BY distance_km ASC, tp.experience_years DESC;
$$;

-- 6. REINFORCE ROW LEVEL SECURITY FOR LOCATIONS & BOOKINGS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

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
