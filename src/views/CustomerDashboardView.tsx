import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  CheckCircle2,
  HelpCircle,
  Laptop,
  LocateFixed,
  LogOut,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { apiRequest, compressImageFile } from '../lib/api';
import {
  buildFormattedAddress,
  estimateCoordinatesFromAddress,
  INDIAN_CITY_COORDINATES,
  type StructuredGpsLocation,
} from '../lib/geo';
import { mirrorAddressToSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  getModelsForBrand,
  REPAIR_TIME_SLOTS,
} from '../data/indianDevices';
import {
  LAPTOP_REPAIR_PROBLEMS,
  MOBILE_REPAIR_PROBLEMS,
  POPULAR_LAPTOP_BRANDS,
  POPULAR_MOBILE_BRANDS,
  type CustomerBooking,
  type PublicTechnician,
} from '../types/marketplace';
import { BookingStatusText } from '../components/StatusIndicator';
import { TechnicianCard } from '../components/TechnicianCard';
import { TechnicianProfileModal } from '../components/TechnicianProfileModal';
import { ProblemIconBadge } from '../components/ProblemIconBadge';
import { GpsLocationManager } from '../components/GpsLocationManager';
import {
  ADMIN_SUPPORT_EMAIL,
  ContactSupportSection,
} from '../components/ContactSupportSection';
import type { AppView } from '../components/Navbar';

interface CustomerDashboardViewProps {
  initialTab?:
    | 'overview'
    | 'book'
    | 'bookings'
    | 'saved'
    | 'profile'
    | 'support';
  preselectedDevice?: string;
  preselectedProblem?: string;
  preselectedTechnician?: PublicTechnician | null;
  onClearPreselectedTechnician?: () => void;
  onOpenLocationModal: () => void;
  onRequestDeleteAccount?: () => void;
  onLogout?: () => Promise<void>;
  onNavigate: (view: AppView) => void;
}

export const CustomerDashboardView: React.FC<CustomerDashboardViewProps> = ({
  initialTab = 'overview',
  preselectedDevice,
  preselectedProblem,
  preselectedTechnician,
  onClearPreselectedTechnician,
  onOpenLocationModal,
  onRequestDeleteAccount,
  onLogout,
  onNavigate,
}) => {
  const {
    profile,
    defaultAddress,
    savedTechnicianIds,
    refreshAccount,
    logout,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'book' | 'bookings' | 'saved' | 'profile' | 'support'
  >(initialTab);

  // Bookings & Saved Technicians state
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [allApprovedTechs, setAllApprovedTechs] = useState<PublicTechnician[]>([]);
  const [selectedProfileModal, setSelectedProfileModal] =
    useState<PublicTechnician | null>(null);

  // Notification banner
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Repair Selection Wizard State (4 Steps)
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [deviceType, setDeviceType] = useState<string>(
    preselectedDevice || 'Mobile Phone'
  );
  const [repairProblem, setRepairProblem] = useState<string>(
    preselectedProblem || 'Screen damage'
  );
  const [deviceBrand, setDeviceBrand] = useState<string>('');
  const [customBrand, setCustomBrand] = useState<string>('');
  const [deviceModel, setDeviceModel] = useState<string>('');
  const [customModel, setCustomModel] = useState<string>('');
  const [modelSearch, setModelSearch] = useState<string>('');
  const [problemDescription, setProblemDescription] = useState<string>('');
  const [problemPhoto, setProblemPhoto] = useState<string>('');
  const [preferredDate, setPreferredDate] = useState<string>(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [preferredTime, setPreferredTime] = useState<string>(REPAIR_TIME_SLOTS[0]);

  // Location selection state (Saved Profile GPS, Live GPS, or Manual; House No. always required)
  const [locationMode, setLocationMode] = useState<'gps' | 'manual'>(
    defaultAddress?.latitude ? 'gps' : 'manual'
  );
  const [houseNo, setHouseNo] = useState<string>(defaultAddress?.houseNo || '');
  const [streetLandmark, setStreetLandmark] = useState<string>(
    defaultAddress?.landmark || defaultAddress?.street || profile?.landmark || ''
  );
  const [locality, setLocality] = useState<string>(defaultAddress?.locality || '');
  const [district, setDistrict] = useState<string>(
    defaultAddress?.district || profile?.district || ''
  );
  const [city, setCity] = useState<string>(defaultAddress?.city || profile?.city || '');
  const [stateName, setStateName] = useState<string>(
    defaultAddress?.state || profile?.state || ''
  );
  const [pincode, setPincode] = useState<string>(
    defaultAddress?.pincode || profile?.pincode || ''
  );
  const [country, setCountry] = useState<string>(
    defaultAddress?.country || profile?.country || 'India'
  );
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(
    defaultAddress?.latitude && defaultAddress?.longitude
      ? { lat: defaultAddress.latitude, lng: defaultAddress.longitude }
      : profile?.latitude && profile?.longitude
      ? { lat: profile.latitude, lng: profile.longitude }
      : null
  );
  const [savingCustomerGps, setSavingCustomerGps] = useState(false);

  // Testing Demo OTP Mobile Verification state (required before booking confirmation)
  const [otpPhoneInput, setOtpPhoneInput] = useState<string>(
    profile?.phone ? profile.phone.replace(/^\+91/, '') : ''
  );
  const [otpCodeInput, setOtpCodeInput] = useState<string>('');
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [otpDemoHint, setOtpDemoHint] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState<boolean>(false);
  const [otpMessage, setOtpMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [matchedTechs, setMatchedTechs] = useState<PublicTechnician[]>([]);
  const [searchingTechs, setSearchingTechs] = useState(false);
  const [bookingSubmittingId, setBookingSubmittingId] = useState<string | null>(
    null
  );

  // Cancel confirmation & Review state
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState<string>('');

  // Profile edit state
  const [editFullName, setEditFullName] = useState(profile?.fullName || '');
  const [editEmail, setEditEmail] = useState(profile?.email || '');
  const [editGender, setEditGender] = useState(profile?.gender || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (defaultAddress || profile?.latitude) {
      if (!houseNo && defaultAddress?.houseNo) setHouseNo(defaultAddress.houseNo);
      if (!streetLandmark && (defaultAddress?.landmark || defaultAddress?.street || profile?.landmark)) {
        setStreetLandmark(
          defaultAddress?.landmark || defaultAddress?.street || profile?.landmark || ''
        );
      }
      if (!locality && defaultAddress?.locality) setLocality(defaultAddress.locality);
      if (!district && (defaultAddress?.district || profile?.district)) {
        setDistrict(defaultAddress?.district || profile?.district || '');
      }
      if (!city && (defaultAddress?.city || profile?.city)) {
        setCity(defaultAddress?.city || profile?.city || '');
      }
      if (!stateName && (defaultAddress?.state || profile?.state)) {
        setStateName(defaultAddress?.state || profile?.state || '');
      }
      if (!pincode && (defaultAddress?.pincode || profile?.pincode)) {
        setPincode(defaultAddress?.pincode || profile?.pincode || '');
      }
      if (!gpsCoords) {
        const lat = defaultAddress?.latitude ?? profile?.latitude;
        const lng = defaultAddress?.longitude ?? profile?.longitude;
        if (lat && lng) {
          setGpsCoords({ lat, lng });
        }
      }
    }
  }, [defaultAddress, profile, houseNo, streetLandmark, locality, district, city, stateName, pincode, gpsCoords]);

  useEffect(() => {
    setEditFullName(profile?.fullName || '');
    setEditEmail(profile?.email || '');
    setEditGender(profile?.gender || '');
    if (profile?.phone) {
      setOtpPhoneInput(profile.phone.replace(/^\+91/, ''));
    }
  }, [profile]);

  useEffect(() => {
    if (preselectedTechnician) {
      setActiveTab('book');
      const dev =
        preselectedTechnician.deviceSpecialization === 'laptop'
          ? 'Laptop / Desktop'
          : 'Mobile Phone';
      setDeviceType(dev);
      setRepairProblem(
        dev === 'Mobile Phone' ? 'Screen damage' : 'Display problem'
      );
      setWizardStep(3);
    } else if (preselectedDevice) {
      setActiveTab('book');
      setDeviceType(preselectedDevice);
      if (preselectedProblem) {
        setRepairProblem(preselectedProblem);
        setWizardStep(3);
      } else {
        setWizardStep(2);
      }
    }
  }, [preselectedDevice, preselectedProblem, preselectedTechnician]);

  const loadCustomerData = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const latQuery =
        defaultAddress?.latitude && defaultAddress?.longitude
          ? `?lat=${defaultAddress.latitude}&lng=${defaultAddress.longitude}`
          : '';
      const [bookRes, techRes] = await Promise.all([
        apiRequest<{ bookings: CustomerBooking[] }>('/api/customer/bookings'),
        apiRequest<{ technicians: PublicTechnician[] }>(`/api/technicians${latQuery}`),
      ]);
      setBookings(bookRes.bookings || []);
      setAllApprovedTechs(techRes.technicians || []);
    } catch (err: any) {
      if (err?.status === 401) {
        setNotice({
          type: 'error',
          text: 'Your session has expired. Please sign out and sign in again to load your bookings.',
        });
      } else {
        setNotice({
          type: 'error',
          text: err?.message || 'Could not load your customer dashboard data.',
        });
      }
    } finally {
      setLoadingBookings(false);
    }
  }, [defaultAddress?.latitude, defaultAddress?.longitude]);

  useEffect(() => {
    loadCustomerData();
  }, [loadCustomerData]);

  const resolvedBrand = deviceBrand === 'Other Brand' ? customBrand.trim() : deviceBrand.trim();
  const resolvedModel =
    deviceModel === '__OTHER__' ? customModel.trim() : deviceModel.trim();
  const availableModels = deviceBrand ? getModelsForBrand(deviceType, deviceBrand) : [];
  const filteredModels = modelSearch.trim()
    ? availableModels.filter((m) =>
        m.toLowerCase().includes(modelSearch.trim().toLowerCase())
      )
    : availableModels;

  const formattedServiceAddress = buildFormattedAddress({
    houseNumber: houseNo.trim() ? `House/Flat No: ${houseNo.trim()}` : '',
    street: streetLandmark.trim(),
    locality: locality.trim(),
    district: district.trim(),
    city: city.trim(),
    state: stateName.trim(),
    pincode: pincode.trim(),
    country: country.trim() || 'India',
  });

  const isPhoneVerified = Boolean(
    profile?.phone && /^\+91\d{10}$/.test(profile.phone.replace(/\s+/g, ''))
  );

  const getMissingBookingFields = (requirePhone: boolean): string[] => {
    const missing: string[] = [];
    if (!deviceType) missing.push('Device type');
    if (!repairProblem) missing.push('Repair problem');
    if (!resolvedBrand) missing.push('Device brand');
    if (!resolvedModel) missing.push('Device model');
    if (problemDescription.trim().length < 5) {
      missing.push('Problem description (at least 5 characters)');
    }
    if (!preferredDate) missing.push('Preferred repair date');
    if (!preferredTime) missing.push('Preferred time slot');
    if (!houseNo.trim()) missing.push('House / Flat / Building No.');
    if (!locality.trim()) missing.push('Area / Locality');
    if (!city.trim()) missing.push('City');
    if (!stateName.trim()) missing.push('State');
    if (!/^\d{6}$/.test(pincode.trim())) missing.push('Valid 6-digit pincode');
    if (requirePhone && !isPhoneVerified) {
      missing.push('Verified mobile number (complete Demo OTP below)');
    }
    return missing;
  };

  const applyConfirmedStructuredLocation = (loc: StructuredGpsLocation) => {
    setHouseNo(loc.houseNumber || '');
    setStreetLandmark(loc.street || loc.landmark || '');
    setLocality(loc.locality || '');
    setDistrict(loc.district || '');
    setCity(loc.city || '');
    setStateName(loc.state || '');
    setPincode(loc.pincode || '');
    setCountry(loc.country || 'India');
    if (loc.latitude !== null && loc.longitude !== null) {
      setGpsCoords({ lat: loc.latitude, lng: loc.longitude });
    }
  };

  const handleConfirmCustomerGpsLocation = async (
    loc: StructuredGpsLocation,
    syncToBookingForm = true
  ) => {
    setSavingCustomerGps(true);
    setNotice(null);
    try {
      const fullAddressText =
        loc.formattedAddress || buildFormattedAddress(loc);
      await apiRequest('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({
          houseNumber: loc.houseNumber,
          street: loc.street,
          fullAddress: fullAddressText,
          formattedAddress: fullAddressText,
          locality: loc.locality,
          district: loc.district,
          city: loc.city,
          state: loc.state,
          pincode: loc.pincode,
          country: loc.country || 'India',
          landmark: loc.landmark,
          latitude: loc.latitude,
          longitude: loc.longitude,
        }),
      });
      void mirrorAddressToSupabase({
        houseNo: loc.houseNumber,
        street: loc.street,
        fullAddress: fullAddressText,
        formattedAddress: fullAddressText,
        locality: loc.locality,
        district: loc.district,
        city: loc.city,
        state: loc.state,
        pincode: loc.pincode,
        country: loc.country || 'India',
        landmark: loc.landmark,
        latitude: loc.latitude,
        longitude: loc.longitude,
      });
      if (syncToBookingForm) {
        applyConfirmedStructuredLocation(loc);
      }
      await refreshAccount();
      setNotice({
        type: 'success',
        text: 'Your GPS location and complete address have been confirmed and saved to your profile.',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Could not save confirmed location.',
      });
      throw err;
    } finally {
      setSavingCustomerGps(false);
    }
  };

  const handleSendDemoOtp = async () => {
    setOtpMessage(null);
    const digits = otpPhoneInput.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setOtpMessage({
        type: 'error',
        text: 'Please enter a valid 10-digit Indian mobile number.',
      });
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<{
        phone: string;
        demoOtp: string;
        message: string;
      }>('/api/customer/phone/send-demo-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: `+91${digits}` }),
      });
      setOtpSent(true);
      setOtpDemoHint(res.demoOtp || '123456');
      setOtpMessage({
        type: 'success',
        text: `Demo OTP sent to ${res.phone}. For testing, enter code: ${res.demoOtp || '123456'}`,
      });
    } catch (err: any) {
      setOtpMessage({
        type: 'error',
        text: err.message || 'Could not generate Demo OTP.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyDemoOtp = async () => {
    setOtpMessage(null);
    const digits = otpPhoneInput.replace(/\D/g, '').slice(-10);
    const code = otpCodeInput.replace(/\D/g, '');
    if (code.length !== 6) {
      setOtpMessage({
        type: 'error',
        text: 'Please enter the 6-digit Demo OTP (123456).',
      });
      return;
    }
    setOtpBusy(true);
    try {
      const res = await apiRequest<{ verified: boolean; phone: string }>(
        '/api/customer/phone/verify-demo-otp',
        {
          method: 'POST',
          body: JSON.stringify({ phone: `+91${digits}`, otp: code }),
        }
      );
      await refreshAccount();
      setOtpSent(false);
      setOtpCodeInput('');
      setOtpDemoHint(null);
      setOtpMessage({
        type: 'success',
        text: `Mobile number ${res.phone} verified and saved!`,
      });
    } catch (err: any) {
      setOtpMessage({
        type: 'error',
        text: err.message || 'Demo OTP verification failed.',
      });
    } finally {
      setOtpBusy(false);
    }
  };

  const handleFindMatchingTechnicians = async () => {
    setNotice(null);
    const missing = getMissingBookingFields(false);
    if (missing.length > 0) {
      setNotice({
        type: 'error',
        text: `Please complete these required fields before continuing: ${missing.join(', ')}.`,
      });
      return;
    }

    if (preselectedTechnician) {
      setMatchedTechs([preselectedTechnician]);
      setWizardStep(4);
      return;
    }

    setSearchingTechs(true);
    try {
      const params = new URLSearchParams();
      params.set('deviceType', deviceType);
      params.set('problem', repairProblem);
      params.set('availableOnly', 'true');
      params.set('sortBy', 'nearest');

      let lat = gpsCoords?.lat ?? defaultAddress?.latitude ?? profile?.latitude ?? null;
      let lng = gpsCoords?.lng ?? defaultAddress?.longitude ?? profile?.longitude ?? null;
      if ((lat === null || lng === null) && locality && city && pincode) {
        const est = estimateCoordinatesFromAddress(locality, city, pincode);
        lat = est.latitude;
        lng = est.longitude;
      }

      if (lat !== null && lng !== null) {
        params.set('lat', String(lat));
        params.set('lng', String(lng));
      }
      const res = await apiRequest<{ technicians: PublicTechnician[] }>(
        `/api/technicians?${params.toString()}`
      );
      setMatchedTechs(res.technicians || []);
      setWizardStep(4);
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err.message || 'Could not search technicians.',
      });
    } finally {
      setSearchingTechs(false);
    }
  };

  const handleConfirmBookingWithTech = async (tech: PublicTechnician) => {
    setNotice(null);
    const missing = getMissingBookingFields(true);
    if (missing.length > 0) {
      setNotice({
        type: 'error',
        text: `Before confirming your booking, please complete: ${missing.join(', ')}.`,
      });
      return;
    }

    setBookingSubmittingId(tech.id);
    try {
      const est = estimateCoordinatesFromAddress(locality, city, pincode);
      const resolvedLat =
        gpsCoords?.lat ?? defaultAddress?.latitude ?? profile?.latitude ?? est.latitude;
      const resolvedLng =
        gpsCoords?.lng ?? defaultAddress?.longitude ?? profile?.longitude ?? est.longitude;

      await apiRequest('/api/customer/bookings', {
        method: 'POST',
        body: JSON.stringify({
          technicianId: tech.id,
          deviceType,
          deviceBrand: resolvedBrand,
          deviceModel: resolvedModel,
          repairProblem,
          problemDescription: problemDescription.trim(),
          problemPhoto: problemPhoto || undefined,
          customerAddress: formattedServiceAddress,
          customerLatitude: resolvedLat,
          customerLongitude: resolvedLng,
          bookingAddress: formattedServiceAddress,
          bookingLatitude: resolvedLat,
          bookingLongitude: resolvedLng,
          preferredDate,
          preferredTime,
        }),
      });

      onClearPreselectedTechnician?.();
      setProblemDescription('');
      setProblemPhoto('');
      setDeviceBrand('');
      setCustomBrand('');
      setDeviceModel('');
      setCustomModel('');
      setModelSearch('');
      setWizardStep(1);
      await loadCustomerData();
      setActiveTab('bookings');
      setNotice({
        type: 'success',
        text: `Booking confirmed! Repair request sent to ${tech.fullName} and saved in Bookings & Tracking.`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err.message || 'Failed to place repair booking.',
      });
    } finally {
      setBookingSubmittingId(null);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    try {
      await apiRequest(`/api/customer/bookings/${bookingId}/cancel`, {
        method: 'PATCH',
      });
      setConfirmCancelId(null);
      await loadCustomerData();
      setNotice({ type: 'success', text: 'Booking has been cancelled.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Could not cancel booking.' });
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    try {
      await apiRequest(`/api/customer/bookings/${reviewBookingId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          rating: reviewRating,
          review: reviewText,
        }),
      });
      setReviewBookingId(null);
      setReviewText('');
      await loadCustomerData();
      setNotice({
        type: 'success',
        text: 'Thank you! Your verified repair review has been saved.',
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Could not submit review.' });
    }
  };

  const handleToggleSaveTech = async (techId: string) => {
    try {
      await apiRequest(`/api/customer/saved-technicians/${techId}`, {
        method: 'POST',
      });
      await refreshAccount();
    } catch (err) {
      console.error('Failed to toggle saved technician:', err);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    try {
      await apiRequest('/api/me/sync', {
        method: 'POST',
        body: JSON.stringify({
          fullName: editFullName.trim(),
          email: editEmail.trim() || undefined,
          gender: editGender || undefined,
          requestedRole: 'customer',
        }),
      });
      await refreshAccount();
      setNotice({ type: 'success', text: 'Account profile updated successfully.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProblemPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 480);
      setProblemPhoto(dataUrl);
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Invalid photo file.' });
    }
  };

  const savedTechObjects = allApprovedTechs.filter((t) =>
    savedTechnicianIds.includes(t.id)
  );

  const problemsList =
    deviceType === 'Mobile Phone' ? MOBILE_REPAIR_PROBLEMS : LAPTOP_REPAIR_PROBLEMS;
  const brandsSuggestions =
    deviceType === 'Mobile Phone' ? POPULAR_MOBILE_BRANDS : POPULAR_LAPTOP_BRANDS;

  const timelineSteps = ['Pending', 'Accepted', 'In Progress', 'Completed'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="w-full lg:w-64 shrink-0 bg-white rounded-xl border border-slate-200 p-4 space-y-1">
          <div className="px-3 py-3 border-b border-slate-100 mb-2">
            <div className="text-xs text-slate-500">Customer Account</div>
            <div className="text-sm font-bold text-slate-900 truncate">
              {profile?.fullName || 'Customer'}
            </div>
            {profile?.phone && (
              <div className="text-xs font-mono text-slate-500 mt-0.5">
                {profile.phone}
              </div>
            )}
          </div>

          {[
            { id: 'overview', label: 'Dashboard Overview', icon: Smartphone },
            { id: 'book', label: 'Complaint & Booking', icon: Calendar },
            { id: 'bookings', label: 'Bookings & Tracking', icon: CheckCircle2 },
            { id: 'saved', label: 'Saved Technicians', icon: Bookmark },
            { id: 'profile', label: 'Profile & Location', icon: User },
            { id: 'support', label: 'Help & Support', icon: HelpCircle },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as any)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-100 space-y-1">
            <button
              type="button"
              onClick={async () => {
                if (onLogout) {
                  await onLogout();
                } else {
                  await logout();
                  window.history.pushState({}, '', '/');
                  onNavigate('landing');
                }
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
            {onRequestDeleteAccount && (
              <button
                type="button"
                onClick={onRequestDeleteAccount}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Delete Account</span>
              </button>
            )}
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 w-full min-w-0 space-y-6">
          {notice && (
            <div
              className={`p-4 rounded-xl border text-xs font-medium flex items-center justify-between gap-4 ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    Welcome back, {profile?.fullName?.split(' ')[0] || 'Customer'}
                  </h1>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-600">
                    <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                    {defaultAddress ? (
                      <span>
                        Current Location:{' '}
                        <strong className="text-slate-900">
                          {defaultAddress.locality}, {defaultAddress.city} ({defaultAddress.pincode})
                        </strong>
                      </span>
                    ) : (
                      <span>Location not configured yet — add your locality for distance matching</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenLocationModal}
                  className="px-4 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {defaultAddress ? 'Update Location' : 'Set My Location'}
                </button>
              </div>

              {/* Quick Device Categories */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <button
                  type="button"
                  onClick={() => {
                    setDeviceType('Mobile Phone');
                    setRepairProblem('Screen damage');
                    setWizardStep(2);
                    setActiveTab('book');
                  }}
                  className="bg-white rounded-xl border border-slate-200 hover:border-emerald-600 p-6 text-left transition-colors cursor-pointer"
                >
                  <Smartphone className="w-6 h-6 text-emerald-600 mb-3" />
                  <h2 className="text-lg font-bold text-slate-900">Mobile Phone Repair</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Screen damage, battery replacement, charging port, camera, speaker, or dead phone diagnostics.
                  </p>
                  <div className="mt-4 text-xs font-semibold text-emerald-700">
                    Start Mobile Booking →
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeviceType('Laptop / Desktop');
                    setRepairProblem('Display problem');
                    setWizardStep(2);
                    setActiveTab('book');
                  }}
                  className="bg-white rounded-xl border border-slate-200 hover:border-emerald-600 p-6 text-left transition-colors cursor-pointer"
                >
                  <Laptop className="w-6 h-6 text-emerald-600 mb-3" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Laptop / Desktop Repair
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Display panel, battery, keyboard, charging circuit, OS troubleshooting, and SSD/RAM upgrades.
                  </p>
                  <div className="mt-4 text-xs font-semibold text-emerald-700">
                    Start Laptop Booking →
                  </div>
                </button>
              </div>

              {/* Recent Bookings Summary */}
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <h2 className="text-base font-bold text-slate-900">Recent Bookings</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    View Full History ({bookings.length})
                  </button>
                </div>

                {loadingBookings ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Loading bookings...
                  </div>
                ) : bookings.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-sm text-slate-600">
                      You have not placed any repair bookings yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('book')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                    >
                      Book Your First Repair
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {bookings.slice(0, 3).map((b) => (
                      <div
                        key={b.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {b.deviceBrand} {b.deviceModel || ''} · {b.repairProblem}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Technician: {b.technician.fullName} · Slot: {b.preferredDate} ({b.preferredTime})
                          </div>
                        </div>
                        <BookingStatusText status={b.bookingStatus} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: 4-STEP BOOK A REPAIR FLOW */}
          {activeTab === 'book' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6">
              <div className="pb-4 border-b border-slate-200">
                <h1 className="text-xl font-bold text-[#0A1733]">
                  Register a Complaint & Book a Repair
                </h1>
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-semibold">
                  {[
                    '01. Select Device',
                    '02. Select Problem',
                    '03. Device & Slot Info',
                    '04. Choose Technician',
                  ].map((lbl, idx) => {
                    const num = idx + 1;
                    return (
                      <div
                        key={lbl}
                        className={`p-2.5 rounded-lg border ${
                          wizardStep === num
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : wizardStep > num
                            ? 'border-slate-300 bg-slate-50 text-slate-800'
                            : 'border-slate-200 text-slate-400'
                        }`}
                      >
                        {lbl}
                      </div>
                    );
                  })}
                </div>
              </div>

              {preselectedTechnician && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
                  <span>
                    Booking directly with{' '}
                    <strong>{preselectedTechnician.fullName}</strong> ({preselectedTechnician.city})
                  </span>
                  <button
                    type="button"
                    onClick={() => onClearPreselectedTechnician?.()}
                    className="font-semibold underline cursor-pointer"
                  >
                    Compare All Technicians Instead
                  </button>
                </div>
              )}

              {/* Step 1: Select Device */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">
                    Step 1: Which device needs repair?
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {['Mobile Phone', 'Laptop / Desktop'].map((dev) => (
                      <button
                        key={dev}
                        type="button"
                        onClick={() => {
                          setDeviceType(dev);
                          setDeviceBrand('');
                          setCustomBrand('');
                          setDeviceModel('');
                          setCustomModel('');
                          setModelSearch('');
                          setRepairProblem(
                            dev === 'Mobile Phone' ? 'Screen damage' : 'Display problem'
                          );
                          setWizardStep(2);
                        }}
                        className={`p-6 rounded-xl border text-left transition-colors cursor-pointer ${
                          deviceType === dev
                            ? 'border-[#2B74FF] bg-[#EAF1FF]/70'
                            : 'border-[#DDE5F0] hover:border-[#2B74FF]/60'
                        }`}
                      >
                        {dev === 'Mobile Phone' ? (
                          <Smartphone className="w-6 h-6 text-[#2B74FF] mb-2" />
                        ) : (
                          <Laptop className="w-6 h-6 text-[#2B74FF] mb-2" />
                        )}
                        <div className="text-base font-bold text-[#0A1733]">{dev}</div>
                        <div className="text-xs text-[#5A6A85] mt-1">
                          {dev === 'Mobile Phone'
                            ? 'All Android & Apple smartphone brands in India'
                            : 'All laptop, MacBook, and desktop brands in India'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 2: Select Problem */}
              {wizardStep === 2 && (
                <div className="space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">
                    Step 2: Select the {deviceType.toLowerCase()} problem
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {problemsList.map((prob) => (
                      <button
                        key={prob}
                        type="button"
                        onClick={() => {
                          setRepairProblem(prob);
                          setWizardStep(3);
                        }}
                        className={`px-4 py-3.5 rounded-2xl border flex items-center gap-3.5 text-left text-sm font-semibold transition-all cursor-pointer ${
                          repairProblem === prob
                            ? 'border-[#2B74FF] bg-[#EAF1FF] text-[#0A1733]'
                            : 'border-[#DDE5F0] hover:border-[#2B74FF] bg-white text-[#0A1733]'
                        }`}
                      >
                        <ProblemIconBadge problem={prob} />
                        <span className="leading-snug">{prob}</span>
                      </button>
                    ))}
                  </div>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardStep(1)}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      ← Back to Device Selection
                    </button>
                  </div>
                </div>
              )}

              {/* Step 3: Additional Information */}
              {wizardStep === 3 && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[#0A1733]">
                        Step 3: Device Details, Time Slot & Doorstep Location
                      </h2>
                      <div className="text-xs text-[#5A6A85] mt-0.5">
                        Selected: <strong className="text-[#0A1733]">{deviceType}</strong> ·{' '}
                        <strong className="text-[#2B74FF]">{repairProblem}</strong>
                      </div>
                    </div>
                  </div>

                  {/* 1. Brand & Model Selector */}
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F3F6FB] border border-[#DDE5F0] space-y-4">
                    <div className="text-xs font-bold text-[#0A1733]">
                      Device Brand & Model (All India Brands)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                          Device Brand *
                        </label>
                        <select
                          value={deviceBrand}
                          onChange={(e) => {
                            setDeviceBrand(e.target.value);
                            setCustomBrand('');
                            setDeviceModel('');
                            setCustomModel('');
                            setModelSearch('');
                          }}
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                        >
                          <option value="">
                            Select {deviceType === 'Mobile Phone' ? 'phone' : 'laptop'} brand ({brandsSuggestions.length} brands)
                          </option>
                          {brandsSuggestions.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                        {deviceBrand === 'Other Brand' && (
                          <input
                            type="text"
                            value={customBrand}
                            onChange={(e) => setCustomBrand(e.target.value)}
                            placeholder="Enter brand name"
                            className="mt-2 w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                          Device Model *
                        </label>
                        {!deviceBrand ? (
                          <div className="px-3 py-2.5 text-xs text-[#5A6A85] bg-white/70 border border-dashed border-[#C5D1E2] rounded-xl">
                            Select a device brand first to view all released models.
                          </div>
                        ) : deviceBrand === 'Other Brand' ? (
                          <input
                            type="text"
                            value={customModel}
                            onChange={(e) => {
                              setCustomModel(e.target.value);
                              setDeviceModel('__OTHER__');
                            }}
                            placeholder="Enter exact device model"
                            className="w-full px-3 py-2.5 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                          />
                        ) : (
                          <div className="space-y-2">
                            {availableModels.length > 12 && (
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-[#5A6A85] absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={modelSearch}
                                  onChange={(e) => setModelSearch(e.target.value)}
                                  placeholder={`Search ${deviceBrand} models...`}
                                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#C5D1E2] rounded-lg focus:outline-none focus:border-[#2B74FF]"
                                />
                              </div>
                            )}
                            <select
                              value={deviceModel}
                              onChange={(e) => {
                                setDeviceModel(e.target.value);
                                if (e.target.value !== '__OTHER__') setCustomModel('');
                              }}
                              className="w-full px-3 py-2.5 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            >
                              <option value="">
                                Select {deviceBrand} model ({filteredModels.length} options)
                              </option>
                              {filteredModels.map((model) => (
                                <option key={model} value={model}>
                                  {model}
                                </option>
                              ))}
                              <option value="__OTHER__">Other / Model not listed (type manually)</option>
                            </select>
                            {deviceModel === '__OTHER__' && (
                              <input
                                type="text"
                                value={customModel}
                                onChange={(e) => setCustomModel(e.target.value)}
                                placeholder={`Enter your ${deviceBrand} model`}
                                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                        Problem Description *
                      </label>
                      <textarea
                        rows={3}
                        value={problemDescription}
                        onChange={(e) => setProblemDescription(e.target.value)}
                        placeholder="Explain what happened (e.g. dropped phone, bottom half of screen flickering, or battery drains within 1 hour)..."
                        className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                      />
                    </div>

                    {/* Optional Photo Upload */}
                    <div>
                      <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                        Device / Problem Photo <span className="font-normal text-[#5A6A85]">(Optional)</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0A1733] bg-white hover:bg-[#EAF1FF] border border-[#C5D1E2] rounded-xl cursor-pointer transition-colors">
                          <Upload className="w-4 h-4 text-[#2B74FF]" />
                          <span>{problemPhoto ? 'Change Photo' : 'Upload Photo (Optional)'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleProblemPhotoChange}
                            className="hidden"
                          />
                        </label>
                        {problemPhoto && (
                          <div className="flex items-center gap-2 bg-white border border-[#DDE5F0] rounded-xl p-1.5 pr-3">
                            <img
                              src={problemPhoto}
                              alt="Uploaded device problem"
                              className="w-10 h-10 object-cover rounded-lg"
                            />
                            <span className="text-xs font-medium text-[#0A1733]">Photo attached</span>
                            <button
                              type="button"
                              onClick={() => setProblemPhoto('')}
                              aria-label="Remove uploaded photo"
                              className="p-1 text-[#5A6A85] hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. Date & 10 Time Slots (9:00 AM - 9:00 PM) */}
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F3F6FB] border border-[#DDE5F0] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs font-bold text-[#0A1733]">
                        Preferred Date & Time Slot (10 Slots · 9:00 AM to 9:00 PM)
                      </div>
                      <div className="sm:w-52">
                        <input
                          type="date"
                          min={new Date().toISOString().split('T')[0]}
                          value={preferredDate}
                          onChange={(e) => setPreferredDate(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {REPAIR_TIME_SLOTS.map((slot) => {
                        const selected = preferredTime === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setPreferredTime(slot)}
                            className={`px-2.5 py-2.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer text-center ${
                              selected
                                ? 'bg-[#2B74FF] border-[#2B74FF] text-white shadow-sm'
                                : 'bg-white border-[#DDE5F0] text-[#0A1733] hover:border-[#2B74FF]'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Service Location (Saved Profile Location, Live GPS + Confirmation, or Manual) */}
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F3F6FB] border border-[#DDE5F0] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-[#0A1733]">
                          Doorstep / Service Location *
                        </div>
                        <p className="text-[11px] text-[#5A6A85] mt-0.5">
                          Use your current GPS location (with address preview &amp; confirmation) or enter another service address manually.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-[#DDE5F0] shrink-0">
                        <button
                          type="button"
                          onClick={() => setLocationMode('gps')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                            locationMode === 'gps'
                              ? 'bg-[#2B74FF] text-white'
                              : 'text-[#0A1733] hover:bg-[#F3F6FB]'
                          }`}
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          <span>GPS Location</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLocationMode('manual')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                            locationMode === 'manual'
                              ? 'bg-[#0A1733] text-white'
                              : 'text-[#0A1733] hover:bg-[#F3F6FB]'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Manual Address</span>
                        </button>
                      </div>
                    </div>

                    {defaultAddress && (
                      <div className="p-3 rounded-xl bg-white border border-[#DDE5F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="text-[#2C3E5D]">
                          <span className="font-semibold text-[#0A1733]">Saved Profile Address: </span>
                          <span>
                            {defaultAddress.formattedAddress ||
                              defaultAddress.fullAddress ||
                              `${defaultAddress.locality}, ${defaultAddress.city}, ${defaultAddress.state} - ${defaultAddress.pincode}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            applyConfirmedStructuredLocation({
                              latitude: defaultAddress.latitude,
                              longitude: defaultAddress.longitude,
                              houseNumber: defaultAddress.houseNo || '',
                              street: defaultAddress.street || '',
                              locality: defaultAddress.locality || '',
                              district: defaultAddress.district || '',
                              city: defaultAddress.city || '',
                              state: defaultAddress.state || '',
                              pincode: defaultAddress.pincode || '',
                              country: defaultAddress.country || 'India',
                              landmark: defaultAddress.landmark || '',
                              formattedAddress:
                                defaultAddress.formattedAddress ||
                                defaultAddress.fullAddress ||
                                '',
                            });
                            setNotice({
                              type: 'success',
                              text: 'Loaded your confirmed profile address for this booking.',
                            });
                          }}
                          className="text-[#2B74FF] font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          Use Saved Address
                        </button>
                      </div>
                    )}

                    {locationMode === 'gps' ? (
                      <GpsLocationManager
                        roleMode="customer"
                        compact
                        buttonLabel="Use My Current Location"
                        confirmLabel="Confirm My Location"
                        requireHouseNumber
                        saving={savingCustomerGps}
                        initialLocation={{
                          latitude: gpsCoords?.lat ?? defaultAddress?.latitude ?? profile?.latitude ?? null,
                          longitude: gpsCoords?.lng ?? defaultAddress?.longitude ?? profile?.longitude ?? null,
                          houseNumber: houseNo,
                          street: streetLandmark,
                          locality,
                          district,
                          city,
                          state: stateName,
                          pincode,
                          country,
                          landmark: streetLandmark,
                          formattedAddress: formattedServiceAddress,
                          locationUpdatedAt: defaultAddress?.locationUpdatedAt || profile?.locationUpdatedAt || null,
                        }}
                        onDraftChange={(draftLoc) => {
                          applyConfirmedStructuredLocation(draftLoc);
                        }}
                        onConfirmLocation={(loc) => handleConfirmCustomerGpsLocation(loc, true)}
                      />
                    ) : (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              House / Flat / Building No. *
                            </label>
                            <input
                              type="text"
                              required
                              value={houseNo}
                              onChange={(e) => setHouseNo(e.target.value)}
                              placeholder="e.g. House No. 42, Flat 3B"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              Street / Landmark <span className="font-normal text-[#5A6A85]">(Optional)</span>
                            </label>
                            <input
                              type="text"
                              value={streetLandmark}
                              onChange={(e) => setStreetLandmark(e.target.value)}
                              placeholder="e.g. Near Metro Station, Main Road"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              Area / Locality *
                            </label>
                            <input
                              type="text"
                              required
                              value={locality}
                              onChange={(e) => setLocality(e.target.value)}
                              placeholder="e.g. Koramangala"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              District
                            </label>
                            <input
                              type="text"
                              value={district}
                              onChange={(e) => setDistrict(e.target.value)}
                              placeholder="e.g. Bengaluru Urban"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              City *
                            </label>
                            <input
                              type="text"
                              required
                              list="booking-indian-cities"
                              value={city}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCity(val);
                                const matched = INDIAN_CITY_COORDINATES.find(
                                  (c) => c.city.toLowerCase() === val.toLowerCase()
                                );
                                if (matched) setStateName(matched.state);
                              }}
                              placeholder="e.g. Bengaluru"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                            <datalist id="booking-indian-cities">
                              {INDIAN_CITY_COORDINATES.map((c) => (
                                <option key={c.city} value={c.city} />
                              ))}
                            </datalist>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              State *
                            </label>
                            <input
                              type="text"
                              required
                              value={stateName}
                              onChange={(e) => setStateName(e.target.value)}
                              placeholder="e.g. Karnataka"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                              Pincode (6 digits) *
                            </label>
                            <input
                              type="text"
                              required
                              maxLength={6}
                              value={pincode}
                              onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                              placeholder="e.g. 560034"
                              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 4. Verified Customer Mobile Number Check (Demo OTP for Testing) */}
                  <div
                    className={`p-4 sm:p-5 rounded-xl border space-y-3 ${
                      isPhoneVerified
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0A1733]">
                        {isPhoneVerified ? (
                          <>
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                            <span>Verified Mobile Number: {profile?.phone}</span>
                          </>
                        ) : (
                          <>
                            <Phone className="w-4 h-4 text-amber-700" />
                            <span>Mobile Number Verification Required (Testing Demo OTP)</span>
                          </>
                        )}
                      </div>
                      {!isPhoneVerified && (
                        <span className="text-[11px] font-semibold text-amber-900">
                          Required before confirming booking
                        </span>
                      )}
                    </div>

                    {!isPhoneVerified && (
                      <div className="space-y-3">
                        <p className="text-xs text-[#2C3E5D]">
                          You signed in without a verified mobile number. Enter your 10-digit mobile number to verify using our testing Demo OTP (<strong>123456</strong>).
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <div className="flex flex-1">
                            <span className="inline-flex items-center px-3 text-xs font-mono font-semibold text-[#0A1733] bg-white border border-r-0 border-[#C5D1E2] rounded-l-xl">
                              +91
                            </span>
                            <input
                              type="tel"
                              maxLength={10}
                              value={otpPhoneInput}
                              onChange={(e) =>
                                setOtpPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                              }
                              placeholder="10-digit mobile number"
                              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#C5D1E2] rounded-r-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={otpBusy}
                            onClick={handleSendDemoOtp}
                            className="px-4 py-2 text-xs font-semibold text-white bg-[#2B74FF] hover:bg-[#1D5FE0] rounded-xl cursor-pointer whitespace-nowrap disabled:opacity-60"
                          >
                            {otpBusy ? 'Sending...' : otpSent ? 'Resend Demo OTP' : 'Send Demo OTP'}
                          </button>
                        </div>

                        {otpSent && (
                          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                            <input
                              type="text"
                              maxLength={6}
                              value={otpCodeInput}
                              onChange={(e) =>
                                setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                              }
                              placeholder="Enter 6-digit OTP (123456)"
                              className="flex-1 px-3 py-2 text-sm font-mono tracking-widest bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                            />
                            <button
                              type="button"
                              disabled={otpBusy}
                              onClick={handleVerifyDemoOtp}
                              className="px-5 py-2 text-xs font-semibold text-white bg-[#0A1733] hover:bg-[#14284E] rounded-xl cursor-pointer whitespace-nowrap disabled:opacity-60"
                            >
                              {otpBusy ? 'Verifying...' : 'Verify Mobile Number'}
                            </button>
                          </div>
                        )}

                        {otpDemoHint && (
                          <div className="text-[11px] font-medium text-[#0A1733] bg-[#EAF1FF] border border-[#2B74FF]/30 rounded-lg px-3 py-2">
                            Testing Mode OTP Code: <strong className="font-mono text-[#2B74FF]">{otpDemoHint}</strong>
                          </div>
                        )}
                      </div>
                    )}

                    {otpMessage && (
                      <div
                        className={`text-xs font-medium px-3 py-2 rounded-lg border ${
                          otpMessage.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-900'
                        }`}
                      >
                        {otpMessage.text}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="px-4 py-2 text-xs font-semibold text-[#5A6A85] hover:text-[#0A1733] cursor-pointer"
                    >
                      ← Back to Problem
                    </button>
                    <button
                      type="button"
                      disabled={searchingTechs}
                      onClick={handleFindMatchingTechnicians}
                      className="px-6 py-2.5 text-sm font-semibold text-white bg-[#2B74FF] hover:bg-[#1D5FE0] rounded-xl cursor-pointer disabled:opacity-60"
                    >
                      {searchingTechs
                        ? 'Loading Technicians...'
                        : preselectedTechnician
                        ? 'Review & Confirm Technician →'
                        : 'Step 4: Choose Technician →'}
                    </button>
                  </div>
                </div>
              )}

              {/* Step 4: Choose Technician & Book */}
              {wizardStep === 4 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-bold text-[#0A1733]">
                        Step 4: Review Details & Choose Technician
                      </h2>
                      <p className="text-xs text-[#5A6A85] mt-0.5">
                        Payment Mode: <strong className="text-[#0A1733]">Pay Technician Directly</strong> (Offline upon inspection)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardStep(3)}
                      className="text-xs font-semibold text-[#2B74FF] hover:underline cursor-pointer"
                    >
                      ← Edit Device / Address / Slot
                    </button>
                  </div>

                  {/* Pre-Confirmation Summary & Checklist */}
                  <div className="p-4 rounded-xl bg-[#F3F6FB] border border-[#DDE5F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-[#5A6A85]">Device & Model</div>
                      <div className="font-bold text-[#0A1733] mt-0.5">
                        {resolvedBrand} {resolvedModel}
                      </div>
                      <div className="text-[#2B74FF] font-medium">{repairProblem}</div>
                    </div>
                    <div>
                      <div className="text-[#5A6A85]">Date & Slot</div>
                      <div className="font-bold font-mono text-[#0A1733] mt-0.5">{preferredDate}</div>
                      <div className="text-[#2C3E5D]">{preferredTime}</div>
                    </div>
                    <div>
                      <div className="text-[#5A6A85]">Service Address</div>
                      <div className="font-semibold text-[#0A1733] mt-0.5 line-clamp-2">
                        {formattedServiceAddress}
                      </div>
                      {gpsCoords && (
                        <div className="text-[11px] text-[#2B74FF]">GPS Attached</div>
                      )}
                    </div>
                    <div>
                      <div className="text-[#5A6A85]">Verified Mobile</div>
                      {isPhoneVerified ? (
                        <div className="font-bold font-mono text-emerald-700 mt-0.5 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {profile?.phone}
                        </div>
                      ) : (
                        <div className="font-bold text-red-700 mt-0.5 inline-flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Verification Required
                        </div>
                      )}
                      <div className="text-[#5A6A85]">
                        Photo: {problemPhoto ? 'Attached' : 'Optional (none)'}
                      </div>
                    </div>
                  </div>

                  {/* Inline Demo OTP Gate if customer has no verified phone */}
                  {!isPhoneVerified && (
                    <div className="p-4 sm:p-5 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                      <div className="text-xs font-bold text-amber-900">
                        Please verify your mobile number before confirming your booking (Testing Demo OTP: 123456)
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="flex flex-1">
                          <span className="inline-flex items-center px-3 text-xs font-mono font-semibold text-[#0A1733] bg-white border border-r-0 border-[#C5D1E2] rounded-l-xl">
                            +91
                          </span>
                          <input
                            type="tel"
                            maxLength={10}
                            value={otpPhoneInput}
                            onChange={(e) =>
                              setOtpPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                            }
                            placeholder="10-digit mobile number"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#C5D1E2] rounded-r-xl focus:outline-none focus:border-[#2B74FF]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={handleSendDemoOtp}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#2B74FF] hover:bg-[#1D5FE0] rounded-xl cursor-pointer whitespace-nowrap disabled:opacity-60"
                        >
                          {otpBusy ? 'Sending...' : otpSent ? 'Resend Demo OTP' : 'Send Demo OTP'}
                        </button>
                      </div>

                      {otpSent && (
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            maxLength={6}
                            value={otpCodeInput}
                            onChange={(e) =>
                              setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="Enter 6-digit OTP (123456)"
                            className="flex-1 px-3 py-2 text-sm font-mono tracking-widest bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
                          />
                          <button
                            type="button"
                            disabled={otpBusy}
                            onClick={handleVerifyDemoOtp}
                            className="px-5 py-2 text-xs font-semibold text-white bg-[#0A1733] hover:bg-[#14284E] rounded-xl cursor-pointer whitespace-nowrap disabled:opacity-60"
                          >
                            {otpBusy ? 'Verifying...' : 'Verify & Unlock Booking'}
                          </button>
                        </div>
                      )}

                      {otpMessage && (
                        <div
                          className={`text-xs font-medium px-3 py-2 rounded-lg border ${
                            otpMessage.type === 'success'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-red-50 border-red-200 text-red-900'
                          }`}
                        >
                          {otpMessage.text}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-[#EAF1FF] border border-[#2B74FF]/25 text-xs text-[#0A1733]">
                    Technicians are matched by your device category (<strong>{deviceType}</strong>), issue (<strong>{repairProblem}</strong>), availability, and Haversine GPS distance (nearest first).
                  </div>

                  {matchedTechs.length === 0 ? (
                    <div className="p-8 text-center border border-[#DDE5F0] rounded-xl space-y-2">
                      <p className="text-sm font-semibold text-[#0A1733]">
                        No technician is currently available.
                      </p>
                      <p className="text-xs text-[#5A6A85]">
                        Please check back shortly or launch the demo technician account to test bookings.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {matchedTechs.map((tech) => (
                        <div key={tech.id} className="relative">
                          <TechnicianCard
                            technician={tech}
                            isSaved={savedTechnicianIds.includes(tech.id)}
                            onToggleSave={handleToggleSaveTech}
                            onViewProfile={(t) => setSelectedProfileModal(t)}
                            onBook={(t) => handleConfirmBookingWithTech(t)}
                          />
                          {bookingSubmittingId === tech.id && (
                            <div className="absolute inset-0 bg-white/85 rounded-xl flex items-center justify-center text-xs font-semibold text-[#2B74FF]">
                              Confirming Booking & Saving History...
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: BOOKING HISTORY & LIVE TRACKING */}
          {activeTab === 'bookings' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-6 flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Booking History & Repair Tracking
                  </h1>
                  <p className="text-xs text-slate-600 mt-1">
                    Track real-time status updates as your technician accepts, diagnoses, and completes your repair.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadCustomerData}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Refresh Status
                </button>
              </div>

              {bookings.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600">No bookings recorded yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('book')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg cursor-pointer"
                  >
                    Book a Repair
                  </button>
                </div>
              ) : (
                bookings.map((b) => {
                  const activeStepIdx = timelineSteps.indexOf(b.bookingStatus);
                  const isTerminalNegative =
                    b.bookingStatus === 'Rejected' || b.bookingStatus === 'Cancelled';

                  return (
                    <div
                      key={b.id}
                      className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                        <div>
                          <div className="text-xs font-mono text-slate-500">
                            Booking ID: {b.id.slice(0, 8).toUpperCase()} · {b.paymentMethod}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 mt-1">
                            {b.deviceType}: {b.deviceBrand} {b.deviceModel || ''} —{' '}
                            {b.repairProblem}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1">
                            Assigned Technician:{' '}
                            <strong className="text-slate-900">
                              {b.technician.fullName}
                            </strong>{' '}
                            ({b.technician.serviceArea}, {b.technician.city})
                          </p>
                        </div>
                        <BookingStatusText status={b.bookingStatus} />
                      </div>

                      {/* Progress Timeline */}
                      {!isTerminalNegative && (
                        <div className="grid grid-cols-4 gap-2 pt-1">
                          {timelineSteps.map((stepLabel, idx) => {
                            const reached = activeStepIdx >= idx;
                            return (
                              <div key={stepLabel} className="space-y-1.5">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    reached ? 'bg-emerald-600' : 'bg-slate-200'
                                  }`}
                                />
                                <div
                                  className={`text-xs font-medium ${
                                    reached ? 'text-emerald-800 font-semibold' : 'text-slate-400'
                                  }`}
                                >
                                  {stepLabel}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 pt-2">
                        <div>
                          <span className="font-semibold text-slate-800">
                            Preferred Slot:{' '}
                          </span>
                          <span className="font-mono tabular-nums">
                            {b.preferredDate} · {b.preferredTime}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">
                            Service Address:{' '}
                          </span>
                          <span>{b.customerAddress}</span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="font-semibold text-slate-800">
                            Issue Notes:{' '}
                          </span>
                          <span>{b.problemDescription}</span>
                        </div>
                        {b.customerLatitude && b.customerLongitude && (
                          <div className="sm:col-span-2 text-xs text-[#2B74FF]">
                            <span className="font-semibold">GPS Location Recorded: </span>
                            <span className="font-mono">
                              {b.customerLatitude}, {b.customerLongitude}
                            </span>
                          </div>
                        )}
                        {b.problemPhoto && (
                          <div className="sm:col-span-2 pt-1">
                            <div className="text-xs font-semibold text-slate-800 mb-1.5">
                              Attached Device Photo:
                            </div>
                            <img
                              src={b.problemPhoto}
                              alt={`${b.deviceBrand} ${b.deviceModel || ''}`}
                              className="w-28 h-28 object-cover rounded-xl border border-[#DDE5F0]"
                            />
                          </div>
                        )}
                        {b.technician.shopAddress && (
                          <div className="sm:col-span-2 text-emerald-800">
                            <span className="font-semibold">Workshop Address: </span>
                            {b.technician.shopAddress}{' '}
                            {b.technician.shopContact
                              ? `· Desk: ${b.technician.shopContact}`
                              : ''}
                          </div>
                        )}
                      </div>

                      {/* Cancel Confirmation or Review Actions */}
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          Updated: {new Date(b.updatedAt).toLocaleDateString('en-IN')}
                        </div>

                        <div className="flex items-center gap-2">
                          {(b.bookingStatus === 'Pending' ||
                            b.bookingStatus === 'Accepted') &&
                            (confirmCancelId === b.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-red-700 font-semibold">
                                  Confirm cancel?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCancelBooking(b.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg cursor-pointer"
                                >
                                  Yes, Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  Keep
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(b.id)}
                                className="px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                              >
                                Cancel Booking
                              </button>
                            ))}

                          {b.bookingStatus === 'Completed' && !b.customerReview && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewBookingId(b.id);
                                setReviewRating(5);
                                setReviewText('');
                              }}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5" />
                              <span>Leave Repair Feedback</span>
                            </button>
                          )}

                          {b.customerReview && (
                            <span className="text-xs text-emerald-700 font-semibold">
                              Rated {b.customerRating}/5 ★
                            </span>
                          )}
                        </div>
                      </div>

                      {reviewBookingId === b.id && (
                        <form
                          onSubmit={handleSubmitReview}
                          className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                        >
                          <div className="flex items-center gap-3 text-xs">
                            <label className="font-semibold text-slate-800">
                              Rating (1–5):
                            </label>
                            <select
                              value={reviewRating}
                              onChange={(e) => setReviewRating(Number(e.target.value))}
                              className="px-2.5 py-1 bg-white border border-slate-300 rounded-md font-mono"
                            >
                              {[5, 4, 3, 2, 1].map((r) => (
                                <option key={r} value={r}>
                                  {r} Stars
                                </option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            required
                            value={reviewText}
                            onChange={(e) => setReviewText(e.target.value)}
                            placeholder="Share an honest summary of your completed repair..."
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setReviewBookingId(null)}
                              className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg cursor-pointer"
                            >
                              Submit Feedback
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 4: SAVED TECHNICIANS */}
          {activeTab === 'saved' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h1 className="text-xl font-bold text-slate-900">Saved Technicians</h1>
                <p className="text-xs text-slate-600 mt-1">
                  Quickly access trusted local technicians you have bookmarked.
                </p>
              </div>

              {savedTechObjects.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    You have not bookmarked any technicians yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('book')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg cursor-pointer"
                  >
                    Book a Repair
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {savedTechObjects.map((tech) => (
                    <TechnicianCard
                      key={tech.id}
                      technician={tech}
                      isSaved={true}
                      onToggleSave={handleToggleSaveTech}
                      onViewProfile={(t) => setSelectedProfileModal(t)}
                      onBook={(t) => {
                        setDeviceType(
                          t.deviceSpecialization === 'laptop'
                            ? 'Laptop / Desktop'
                            : 'Mobile Phone'
                        );
                        setMatchedTechs([t]);
                        setWizardStep(3);
                        setActiveTab('book');
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PROFILE & LOCATION MANAGEMENT */}
          {activeTab === 'profile' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6">
              <h1 className="text-xl font-bold text-slate-900">
                Profile & Saved Location
              </h1>

              <form onSubmit={handleSaveProfile} className="space-y-4 max-w-lg">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gender
                  </label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">Not specified</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </form>

              <div className="pt-6 border-t border-slate-200 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#0A1733]">
                    Customer GPS Location &amp; Saved Address
                  </h2>
                  <p className="text-xs text-[#5A6A85] mt-1">
                    Share your device GPS location to auto-detect your full address and calculate accurate distance to nearby repair technicians.
                  </p>
                </div>

                <GpsLocationManager
                  roleMode="customer"
                  buttonLabel="Use My Current Location"
                  confirmLabel="Confirm My Location"
                  saving={savingCustomerGps}
                  initialLocation={{
                    latitude: defaultAddress?.latitude ?? profile?.latitude ?? null,
                    longitude: defaultAddress?.longitude ?? profile?.longitude ?? null,
                    houseNumber: defaultAddress?.houseNo || '',
                    street: defaultAddress?.street || '',
                    locality: defaultAddress?.locality || '',
                    district: defaultAddress?.district || profile?.district || '',
                    city: defaultAddress?.city || profile?.city || '',
                    state: defaultAddress?.state || profile?.state || '',
                    pincode: defaultAddress?.pincode || profile?.pincode || '',
                    country: defaultAddress?.country || profile?.country || 'India',
                    landmark: defaultAddress?.landmark || profile?.landmark || '',
                    formattedAddress:
                      defaultAddress?.formattedAddress ||
                      defaultAddress?.fullAddress ||
                      profile?.formattedAddress ||
                      '',
                    locationUpdatedAt:
                      defaultAddress?.locationUpdatedAt || profile?.locationUpdatedAt || null,
                  }}
                  onConfirmLocation={(loc) => handleConfirmCustomerGpsLocation(loc, true)}
                />
              </div>
            </div>
          )}

          {/* TAB 6: HELP & SUPPORT */}
          {activeTab === 'support' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#DDE5F0] p-6">
                <h1 className="text-xl font-bold text-[#0A1733]">Help & Support</h1>
                <p className="mt-1 text-xs text-[#5A6A85]">
                  Reach our admin desk directly at{' '}
                  <strong className="text-[#0A1733]">{ADMIN_SUPPORT_EMAIL}</strong> or submit your complaint/support ticket below.
                </p>
              </div>
              <ContactSupportSection
                compact
                defaultName={profile?.fullName || ''}
                defaultEmail={profile?.email || ''}
                defaultPhone={profile?.phone || ''}
              />
            </div>
          )}
        </div>
      </div>

      <TechnicianProfileModal
        technician={selectedProfileModal}
        onClose={() => setSelectedProfileModal(null)}
        onBook={(t) => {
          setSelectedProfileModal(null);
          setDeviceType(
            t.deviceSpecialization === 'laptop' ? 'Laptop / Desktop' : 'Mobile Phone'
          );
          setMatchedTechs([t]);
          setWizardStep(3);
          setActiveTab('book');
        }}
      />
    </div>
  );
};
