import {
  ALL_INDIAN_LAPTOP_BRANDS,
  ALL_INDIAN_MOBILE_BRANDS,
  REPAIR_TIME_SLOTS,
} from '../data/indianDevices';

export type UserRole = 'customer' | 'technician' | 'admin';

export type BookingStatus =
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export interface UserProfile {
  id: string;
  firebaseUid?: string | null;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  gender?: string | null;
  role: UserRole;
  isDemo: boolean;
  latitude?: number | null;
  longitude?: number | null;
  formattedAddress?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  landmark?: string | null;
  locationUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddress {
  id: string;
  customerId: string;
  houseNo?: string | null;
  street?: string | null;
  fullAddress?: string | null;
  formattedAddress?: string | null;
  locality: string;
  district?: string | null;
  city: string;
  state: string;
  pincode: string;
  country?: string | null;
  landmark?: string | null;
  latitude: number | null;
  longitude: number | null;
  locationUpdatedAt?: string | null;
  isDefault: boolean;
  createdAt: string;
}

export interface TechnicianServiceItem {
  id: string;
  technicianId: string;
  deviceType: string;
  repairCategory: string;
  supportedBrands: string;
}

export interface TechnicianAvailabilityItem {
  id: string;
  technicianId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
}

export interface OwnTechnicianProfile {
  id: string;
  userId: string;
  experienceYears: number;
  professionalDescription: string;
  skills: string;
  deviceSpecialization: 'mobile' | 'laptop' | 'both' | string;
  hasShop: boolean;
  shopName?: string | null;
  shopAddress?: string | null;
  shopLocation?: string | null;
  shopContact?: string | null;
  shopLatitude?: number | null;
  shopLongitude?: number | null;
  serviceMode: string;
  fullAddress?: string | null;
  formattedAddress?: string | null;
  serviceArea: string;
  district?: string | null;
  city: string;
  state: string;
  pincode: string;
  country?: string | null;
  landmark?: string | null;
  latitude: number;
  longitude: number;
  locationUpdatedAt?: string | null;
  serviceRadiusKm: number;
  profileImage?: string | null;
  breakTime?: string | null;
  verificationStatus: 'pending' | 'approved' | 'rejected' | string;
  isAvailable: boolean;
  isActive: boolean;
  isDemo: boolean;
  services: TechnicianServiceItem[];
  availability: TechnicianAvailabilityItem[];
}

export interface PublicTechnician {
  id: string;
  fullName: string;
  isDemo: boolean;
  experienceYears: number;
  professionalDescription: string;
  skills: string;
  deviceSpecialization: string;
  hasShop: boolean;
  shopName?: string | null;
  shopLocation?: string | null;
  serviceMode: string;
  serviceArea: string;
  district?: string | null;
  city: string;
  state: string;
  pincode: string;
  serviceRadiusKm: number;
  profileImage?: string | null;
  breakTime?: string | null;
  verificationStatus: string;
  isAvailable: boolean;
  distanceKm: number | null;
  withinServiceRadius: boolean;
  workingHoursSummary: string;
  supportedBrands: string[];
  repairCategories: string[];
  services: TechnicianServiceItem[];
  availability: TechnicianAvailabilityItem[];
  completedRepairsCount?: number;
  reviews?: Array<{
    id: string;
    rating: number;
    review: string | null;
    repairProblem: string;
    deviceBrand: string;
    date: string;
  }>;
}

export interface ServiceCategory {
  id: string;
  deviceType: string;
  categoryName: string;
  description: string;
  isActive: boolean;
}

export interface CustomerBooking {
  id: string;
  customerId: string;
  technicianId: string;
  deviceType: string;
  deviceBrand: string;
  deviceModel?: string | null;
  repairProblem: string;
  problemDescription: string;
  problemPhoto?: string | null;
  customerAddress: string;
  customerLatitude?: number | null;
  customerLongitude?: number | null;
  bookingAddress?: string | null;
  bookingLatitude?: number | null;
  bookingLongitude?: number | null;
  preferredDate: string;
  preferredTime: string;
  paymentMethod: string;
  bookingStatus: BookingStatus;
  customerRating?: number | null;
  customerReview?: string | null;
  createdAt: string;
  updatedAt: string;
  technician: {
    id: string;
    fullName: string;
    isDemo: boolean;
    shopName?: string | null;
    shopAddress?: string | null;
    shopContact?: string | null;
    serviceArea: string;
    city: string;
    serviceMode: string;
    profileImage?: string | null;
  };
}

export interface TechnicianBooking {
  id: string;
  customerId: string;
  technicianId: string;
  deviceType: string;
  deviceBrand: string;
  deviceModel?: string | null;
  repairProblem: string;
  problemDescription: string;
  problemPhoto?: string | null;
  customerAddress: string;
  customerLatitude?: number | null;
  customerLongitude?: number | null;
  bookingAddress?: string | null;
  bookingLatitude?: number | null;
  bookingLongitude?: number | null;
  preferredDate: string;
  preferredTime: string;
  paymentMethod: string;
  bookingStatus: BookingStatus;
  customerRating?: number | null;
  customerReview?: string | null;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
}

export interface PublicReview {
  id: string;
  customerLabel: string;
  city: string;
  deviceType: string;
  deviceBrand: string;
  repairProblem: string;
  rating: number;
  review: string;
  completedAt: string;
}

export const MOBILE_REPAIR_PROBLEMS = [
  'Screen damage',
  'Battery replacement',
  'Charging port issue',
  'Speaker or microphone issue',
  'Software problem',
  'Phone not turning on',
  'Camera issue',
  'Other',
];

export const LAPTOP_REPAIR_PROBLEMS = [
  'Display problem',
  'Battery problem',
  'Keyboard problem',
  'Charging issue',
  'Hardware damage',
  'Software or operating system problem',
  'Performance issue',
  'Other',
];

export const POPULAR_MOBILE_BRANDS = ALL_INDIAN_MOBILE_BRANDS;

export const POPULAR_LAPTOP_BRANDS = ALL_INDIAN_LAPTOP_BRANDS;

export const TIME_SLOTS_9_TO_9 = REPAIR_TIME_SLOTS;

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
