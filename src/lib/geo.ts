export interface CityCoordinates {
  city: string;
  state: string;
  pincodePrefix: string;
  latitude: number;
  longitude: number;
}

export interface StructuredGpsLocation {
  latitude: number | null;
  longitude: number | null;
  houseNumber: string;
  street: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  country: string;
  landmark: string;
  formattedAddress: string;
  locationUpdatedAt?: string | null;
}

export type GpsDetectionErrorCode =
  | 'unsupported'
  | 'offline'
  | 'permission_denied'
  | 'position_unavailable'
  | 'timeout'
  | 'geocode_failed'
  | 'unknown';

export class GpsDetectionError extends Error {
  code: GpsDetectionErrorCode;
  latitude?: number;
  longitude?: number;

  constructor(
    code: GpsDetectionErrorCode,
    message: string,
    coords?: { latitude: number; longitude: number }
  ) {
    super(message);
    this.name = 'GpsDetectionError';
    this.code = code;
    this.latitude = coords?.latitude;
    this.longitude = coords?.longitude;
  }
}

export const INDIAN_CITY_COORDINATES: CityCoordinates[] = [
  { city: 'Bengaluru', state: 'Karnataka', pincodePrefix: '560', latitude: 12.9716, longitude: 77.5946 },
  { city: 'Bangalore', state: 'Karnataka', pincodePrefix: '560', latitude: 12.9716, longitude: 77.5946 },
  { city: 'Mumbai', state: 'Maharashtra', pincodePrefix: '400', latitude: 19.076, longitude: 72.8777 },
  { city: 'Pune', state: 'Maharashtra', pincodePrefix: '411', latitude: 18.5204, longitude: 73.8567 },
  { city: 'New Delhi', state: 'Delhi', pincodePrefix: '110', latitude: 28.6139, longitude: 77.209 },
  { city: 'Delhi', state: 'Delhi', pincodePrefix: '110', latitude: 28.6139, longitude: 77.209 },
  { city: 'Noida', state: 'Uttar Pradesh', pincodePrefix: '201', latitude: 28.5355, longitude: 77.391 },
  { city: 'Gurugram', state: 'Haryana', pincodePrefix: '122', latitude: 28.4595, longitude: 77.0266 },
  { city: 'Hyderabad', state: 'Telangana', pincodePrefix: '500', latitude: 17.385, longitude: 78.4867 },
  { city: 'Chennai', state: 'Tamil Nadu', pincodePrefix: '600', latitude: 13.0827, longitude: 80.2707 },
  { city: 'Kolkata', state: 'West Bengal', pincodePrefix: '700', latitude: 22.5726, longitude: 88.3639 },
  { city: 'Ahmedabad', state: 'Gujarat', pincodePrefix: '380', latitude: 23.0225, longitude: 72.5714 },
  { city: 'Jaipur', state: 'Rajasthan', pincodePrefix: '302', latitude: 26.9124, longitude: 75.7873 },
  { city: 'Lucknow', state: 'Uttar Pradesh', pincodePrefix: '226', latitude: 26.8467, longitude: 80.9462 },
  { city: 'Kochi', state: 'Kerala', pincodePrefix: '682', latitude: 9.9312, longitude: 76.2673 },
  { city: 'Indore', state: 'Madhya Pradesh', pincodePrefix: '452', latitude: 22.7196, longitude: 75.8577 },
  { city: 'Chandigarh', state: 'Chandigarh', pincodePrefix: '160', latitude: 30.7333, longitude: 76.7794 },
];

export const LOCALITY_OVERRIDES: Record<string, { lat: number; lng: number }> = {
  koramangala: { lat: 12.9352, lng: 77.6245 },
  indiranagar: { lat: 12.9784, lng: 77.6408 },
  'hsr layout': { lat: 12.9121, lng: 77.6446 },
  jayanagar: { lat: 12.925, lng: 77.5938 },
  whitefield: { lat: 12.9698, lng: 77.75 },
  andheri: { lat: 19.1197, lng: 72.8464 },
  bandra: { lat: 19.0596, lng: 72.8295 },
  powai: { lat: 19.1176, lng: 72.906 },
  kothrud: { lat: 18.5074, lng: 73.8077 },
  baner: { lat: 18.559, lng: 73.7868 },
  hinjewadi: { lat: 18.5913, lng: 73.7389 },
  adyar: { lat: 13.0012, lng: 80.2565 },
  velachery: { lat: 12.9815, lng: 80.218 },
  madhapur: { lat: 17.4486, lng: 78.3908 },
  gachibowli: { lat: 17.4401, lng: 78.3489 },
  'lajpat nagar': { lat: 28.5677, lng: 77.2433 },
  saket: { lat: 28.5246, lng: 77.2066 },
  navrangpura: { lat: 23.0365, lng: 72.5611 },
  'salt lake': { lat: 22.5867, lng: 88.4171 },
};

/**
 * Calculates great-circle distance in kilometres between two points using the Haversine formula.
 */
export function calculateHaversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Resolves fallback coordinates from locality, city, or Indian pincode when browser GPS is unavailable.
 */
export function estimateCoordinatesFromAddress(
  locality: string,
  city: string,
  pincode: string
): { latitude: number; longitude: number } {
  const cleanLocality = locality.trim().toLowerCase();
  for (const [key, coords] of Object.entries(LOCALITY_OVERRIDES)) {
    if (cleanLocality.includes(key)) {
      return { latitude: coords.lat, longitude: coords.lng };
    }
  }

  const cleanCity = city.trim().toLowerCase();
  const matchedCity = INDIAN_CITY_COORDINATES.find(
    (item) => item.city.toLowerCase() === cleanCity || cleanCity.includes(item.city.toLowerCase())
  );
  if (matchedCity) {
    return { latitude: matchedCity.latitude, longitude: matchedCity.longitude };
  }

  const pinPrefix = pincode.trim().slice(0, 3);
  const matchedPin = INDIAN_CITY_COORDINATES.find((item) => item.pincodePrefix === pinPrefix);
  if (matchedPin) {
    return { latitude: matchedPin.latitude, longitude: matchedPin.longitude };
  }

  // Default Bengaluru center if unrecognized
  return { latitude: 12.9716, longitude: 77.5946 };
}

export function normalizeIndianPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+91') && digits.length === 13) {
    return digits;
  }
  const justNumbers = rawPhone.replace(/\D/g, '');
  if (justNumbers.length === 10) {
    return `+91${justNumbers}`;
  }
  if (justNumbers.length === 12 && justNumbers.startsWith('91')) {
    return `+${justNumbers}`;
  }
  return digits.startsWith('+') ? digits : `+${justNumbers}`;
}

export function buildFormattedAddress(parts: {
  houseNumber?: string;
  street?: string;
  locality?: string;
  district?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  landmark?: string;
}): string {
  const cityDistrict =
    parts.district?.trim() &&
    parts.city?.trim() &&
    parts.district.trim().toLowerCase() !== parts.city.trim().toLowerCase()
      ? `${parts.city.trim()}, ${parts.district.trim()}`
      : parts.city?.trim() || parts.district?.trim() || '';

  const statePin =
    parts.state?.trim() && parts.pincode?.trim()
      ? `${parts.state.trim()} - ${parts.pincode.trim()}`
      : parts.state?.trim() || parts.pincode?.trim() || '';

  const list = [
    parts.houseNumber?.trim() ? parts.houseNumber.trim() : '',
    parts.street?.trim() || '',
    parts.locality?.trim() || '',
    cityDistrict,
    statePin,
    parts.country?.trim() || '',
  ].filter(Boolean);

  const joined = list.join(', ');
  if (parts.landmark?.trim()) {
    return joined ? `${joined} (Landmark: ${parts.landmark.trim()})` : parts.landmark.trim();
  }
  return joined;
}

export function detectHighAccuracyGps(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reject(
        new GpsDetectionError(
          'offline',
          'No internet connection detected. You can reconnect and retry GPS detection, or enter your address manually below.'
        )
      );
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(
        new GpsDetectionError(
          'unsupported',
          'Your browser does not support GPS geolocation. Please enter your complete address manually below.'
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = Number(position.coords.latitude.toFixed(6));
        const longitude = Number(position.coords.longitude.toFixed(6));
        resolve({ latitude, longitude });
      },
      (geoError) => {
        if (geoError.code === 1) {
          reject(
            new GpsDetectionError(
              'permission_denied',
              'Location permission was denied. Enable Location access in your browser site settings and click Refresh Location, or enter your address manually below.'
            )
          );
          return;
        }
        if (geoError.code === 2) {
          reject(
            new GpsDetectionError(
              'position_unavailable',
              'GPS signal is currently unavailable on your device. Try again near a window or enter your address manually below.'
            )
          );
          return;
        }
        if (geoError.code === 3) {
          reject(
            new GpsDetectionError(
              'timeout',
              'GPS detection timed out before a fix was acquired. Please retry or enter your address manually below.'
            )
          );
          return;
        }
        reject(
          new GpsDetectionError(
            'unknown',
            'Unable to access device GPS right now. Please enter your address manually below.'
          )
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  });
}

export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<StructuredGpsLocation> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new GpsDetectionError(
      'offline',
      'GPS coordinates captured, but reverse geocoding requires an internet connection. Please complete your address manually below.',
      { latitude, longitude }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(
      `/api/location/reverse?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new GpsDetectionError(
        'geocode_failed',
        data?.error ||
          'GPS coordinates detected, but we could not convert them into a street address automatically. Please verify or fill in the address fields below.',
        { latitude, longitude }
      );
    }

    return {
      latitude,
      longitude,
      houseNumber: String(data.houseNumber || ''),
      street: String(data.street || ''),
      locality: String(data.locality || ''),
      city: String(data.city || ''),
      district: String(data.district || ''),
      state: String(data.state || ''),
      pincode: String(data.pincode || ''),
      country: String(data.country || 'India'),
      landmark: String(data.landmark || ''),
      formattedAddress: String(data.formattedAddress || ''),
    };
  } catch (err: any) {
    if (err instanceof GpsDetectionError) {
      throw err;
    }
    throw new GpsDetectionError(
      'geocode_failed',
      'GPS coordinates detected, but reverse geocoding timed out or failed. Please enter or adjust your address manually below.',
      { latitude, longitude }
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function detectAndReverseGeocode(): Promise<StructuredGpsLocation> {
  const coords = await detectHighAccuracyGps();
  return await reverseGeocodeCoordinates(coords.latitude, coords.longitude);
}
