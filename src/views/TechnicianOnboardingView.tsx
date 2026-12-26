import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  LocateFixed,
  Mail,
  Phone,
  Smartphone,
  Upload,
} from 'lucide-react';
import { apiRequest, compressImageFile } from '../lib/api';
import {
  buildFormattedAddress,
  detectAndReverseGeocode,
  GpsDetectionError,
  INDIAN_CITY_COORDINATES,
} from '../lib/geo';
import { mirrorTechnicianRequestToSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../supabaseClient';
import { EmailConfirmationModal } from '../components/EmailConfirmationModal';
import {
  DAYS_OF_WEEK,
  LAPTOP_REPAIR_PROBLEMS,
  MOBILE_REPAIR_PROBLEMS,
  POPULAR_LAPTOP_BRANDS,
  POPULAR_MOBILE_BRANDS,
} from '../types/marketplace';
import type { AppView } from '../components/Navbar';

interface TechnicianOnboardingViewProps {
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export const TechnicianOnboardingView: React.FC<TechnicianOnboardingViewProps> = ({
  onNavigate,
}) => {
  const {
    isAuthenticated,
    profile,
    syncSupabaseAccount,
    applyOtpLoginBundle,
    refreshAccount,
  } = useAuth();
  const [loadingDemo, setLoadingDemo] = useState(false);

  const [step, setStep] = useState<number>(1);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Step 1: Personal & Verification (Mobile OTP or Email Confirmation)
  const [authChannel, setAuthChannel] = useState<'phone' | 'email'>('phone');
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [mobileDigits, setMobileDigits] = useState(
    profile?.phone ? profile.phone.replace(/^\+91/, '') : ''
  );
  const [password, setPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [phoneVerified, setPhoneVerified] = useState<boolean>(isAuthenticated);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [confirmModalEmail, setConfirmModalEmail] = useState<string | null>(null);
  const [email, setEmail] = useState(profile?.email || '');
  const [gender, setGender] = useState(profile?.gender || '');
  const [profileImage, setProfileImage] = useState<string>('');

  // Step 2: Address & Location
  const [fullAddress, setFullAddress] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [stateName, setStateName] = useState('Karnataka');
  const [pincode, setPincode] = useState('560034');
  const [country, setCountry] = useState('India');
  const [landmark, setLandmark] = useState('');
  const [latitude, setLatitude] = useState<string>('12.9352');
  const [longitude, setLongitude] = useState<string>('77.6245');
  const [serviceRadiusKm, setServiceRadiusKm] = useState<number>(12);
  const [gpsDetecting, setGpsDetecting] = useState(false);
  const [gpsConfirmed, setGpsConfirmed] = useState(false);

  // Step 3: Shop Information
  const [hasShop, setHasShop] = useState<boolean>(true);
  const [shopName, setShopName] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [shopLocation, setShopLocation] = useState('');
  const [shopContact, setShopContact] = useState('');
  const [independentMode, setIndependentMode] = useState<'home_service' | 'both'>(
    'home_service'
  );
  const [independentCoverageAreas, setIndependentCoverageAreas] = useState('');

  // Step 4: Professional Information
  const [experienceYears, setExperienceYears] = useState<number>(4);
  const [professionalDescription, setProfessionalDescription] = useState('');
  const [deviceSpecialization, setDeviceSpecialization] = useState<
    'mobile' | 'laptop' | 'both'
  >('both');
  const [selectedBrands, setSelectedBrands] = useState<string[]>([
    'Samsung',
    'Apple',
    'OnePlus',
    'Dell',
    'HP',
  ]);
  const [customBrands, setCustomBrands] = useState('');
  const [mobileProblems, setMobileProblems] = useState<string[]>([
    'Screen damage',
    'Battery replacement',
    'Charging port issue',
  ]);
  const [laptopProblems, setLaptopProblems] = useState<string[]>([
    'Display problem',
    'Battery problem',
    'Performance issue',
  ]);
  const [skills, setSkills] = useState(
    'Display replacement, battery diagnostics, charging port micro-soldering'
  );

  // Step 5: Availability
  const [workingDays, setWorkingDays] = useState<string[]>([
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]);
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('19:30');
  const [breakTime, setBreakTime] = useState('13:30 - 14:15');
  const [isAvailable, setIsAvailable] = useState<boolean>(true);

  const formattedPhone = `+91${mobileDigits.replace(/\D/g, '')}`;

  const handleSendOtp = async () => {
    setError(null);
    setOtpNotice(null);
    if (!fullName.trim()) {
      setError('Please enter your full name before requesting OTP.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address before requesting OTP.');
      return;
    }
    if (!/^\d{10}$/.test(mobileDigits)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        phone: formattedPhone,
        options: {
          data: {
            full_name: fullName.trim(),
            email: email.trim(),
            phone: formattedPhone,
            role: 'technician',
          },
        },
      });
      if (otpError) {
        setError(otpError.message);
        return;
      }
      setOtpSent(true);
      setOtpCode('');
      setOtpNotice(
        `OTP request accepted for ${formattedPhone}. Check your SMS inbox and enter the 6-digit code before it expires (usually 60s).`
      );
    } catch (err: any) {
      setError(err.message || 'Could not send verification OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    const cleanedOtp = otpCode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError('Enter the exact 6-digit OTP code.');
      return;
    }
    setSubmitting(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        phone: formattedPhone,
        token: cleanedOtp,
        type: 'sms',
      });
      if (verifyError) {
        setError(verifyError.message || 'Invalid or expired OTP. Please try again.');
        return;
      }
      if (!data?.session) {
        setError('Invalid or expired OTP. Please try again.');
        return;
      }
      const bundle = await syncSupabaseAccount(data.user, 'technician');
      setPhoneVerified(true);
      if (bundle?.technicianProfile) {
        onNavigate('technician-dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignUp = async () => {
    setError(null);
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('A valid email address is required.');
      return;
    }
    if (!/^\d{10}$/.test(mobileDigits)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: formattedPhone,
            role: 'technician',
          },
        },
      });
      if (signUpError) {
        setError(signUpError.message);
        return;
      }
      if (data?.session) {
        await supabase.auth.signOut();
      }
      setConfirmModalEmail(normalizedEmail);
    } catch (err: any) {
      setError(err.message || 'Email signup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 360);
      setProfileImage(compressed);
    } catch (err: any) {
      setError(err.message || 'Failed to process profile photograph.');
    }
  };

  const handleDetectGps = async () => {
    setGpsDetecting(true);
    setError(null);
    setGpsConfirmed(false);
    try {
      const detected = await detectAndReverseGeocode();
      if (detected.latitude !== null) setLatitude(detected.latitude.toFixed(6));
      if (detected.longitude !== null) setLongitude(detected.longitude.toFixed(6));
      if (detected.locality) setServiceArea(detected.locality);
      if (detected.district) setDistrict(detected.district);
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.pincode) setPincode(detected.pincode);
      if (detected.country) setCountry(detected.country);
      if (detected.landmark) setLandmark(detected.landmark);
      const formatted = detected.formattedAddress || buildFormattedAddress(detected);
      if (formatted) setFullAddress(formatted);
    } catch (err: any) {
      if (err instanceof GpsDetectionError) {
        if (err.latitude !== undefined) setLatitude(err.latitude.toFixed(6));
        if (err.longitude !== undefined) setLongitude(err.longitude.toFixed(6));
        setError(err.message);
      } else {
        setError(
          'Could not read GPS coordinates. Enter your address and pincode manually below.'
        );
      }
    } finally {
      setGpsDetecting(false);
    }
  };

  const toggleItem = (list: string[], item: string, setter: (v: string[]) => void) => {
    if (list.includes(item)) {
      setter(list.filter((i) => i !== item));
    } else {
      setter([...list, item]);
    }
  };

  const validateCurrentStep = (): boolean => {
    setError(null);
    if (step === 1) {
      if (!fullName.trim() || !gender.trim() || !email.trim() || !profileImage) {
        setError(
          'All personal fields are required: Full Name, Gender, Email Address, and Profile Photograph.'
        );
        return false;
      }
      if (!/^\d{10}$/.test(mobileDigits)) {
        setError('Please enter a valid 10-digit Indian mobile number.');
        return false;
      }
      if (!phoneVerified && !isAuthenticated) {
        setError('Please verify your mobile number via OTP or confirm your email account before continuing.');
        return false;
      }
    }
    if (step === 2) {
      if (!fullAddress.trim() || !serviceArea.trim() || !city.trim() || !stateName.trim()) {
        setError('Please complete your address, locality, city, and state.');
        return false;
      }
      if (!/^\d{6}$/.test(pincode.trim())) {
        setError('Please enter a valid 6-digit Indian pincode.');
        return false;
      }
    }
    if (step === 3) {
      if (
        hasShop &&
        (!shopName.trim() ||
          !shopLocation.trim() ||
          !shopAddress.trim() ||
          !shopContact.trim())
      ) {
        setError(
          'All shop fields are required: Shop Name, Shop Locality/Landmark, Complete Shop Address, and Shop Contact Details.'
        );
        return false;
      }
      if (!hasShop && !independentCoverageAreas.trim()) {
        setError('Please specify the neighbourhoods / areas where you provide repairs.');
        return false;
      }
    }
    if (step === 4) {
      if (!professionalDescription.trim() || !skills.trim()) {
        setError('Please provide a short professional description and your repair skills.');
        return false;
      }
    }
    if (step === 5) {
      if (workingDays.length === 0 || !breakTime.trim()) {
        setError('Please select at least one working day and enter your break time.');
        return false;
      }
    }
    return true;
  };

  const handleFinalSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const combinedBrands = [
        ...selectedBrands,
        ...customBrands
          .split(',')
          .map((b) => b.trim())
          .filter(Boolean),
      ].join(', ');

      const effectiveServiceArea =
        !hasShop && independentCoverageAreas.trim()
          ? `${serviceArea.trim()} (${independentCoverageAreas.trim()})`
          : serviceArea.trim();

      const res = await apiRequest<{ message: string }>('/api/technician/onboard', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: /^\d{10}$/.test(mobileDigits) ? formattedPhone : undefined,
          email: email.trim() || undefined,
          gender: gender || undefined,
          profileImage: profileImage || undefined,
          fullAddress: fullAddress.trim(),
          formattedAddress: fullAddress.trim(),
          serviceArea: effectiveServiceArea,
          district: district.trim() || undefined,
          city: city.trim(),
          state: stateName.trim(),
          pincode: pincode.trim(),
          country: country.trim() || 'India',
          landmark: landmark.trim() || undefined,
          latitude: latitude ? Number(latitude) : null,
          longitude: longitude ? Number(longitude) : null,
          serviceRadiusKm,
          hasShop,
          shopName: hasShop ? shopName.trim() : undefined,
          shopAddress: hasShop ? shopAddress.trim() : undefined,
          shopLocation: hasShop ? shopLocation.trim() || serviceArea.trim() : undefined,
          shopContact: hasShop ? shopContact.trim() : undefined,
          serviceMode: hasShop ? 'both' : independentMode,
          experienceYears,
          professionalDescription: professionalDescription.trim(),
          deviceSpecialization,
          skills: skills.trim(),
          supportedBrands: combinedBrands || 'Samsung, Apple, Dell, HP',
          mobileProblems,
          laptopProblems,
          workingDays,
          startTime,
          endTime,
          breakTime: breakTime.trim() || undefined,
          isAvailable,
        }),
      });

      void mirrorTechnicianRequestToSupabase({
        fullName: fullName.trim(),
        phone: /^\d{10}$/.test(mobileDigits) ? formattedPhone : undefined,
        email: email.trim() || undefined,
        gender: gender || undefined,
        fullAddress: fullAddress.trim(),
        serviceArea: effectiveServiceArea,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        serviceRadiusKm,
        hasShop,
        shopName: hasShop ? shopName.trim() : undefined,
        shopAddress: hasShop ? shopAddress.trim() : undefined,
        shopLocation: hasShop ? shopLocation.trim() || serviceArea.trim() : undefined,
        shopContact: hasShop ? shopContact.trim() : undefined,
        serviceMode: hasShop ? 'both' : independentMode,
        experienceYears,
        professionalDescription: professionalDescription.trim(),
        deviceSpecialization,
        skills: skills.trim(),
        profileImage: profileImage || undefined,
        breakTime: breakTime.trim() || undefined,
        isAvailable,
      });

      await refreshAccount();
      setSubmittedMessage(
        res.message ||
          'Your technician profile has been submitted successfully. Your account is awaiting administrator approval.'
      );
    } catch (err: any) {
      setError(err.message || 'Could not submit technician application.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedMessage) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-5">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900">Application Submitted</h1>
          <p className="text-sm text-slate-700 leading-relaxed font-medium">
            {submittedMessage}
          </p>
          <p className="text-xs text-slate-500">
            Initial verification status: <strong className="text-amber-700">Pending</strong>. Once an administrator approves your profile, customers in your service radius will be able to discover and book you.
          </p>
          <div className="pt-3 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('technician-dashboard')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
            >
              Open Technician Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stepTitles = [
    '01. Personal Info',
    '02. Location & Radius',
    '03. Shop Details',
    '04. Repair Skills',
    '05. Working Hours',
    '06. Review & Submit',
  ];

  const brandChoices = Array.from(
    new Set([
      ...(deviceSpecialization !== 'laptop' ? POPULAR_MOBILE_BRANDS : []),
      ...(deviceSpecialization !== 'mobile' ? POPULAR_LAPTOP_BRANDS : []),
    ])
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={loadingDemo}
            onClick={async () => {
              setError(null);
              setLoadingDemo(true);
              try {
                const res = await apiRequest<any>('/api/auth/demo-technician', {
                  method: 'POST',
                });
                applyOtpLoginBundle(res.sessionToken, {
                  profile: res.profile,
                  addresses: res.addresses || [],
                  technicianProfile: res.technicianProfile || null,
                  savedTechnicianIds: res.savedTechnicianIds || [],
                });
                window.history.pushState({}, '', '/technician');
                onNavigate('technician-dashboard');
              } catch (err: any) {
                setError(
                  err?.message || 'Could not open demo technician dashboard.'
                );
              } finally {
                setLoadingDemo(false);
              }
            }}
            className="px-3.5 py-1.5 rounded-lg bg-[#0A1733] hover:bg-[#172744] text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loadingDemo ? 'Opening Demo...' : 'Preview Demo Dashboard'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('customer-auth', 'technician-login')}
            className="text-xs font-semibold text-[#2B74FF] hover:underline cursor-pointer"
          >
            Already registered? Technician Login
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8">
        <div className="pb-6 border-b border-slate-200">
          <h1 className="text-2xl font-bold text-[#0A1733]">
            Join FIXONIX as a Repair Technician
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Complete the 6-step onboarding profile to receive nearby mobile and laptop repair requests.
          </p>

          {/* Stepper Bar */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-6 gap-2">
            {stepTitles.map((label, index) => {
              const stepNum = index + 1;
              const active = stepNum === step;
              const done = stepNum < step;
              return (
                <div
                  key={label}
                  className={`px-2.5 py-2 rounded-lg text-xs font-semibold border ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : done
                      ? 'border-slate-300 bg-slate-50 text-slate-800'
                      : 'border-slate-200 text-slate-400'
                  }`}
                >
                  {label}
                </div>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* STEP 1: Personal Information */}
        {step === 1 && (
          <div className="py-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rajesh Sharma"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender *
                </label>
                <select
                  required
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="workshop@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Profile Photograph *
                </label>
                <label className="flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0A1733] bg-[#F3F6FB] hover:bg-[#EAF1FF] border border-[#C5D1E2] rounded-lg cursor-pointer">
                  <Upload className="w-4 h-4 text-[#2B74FF]" />
                  <span>{profileImage ? 'Photo Attached (Change)' : 'Upload Photo *'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    required
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Verification Box: Mobile OTP or Email Confirmation */}
            <div className="p-4 rounded-xl border border-[#DDE5F0] bg-[#F3F6FB] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#0A1733]">
                  Account Verification (Mobile OTP or Email Confirmation) *
                </div>
                {(phoneVerified || isAuthenticated) && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B74FF]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Identity Verified</span>
                  </span>
                )}
              </div>

              {!phoneVerified && !isAuthenticated ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthChannel('phone');
                        setError(null);
                      }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        authChannel === 'phone'
                          ? 'bg-[#EAF1FF] border-[#2B74FF] text-[#0A1733]'
                          : 'bg-white border-[#DDE5F0] text-[#5A6A85]'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#2B74FF]" />
                      <span>Mobile OTP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthChannel('email');
                        setError(null);
                      }}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        authChannel === 'email'
                          ? 'bg-[#EAF1FF] border-[#2B74FF] text-[#0A1733]'
                          : 'bg-white border-[#DDE5F0] text-[#5A6A85]'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5 text-[#2B74FF]" />
                      <span>Email Verification</span>
                    </button>
                  </div>

                  <div className="flex flex-1 gap-2">
                    <span className="px-3 py-2 text-sm font-mono bg-white border border-[#C5D1E2] text-[#0A1733] rounded-lg">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={mobileDigits}
                      onChange={(e) =>
                        setMobileDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile number *"
                      className="flex-1 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#C5D1E2] text-[#0A1733] rounded-lg focus:outline-none focus:border-[#2B74FF]"
                    />
                  </div>

                  {authChannel === 'phone' ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSendOtp}
                        className="w-full sm:w-auto px-4 py-2 bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{otpSent ? 'Resend OTP' : 'Send Verification OTP'}</span>
                      </button>

                      {otpNotice && (
                        <p className="text-xs text-[#1A58D6] font-medium">{otpNotice}</p>
                      )}

                      {otpSent && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) =>
                              setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="Enter 6-digit OTP"
                            className="flex-1 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#C5D1E2] text-[#0A1733] rounded-lg focus:outline-none focus:border-[#2B74FF]"
                          />
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleVerifyOtp}
                            className="px-4 py-2 bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors"
                          >
                            Verify OTP
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-3">
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create password (min. 6 characters) *"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] rounded-lg focus:outline-none focus:border-[#2B74FF]"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleEmailSignUp}
                        className="px-4 py-2 bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Send Confirmation Email</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#5A6A85] font-semibold mb-1">
                      Contact Mobile Number (+91) *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={mobileDigits}
                      onChange={(e) =>
                        setMobileDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="9876543210"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#C5D1E2] text-[#0A1733] rounded-lg focus:outline-none focus:border-[#2B74FF]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: Address & Location */}
        {step === 2 && (
          <div className="py-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Complete Base Address * (Kept private — never displayed publicly)
              </label>
              <input
                type="text"
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="Building, Street, Landmark"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Area / Locality *
                </label>
                <input
                  type="text"
                  value={serviceArea}
                  onChange={(e) => setServiceArea(e.target.value)}
                  placeholder="e.g. Koramangala"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City *
                </label>
                <input
                  type="text"
                  list="tech-cities"
                  value={city}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCity(val);
                    const matched = INDIAN_CITY_COORDINATES.find(
                      (c) => c.city.toLowerCase() === val.toLowerCase()
                    );
                    if (matched) {
                      setStateName(matched.state);
                      setLatitude(String(matched.latitude));
                      setLongitude(String(matched.longitude));
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <datalist id="tech-cities">
                  {INDIAN_CITY_COORDINATES.map((c) => (
                    <option key={c.city} value={c.city} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  State *
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pincode (6 digits) *
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Latitude
                </label>
                <input
                  type="text"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Longitude
                </label>
                <input
                  type="text"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  District
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="e.g. Bengaluru Urban"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Landmark <span className="font-normal text-slate-500">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Near Metro Station"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="India"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={gpsDetecting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2B74FF] hover:bg-[#1D5FE0] rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-4 h-4" />
                  <span>
                    {gpsDetecting ? 'Detecting GPS & Address...' : 'Detect My Current Location'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setGpsConfirmed(true)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    gpsConfirmed
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {gpsConfirmed ? 'Location Confirmed' : 'Confirm My Location'}
                </button>
              </div>

              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-700">
                  Service Radius (km):
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={serviceRadiusKm}
                  onChange={(e) => setServiceRadiusKm(Number(e.target.value) || 10)}
                  className="w-20 px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Shop Information */}
        {step === 3 && (
          <div className="py-6 space-y-5">
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-3">
                Do you have a physical repair shop?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setHasShop(true)}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    hasShop
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900">
                    Yes, I have a shop
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Customers can visit my shop or request local pickup/doorstep repair
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setHasShop(false)}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    !hasShop
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900">
                    No, I work independently
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    I travel to customer locations or provide home-visit repair services
                  </div>
                </button>
              </div>
            </div>

            {hasShop ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Shop Name *
                    </label>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="e.g. Metro Mobile & Laptop Care"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Shop Locality / Landmark
                    </label>
                    <input
                      type="text"
                      value={shopLocation}
                      onChange={(e) => setShopLocation(e.target.value)}
                      placeholder="e.g. Near Metro Pillar 42"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Complete Shop Address *
                  </label>
                  <input
                    type="text"
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder="Shop No., Commercial Complex, Main Road"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Shop Contact Details * (shared only on accepted bookings)
                    </label>
                    <input
                      type="text"
                      required
                      value={shopContact}
                      onChange={(e) => setShopContact(e.target.value)}
                      placeholder="Landline or desk number"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preferred Service Mode
                  </label>
                  <select
                    value={independentMode}
                    onChange={(e) =>
                      setIndependentMode(e.target.value as 'home_service' | 'both')
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="home_service">
                      Home-Service / Doorstep Repair at Customer Location
                    </option>
                    <option value="both">
                      Doorstep Repair & Scheduled Customer Drop-off
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Neighbourhoods / Areas Where Repairs Are Provided *
                  </label>
                  <input
                    type="text"
                    value={independentCoverageAreas}
                    onChange={(e) => setIndependentCoverageAreas(e.target.value)}
                    placeholder="e.g. Indiranagar, Domlur, HSR Layout, Koramangala"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Professional Information */}
        {step === 4 && (
          <div className="py-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Total Work Experience (Years) *
                </label>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Repair Category *
                </label>
                <select
                  value={deviceSpecialization}
                  onChange={(e) =>
                    setDeviceSpecialization(
                      e.target.value as 'mobile' | 'laptop' | 'both'
                    )
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="both">Both Mobile & Laptop Repair</option>
                  <option value="mobile">Mobile Phone Repair Only</option>
                  <option value="laptop">Laptop / Desktop Repair Only</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Short Professional Description *
              </label>
              <textarea
                rows={3}
                value={professionalDescription}
                onChange={(e) => setProfessionalDescription(e.target.value)}
                placeholder="Describe your background, diagnostic approach, and turnaround times..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Skills & Specializations *
              </label>
              <input
                type="text"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="e.g. OLED screen swap, motherboard chip-level diagnostics, SSD upgrades"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Supported Brands
              </label>
              <div className="flex flex-wrap gap-2">
                {brandChoices.map((brand) => {
                  const active = selectedBrands.includes(brand);
                  return (
                    <button
                      key={brand}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedBrands, brand, setSelectedBrands)
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {brand}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={customBrands}
                onChange={(e) => setCustomBrands(e.target.value)}
                placeholder="Additional brands (comma-separated, e.g. Vivo, Realme)"
                className="mt-2 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            {(deviceSpecialization === 'mobile' ||
              deviceSpecialization === 'both') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Mobile Repair Problems Handled
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MOBILE_REPAIR_PROBLEMS.map((prob) => (
                    <label
                      key={prob}
                      className="flex items-center gap-2 text-xs text-slate-700 p-2 rounded-lg border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={mobileProblems.includes(prob)}
                        onChange={() =>
                          toggleItem(mobileProblems, prob, setMobileProblems)
                        }
                        className="accent-emerald-600"
                      />
                      <span>{prob}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {(deviceSpecialization === 'laptop' ||
              deviceSpecialization === 'both') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Laptop Repair Problems Handled
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {LAPTOP_REPAIR_PROBLEMS.map((prob) => (
                    <label
                      key={prob}
                      className="flex items-center gap-2 text-xs text-slate-700 p-2 rounded-lg border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={laptopProblems.includes(prob)}
                        onChange={() =>
                          toggleItem(laptopProblems, prob, setLaptopProblems)
                        }
                        className="accent-emerald-600"
                      />
                      <span>{prob}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: Availability */}
        {step === 5 && (
          <div className="py-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Working Days *
              </label>
              <div className="flex flex-wrap gap-2">
                {DAYS_OF_WEEK.map((day) => {
                  const selected = workingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleItem(workingDays, day, setWorkingDays)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Start Time *
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  End Time *
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Break Time *
                </label>
                <input
                  type="text"
                  required
                  value={breakTime}
                  onChange={(e) => setBreakTime(e.target.value)}
                  placeholder="e.g. 13:30 - 14:15"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Currently Accepting Bookings
                </div>
                <div className="text-xs text-slate-600">
                  You can toggle this anytime from your Technician Dashboard
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAvailable((prev) => !prev)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  isAvailable
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {isAvailable ? 'Yes, Accepting' : 'No, Paused'}
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: Review & Submit */}
        {step === 6 && (
          <div className="py-6 space-y-4 text-sm">
            <h2 className="text-base font-bold text-slate-900">
              Review Your Technician Registration Details
            </h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="pt-1">
                <span className="font-semibold text-slate-800">Personal: </span>
                <span>
                  {fullName} · {mobileDigits ? formattedPhone : 'Google Verified'}{' '}
                  {email ? `· ${email}` : ''}
                </span>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-slate-800">Location & Radius: </span>
                <span>
                  {serviceArea}, {city}, {stateName} ({pincode}) · Up to{' '}
                  {serviceRadiusKm} km
                </span>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-slate-800">Shop / Mode: </span>
                <span>
                  {hasShop
                    ? `Shop: ${shopName} (${shopAddress})`
                    : `Independent (${independentMode}) · Areas: ${independentCoverageAreas || serviceArea}`}
                </span>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-slate-800">Experience & Skills: </span>
                <span>
                  {experienceYears} yrs · {deviceSpecialization.toUpperCase()} · {skills}
                </span>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-slate-800">Brands: </span>
                <span>{selectedBrands.join(', ')}</span>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-slate-800">Working Schedule: </span>
                <span>
                  {workingDays.join(', ')} ({startTime} – {endTime}) · Accepting:{' '}
                  {isAvailable ? 'Yes' : 'No'}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Upon submission, your verification status will be set to <strong>Pending</strong> until reviewed by an authorized platform administrator.
            </p>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="pt-5 border-t border-slate-200 flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Previous Step
            </button>
          ) : (
            <div />
          )}

          {step < 6 ? (
            <button
              type="button"
              onClick={() => {
                if (validateCurrentStep()) setStep((s) => s + 1);
              }}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
            >
              Next Step
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleFinalSubmit}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting Application...' : 'Submit Technician Profile'}
            </button>
          )}
        </div>
      </div>

      <EmailConfirmationModal
        isOpen={Boolean(confirmModalEmail)}
        email={confirmModalEmail || ''}
        title="Confirm your technician email"
        message="FIXONIX has sent a confirmation email to your mail ID. Please confirm your email address, then log in as a Technician to continue onboarding."
        buttonLabel="Go to Technician Login"
        onConfirm={() => {
          setConfirmModalEmail(null);
          onNavigate('customer-auth', 'technician-login');
        }}
        onClose={() => setConfirmModalEmail(null)}
      />
    </div>
  );
};
