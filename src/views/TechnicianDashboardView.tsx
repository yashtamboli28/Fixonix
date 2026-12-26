import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Settings,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  buildFormattedAddress,
  type StructuredGpsLocation,
} from '../lib/geo';
import { mirrorTechnicianLocationToSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  DAYS_OF_WEEK,
  LAPTOP_REPAIR_PROBLEMS,
  MOBILE_REPAIR_PROBLEMS,
  type TechnicianBooking,
} from '../types/marketplace';
import {
  BookingStatusText,
  VerificationStatusText,
} from '../components/StatusIndicator';
import { GpsLocationManager } from '../components/GpsLocationManager';
import type { AppView } from '../components/Navbar';

interface TechnicianDashboardViewProps {
  onLogout?: () => Promise<void>;
  onNavigate: (view: AppView) => void;
}

type TechTab =
  | 'overview'
  | 'new'
  | 'accepted'
  | 'ongoing'
  | 'completed'
  | 'rejected'
  | 'availability'
  | 'services';

export const TechnicianDashboardView: React.FC<TechnicianDashboardViewProps> = ({
  onLogout,
  onNavigate,
}) => {
  const { profile, technicianProfile, refreshAccount, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<TechTab>('overview');
  const [bookings, setBookings] = useState<TechnicianBooking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [checkingApproval, setCheckingApproval] = useState(false);

  // Availability form state
  const [workingDays, setWorkingDays] = useState<string[]>(
    technicianProfile?.availability
      .filter((a) => a.isAvailable)
      .map((a) => a.dayOfWeek) || [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ]
  );
  const [startTime, setStartTime] = useState<string>(
    technicianProfile?.availability[0]?.startTime || '09:30'
  );
  const [endTime, setEndTime] = useState<string>(
    technicianProfile?.availability[0]?.endTime || '19:30'
  );
  const [breakTime, setBreakTime] = useState<string>(
    technicianProfile?.breakTime || ''
  );
  const [isAvailable, setIsAvailable] = useState<boolean>(
    technicianProfile?.isAvailable ?? true
  );

  // Service & Profile management state
  const [experienceYears, setExperienceYears] = useState<number>(
    technicianProfile?.experienceYears ?? 3
  );
  const [professionalDescription, setProfessionalDescription] = useState<string>(
    technicianProfile?.professionalDescription || ''
  );
  const [skills, setSkills] = useState<string>(technicianProfile?.skills || '');
  const [serviceArea, setServiceArea] = useState<string>(
    technicianProfile?.serviceArea || ''
  );
  const [serviceRadiusKm, setServiceRadiusKm] = useState<number>(
    technicianProfile?.serviceRadiusKm ?? 12
  );
  const [deviceSpecialization, setDeviceSpecialization] = useState<
    'mobile' | 'laptop' | 'both'
  >(
    (technicianProfile?.deviceSpecialization as 'mobile' | 'laptop' | 'both') ||
      'both'
  );
  const [supportedBrands, setSupportedBrands] = useState<string>(
    technicianProfile?.services[0]?.supportedBrands ||
      'Samsung, Apple, OnePlus, Dell, HP'
  );
  const [mobileProblems, setMobileProblems] = useState<string[]>(
    technicianProfile?.services
      .find((s) => s.deviceType.includes('Mobile'))
      ?.repairCategory.split(',')
      .map((c) => c.trim())
      .filter(Boolean) || ['Screen damage', 'Battery replacement']
  );
  const [laptopProblems, setLaptopProblems] = useState<string[]>(
    technicianProfile?.services
      .find((s) => s.deviceType.includes('Laptop'))
      ?.repairCategory.split(',')
      .map((c) => c.trim())
      .filter(Boolean) || ['Display problem', 'Battery problem']
  );
  const [hasShop, setHasShop] = useState<boolean>(technicianProfile?.hasShop ?? false);
  const [shopName, setShopName] = useState<string>(technicianProfile?.shopName || '');
  const [shopAddress, setShopAddress] = useState<string>(
    technicianProfile?.shopAddress || ''
  );
  const [shopLocation, setShopLocation] = useState<string>(
    technicianProfile?.shopLocation || ''
  );
  const [shopContact, setShopContact] = useState<string>(
    technicianProfile?.shopContact || ''
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingTechGps, setSavingTechGps] = useState(false);
  const [savingShopGps, setSavingShopGps] = useState(false);

  useEffect(() => {
    if (!technicianProfile) return;
    setServiceArea(technicianProfile.serviceArea || '');
    setServiceRadiusKm(technicianProfile.serviceRadiusKm ?? 12);
    setHasShop(Boolean(technicianProfile.hasShop));
    setShopName(technicianProfile.shopName || '');
    setShopAddress(technicianProfile.shopAddress || '');
    setShopLocation(technicianProfile.shopLocation || '');
    setShopContact(technicianProfile.shopContact || '');
  }, [technicianProfile]);

  const loadAssignedBookings = useCallback(async () => {
    if (!technicianProfile?.id) {
      setLoadingBookings(false);
      return;
    }
    setLoadingBookings(true);
    try {
      const res = await apiRequest<{ bookings: TechnicianBooking[] }>(
        '/api/technician/bookings'
      );
      setBookings(res.bookings || []);
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Could not load assigned repair requests.',
      });
    } finally {
      setLoadingBookings(false);
    }
  }, [technicianProfile?.id]);

  useEffect(() => {
    void refreshAccount();
  }, [refreshAccount]);

  useEffect(() => {
    if (technicianProfile?.id) {
      void loadAssignedBookings();
    } else {
      setLoadingBookings(false);
    }
  }, [technicianProfile?.id, loadAssignedBookings]);

  const handleCheckApprovalStatus = async () => {
    setCheckingApproval(true);
    setNotice(null);
    try {
      const updated = await refreshAccount();
      const status = updated?.technicianProfile?.verificationStatus;
      if (status === 'approved') {
        setNotice({
          type: 'success',
          text: 'Your technician account is approved and now visible to customers.',
        });
      } else if (status === 'rejected') {
        setNotice({
          type: 'error',
          text: 'Your technician application was marked rejected. Contact ytamboli943@gmail.com for help.',
        });
      } else {
        setNotice({
          type: 'success',
          text: 'Status checked: still pending administrator approval.',
        });
      }
    } finally {
      setCheckingApproval(false);
    }
  };

  if (!technicianProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-xl border border-slate-200 p-8 space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Complete Your Technician Onboarding
          </h1>
          <p className="text-sm text-slate-600">
            Your account does not have a technician workshop/service profile yet. Complete the 6-step form to start receiving customer bookings.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('technician-onboarding')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
          >
            Start Technician Registration
          </button>
        </div>
      </div>
    );
  }

  const handleStatusUpdate = async (
    bookingId: string,
    nextStatus: 'Accepted' | 'Rejected' | 'In Progress' | 'Completed'
  ) => {
    setUpdatingBookingId(bookingId);
    setNotice(null);
    try {
      await apiRequest(`/api/technician/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadAssignedBookings();
      setNotice({
        type: 'success',
        text: `Booking status updated to "${nextStatus}". Customer dashboard has been updated.`,
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err.message || 'Could not update booking status.',
      });
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      await apiRequest('/api/technician/settings', {
        method: 'PUT',
        body: JSON.stringify({
          workingDays,
          startTime,
          endTime,
          breakTime,
          isAvailable,
        }),
      });
      await refreshAccount();
      setNotice({
        type: 'success',
        text: 'Working hours and live booking availability saved.',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err.message || 'Could not save availability.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveServicesProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      await apiRequest('/api/technician/settings', {
        method: 'PUT',
        body: JSON.stringify({
          experienceYears,
          professionalDescription,
          skills,
          serviceArea,
          serviceRadiusKm,
          deviceSpecialization,
          supportedBrands,
          mobileProblems,
          laptopProblems,
          hasShop,
          shopName: hasShop ? shopName.trim() : null,
          shopAddress: hasShop ? shopAddress.trim() : null,
          shopLocation: hasShop ? shopLocation.trim() : null,
          shopContact: hasShop ? shopContact.trim() : null,
        }),
      });
      await refreshAccount();
      setNotice({
        type: 'success',
        text: 'Technician profile, shop settings, and repair capabilities saved.',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err.message || 'Failed to save service capabilities.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmTechnicianGps = async (loc: StructuredGpsLocation) => {
    if (!technicianProfile) return;
    setSavingTechGps(true);
    setNotice(null);
    try {
      const formatted = loc.formattedAddress || buildFormattedAddress(loc);
      const nextArea = loc.locality.trim() || serviceArea || technicianProfile.serviceArea;
      const lat = loc.latitude ?? technicianProfile.latitude;
      const lng = loc.longitude ?? technicianProfile.longitude;

      await apiRequest('/api/technician/settings', {
        method: 'PUT',
        body: JSON.stringify({
          fullAddress: formatted,
          formattedAddress: formatted,
          serviceArea: nextArea,
          district: loc.district,
          city: loc.city,
          state: loc.state,
          pincode: loc.pincode,
          country: loc.country || 'India',
          landmark: loc.landmark,
          latitude: lat,
          longitude: lng,
        }),
      });

      void mirrorTechnicianLocationToSupabase({
        fullAddress: formatted,
        formattedAddress: formatted,
        serviceArea: nextArea,
        district: loc.district,
        city: loc.city,
        state: loc.state,
        pincode: loc.pincode,
        country: loc.country || 'India',
        landmark: loc.landmark,
        latitude: lat,
        longitude: lng,
      });

      setServiceArea(nextArea);
      await refreshAccount();
      setNotice({
        type: 'success',
        text: 'Your technician GPS coordinates and service location have been confirmed and updated.',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Failed to confirm technician location.',
      });
      throw err;
    } finally {
      setSavingTechGps(false);
    }
  };

  const handleConfirmShopGps = async (loc: StructuredGpsLocation) => {
    if (!technicianProfile) return;
    setSavingShopGps(true);
    setNotice(null);
    try {
      const formattedShop = loc.formattedAddress || buildFormattedAddress(loc);
      const nextShopLocality =
        loc.landmark || loc.locality || shopLocation || loc.city;

      await apiRequest('/api/technician/settings', {
        method: 'PUT',
        body: JSON.stringify({
          hasShop: true,
          shopName: shopName.trim() || technicianProfile.shopName || 'Repair Workshop',
          shopAddress: formattedShop,
          shopLocation: nextShopLocality,
          shopContact: shopContact.trim() || technicianProfile.shopContact || null,
          shopLatitude: loc.latitude,
          shopLongitude: loc.longitude,
        }),
      });

      void mirrorTechnicianLocationToSupabase({
        fullAddress: technicianProfile.fullAddress || technicianProfile.serviceArea,
        formattedAddress:
          technicianProfile.formattedAddress || technicianProfile.fullAddress || '',
        serviceArea: technicianProfile.serviceArea,
        district: technicianProfile.district || undefined,
        city: technicianProfile.city,
        state: technicianProfile.state,
        pincode: technicianProfile.pincode,
        country: technicianProfile.country || 'India',
        landmark: technicianProfile.landmark || undefined,
        latitude: technicianProfile.latitude,
        longitude: technicianProfile.longitude,
        hasShop: true,
        shopName: shopName.trim() || technicianProfile.shopName || 'Repair Workshop',
        shopAddress: formattedShop,
        shopLocation: nextShopLocality,
        shopContact: shopContact.trim() || technicianProfile.shopContact || null,
        shopLatitude: loc.latitude ?? null,
        shopLongitude: loc.longitude ?? null,
      });

      setHasShop(true);
      setShopAddress(formattedShop);
      setShopLocation(nextShopLocality);
      await refreshAccount();
      setNotice({
        type: 'success',
        text: 'Separate shop location and GPS coordinates saved successfully.',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Failed to save shop GPS location.',
      });
      throw err;
    } finally {
      setSavingShopGps(false);
    }
  };

  const toggleItem = (
    list: string[],
    item: string,
    setter: (v: string[]) => void
  ) => {
    if (list.includes(item)) {
      setter(list.filter((i) => i !== item));
    } else {
      setter([...list, item]);
    }
  };

  const newRequests = bookings.filter((b) => b.bookingStatus === 'Pending');
  const acceptedBookings = bookings.filter((b) => b.bookingStatus === 'Accepted');
  const ongoingRepairs = bookings.filter((b) => b.bookingStatus === 'In Progress');
  const completedRepairs = bookings.filter((b) => b.bookingStatus === 'Completed');
  const rejectedCancelled = bookings.filter(
    (b) => b.bookingStatus === 'Rejected' || b.bookingStatus === 'Cancelled'
  );

  const renderBookingsSection = (title: string, items: TechnicianBooking[]) => (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
            {items.length} booking{items.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadAssignedBookings}
          className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
        >
          Refresh Requests
        </button>
      </div>

      {loadingBookings ? (
        <div className="p-8 text-center text-xs text-slate-500">
          Loading assigned bookings...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-600">
          No bookings in this status category right now.
        </div>
      ) : (
        items.map((b) => {
          const contactUnlocked =
            b.bookingStatus === 'Accepted' ||
            b.bookingStatus === 'In Progress' ||
            b.bookingStatus === 'Completed';
          return (
            <div
              key={b.id}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    Request #{b.id.slice(0, 8).toUpperCase()} · {b.paymentMethod}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    {b.deviceType}: {b.deviceBrand}
                    {b.deviceModel ? ` ${b.deviceModel}` : ''} — {b.repairProblem}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Customer: <strong className="text-slate-900">{b.customerName}</strong>
                  </p>
                </div>
                <BookingStatusText status={b.bookingStatus} />
              </div>

              {/* Customer Contact Panel (Unlocked on Accept / In Progress / Completed) */}
              {contactUnlocked ? (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-emerald-950">
                      Customer Contact Details Unlocked
                    </div>
                    <div className="text-xs text-emerald-900 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-semibold">{b.customerName}</span>
                      {b.customerPhone && (
                        <span className="font-mono">{b.customerPhone}</span>
                      )}
                      {b.customerEmail && <span>{b.customerEmail}</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {b.customerPhone && (
                      <a
                        href={`tel:${b.customerPhone}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call Customer</span>
                      </a>
                    )}
                    {b.customerEmail && (
                      <a
                        href={`mailto:${b.customerEmail}?subject=${encodeURIComponent(
                          `FIXONIX Repair Booking #${b.id.slice(0, 8).toUpperCase()}`
                        )}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-semibold transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email Customer</span>
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                b.bookingStatus === 'Pending' && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Customer mobile number &amp; email unlock automatically as soon as you click{' '}
                    <strong>Accept Request</strong>.
                  </div>
                )
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                <div>
                  <span className="font-semibold text-slate-900">Preferred Slot: </span>
                  <span className="font-mono tabular-nums">
                    {b.preferredDate} · {b.preferredTime}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-900">
                    Doorstep Service Address:{' '}
                  </span>
                  <span>{b.customerAddress}</span>
                  {typeof b.customerLatitude === 'number' &&
                    typeof b.customerLongitude === 'number' && (
                      <a
                        href={`https://www.google.com/maps?q=${b.customerLatitude},${b.customerLongitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-2 inline-flex items-center gap-1 text-[#2B74FF] font-semibold hover:underline"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Open GPS Map</span>
                      </a>
                    )}
                </div>
                <div className="sm:col-span-2">
                  <span className="font-semibold text-slate-900">
                    Complaint Description:{' '}
                  </span>
                  <span>{b.problemDescription}</span>
                </div>
              </div>

              {b.problemPhoto && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-700 mb-1">
                    Customer Uploaded Device Photo:
                  </div>
                  <img
                    src={b.problemPhoto}
                    alt="Customer reported device issue"
                    referrerPolicy="no-referrer"
                    className="w-40 h-28 object-cover rounded-lg border border-slate-200"
                  />
                </div>
              )}

            {/* Technician Actions */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
              {b.bookingStatus === 'Pending' && (
                <>
                  <button
                    type="button"
                    disabled={updatingBookingId === b.id}
                    onClick={() => handleStatusUpdate(b.id, 'Rejected')}
                    className="px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    Reject Request
                  </button>
                  <button
                    type="button"
                    disabled={updatingBookingId === b.id}
                    onClick={() => handleStatusUpdate(b.id, 'Accepted')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                  >
                    Accept Request
                  </button>
                </>
              )}

              {b.bookingStatus === 'Accepted' && (
                <button
                  type="button"
                  disabled={updatingBookingId === b.id}
                  onClick={() => handleStatusUpdate(b.id, 'In Progress')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                >
                  Mark Repair as In Progress
                </button>
              )}

              {b.bookingStatus === 'In Progress' && (
                <button
                  type="button"
                  disabled={updatingBookingId === b.id}
                  onClick={() => handleStatusUpdate(b.id, 'Completed')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                >
                  Mark Repair as Completed
                </button>
              )}
            </div>
          </div>
          );
        })
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 bg-white rounded-xl border border-slate-200 p-4 space-y-1">
          <div className="px-3 py-3 border-b border-slate-100 mb-2">
            <div className="text-xs text-slate-500">Technician Portal</div>
            <div className="text-sm font-bold text-slate-900 truncate">
              {profile?.fullName}
            </div>
            <div className="mt-1">
              <VerificationStatusText status={technicianProfile.verificationStatus} />
            </div>
          </div>

          {[
            { id: 'overview', label: 'Dashboard Overview', icon: Wrench },
            {
              id: 'new',
              label: `New Requests (${newRequests.length})`,
              icon: Clock,
            },
            {
              id: 'accepted',
              label: `Accepted (${acceptedBookings.length})`,
              icon: UserCheck,
            },
            {
              id: 'ongoing',
              label: `Ongoing Repairs (${ongoingRepairs.length})`,
              icon: Wrench,
            },
            {
              id: 'completed',
              label: `Completed (${completedRepairs.length})`,
              icon: CheckCircle2,
            },
            {
              id: 'rejected',
              label: `Rejected / Cancelled (${rejectedCancelled.length})`,
              icon: XCircle,
            },
            { id: 'availability', label: 'Availability & Hours', icon: Calendar },
            { id: 'services', label: 'Service & Profile', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as TechTab)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={async () => {
                if (onLogout) {
                  await onLogout();
                } else {
                  await logout();
                  onNavigate('landing');
                }
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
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

          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Verification Banner */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {profile?.fullName}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <VerificationStatusText
                      status={technicianProfile.verificationStatus}
                    />
                    <span>·</span>
                    <span>
                      {technicianProfile.serviceArea}, {technicianProfile.city} (
                      {technicianProfile.serviceRadiusKm} km radius)
                    </span>
                  </div>
                  {technicianProfile.verificationStatus === 'pending' && (
                    <p className="mt-2 text-xs text-amber-800">
                      Your technician profile is awaiting administrator approval before appearing in public customer search.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {technicianProfile.verificationStatus === 'pending' && (
                    <button
                      type="button"
                      disabled={checkingApproval}
                      onClick={handleCheckApprovalStatus}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${checkingApproval ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {checkingApproval ? 'Checking...' : 'Check Approval Status'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('services')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#2B74FF] bg-[#EAF1FF] hover:bg-[#DCE9FF] rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Update GPS Location</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('availability')}
                    className="px-4 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    {technicianProfile.isAvailable
                      ? 'Accepting Bookings (Edit)'
                      : 'Bookings Paused (Edit)'}
                  </button>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('new')}
                  className="bg-white rounded-xl border border-slate-200 p-5 text-left hover:border-emerald-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-500">New Requests</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {newRequests.length}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('accepted')}
                  className="bg-white rounded-xl border border-slate-200 p-5 text-left hover:border-emerald-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-500">Accepted</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {acceptedBookings.length}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ongoing')}
                  className="bg-white rounded-xl border border-slate-200 p-5 text-left hover:border-emerald-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-500">In Progress</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {ongoingRepairs.length}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('completed')}
                  className="bg-white rounded-xl border border-slate-200 p-5 text-left hover:border-emerald-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-500">Completed</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {completedRepairs.length}
                  </div>
                </button>
              </div>

              {renderBookingsSection('Recent Incoming Repair Requests', newRequests)}
            </div>
          )}

          {activeTab === 'new' &&
            renderBookingsSection('New Repair Requests (Pending)', newRequests)}
          {activeTab === 'accepted' &&
            renderBookingsSection('Accepted Bookings', acceptedBookings)}
          {activeTab === 'ongoing' &&
            renderBookingsSection('Ongoing Repairs (In Progress)', ongoingRepairs)}
          {activeTab === 'completed' &&
            renderBookingsSection('Completed Repairs', completedRepairs)}
          {activeTab === 'rejected' &&
            renderBookingsSection(
              'Rejected & Cancelled Requests',
              rejectedCancelled
            )}

          {activeTab === 'availability' && (
            <form
              onSubmit={handleSaveAvailability}
              className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5"
            >
              <h1 className="text-xl font-bold text-slate-900">
                Availability & Working Hours Management
              </h1>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Currently Accepting Customer Bookings
                  </div>
                  <div className="text-xs text-slate-600">
                    Pause this when your repair bench is at full capacity
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAvailable((p) => !p)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    isAvailable
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isAvailable ? 'Yes, Accepting' : 'No, Paused'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Working Days
                </label>
                <div className="flex flex-wrap gap-2">
                  {DAYS_OF_WEEK.map((day) => {
                    const selected = workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          toggleItem(workingDays, day, setWorkingDays)
                        }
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
                    Start Time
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
                    End Time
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
                    Break Time
                  </label>
                  <input
                    type="text"
                    value={breakTime}
                    onChange={(e) => setBreakTime(e.target.value)}
                    placeholder="e.g. 13:30 - 14:15"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
              >
                {savingSettings ? 'Saving...' : 'Save Availability Schedule'}
              </button>
            </form>
          )}

          {activeTab === 'services' && (
            <div className="space-y-6">
              {/* 1. Technician Primary GPS Service Location */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0A1733]">
                    Technician GPS Location &amp; Service Base
                  </h2>
                  <p className="text-xs text-[#5A6A85] mt-1">
                    Keep your live GPS coordinates up to date whenever you move to another shop or service area so nearby customers find you accurately.
                  </p>
                </div>

                <GpsLocationManager
                  roleMode="technician"
                  buttonLabel="Detect My Current Location"
                  confirmLabel="Confirm My Location"
                  saving={savingTechGps}
                  initialLocation={{
                    latitude: technicianProfile.latitude,
                    longitude: technicianProfile.longitude,
                    locality: technicianProfile.serviceArea,
                    district: technicianProfile.district || '',
                    city: technicianProfile.city,
                    state: technicianProfile.state,
                    pincode: technicianProfile.pincode,
                    country: technicianProfile.country || 'India',
                    landmark: technicianProfile.landmark || '',
                    formattedAddress:
                      technicianProfile.formattedAddress ||
                      technicianProfile.fullAddress ||
                      '',
                    locationUpdatedAt: technicianProfile.locationUpdatedAt || null,
                  }}
                  onConfirmLocation={handleConfirmTechnicianGps}
                />
              </div>

              {/* 2. Separate Physical Shop Location (if applicable) */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0A1733]">
                      Separate Shop / Service Center Location
                    </h2>
                    <p className="text-xs text-[#5A6A85] mt-1">
                      If you work from a physical repair shop separate from your home/base address, maintain your shop address and GPS coordinates here.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHasShop((prev) => !prev)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      hasShop
                        ? 'bg-[#2B74FF] text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {hasShop ? 'Physical Shop Active' : 'No Separate Shop'}
                  </button>
                </div>

                {hasShop && (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Shop Name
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
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Shop Contact Number
                        </label>
                        <input
                          type="text"
                          value={shopContact}
                          onChange={(e) => setShopContact(e.target.value)}
                          placeholder="+91 ..."
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Shop Street Address
                      </label>
                      <input
                        type="text"
                        value={shopAddress}
                        onChange={(e) => setShopAddress(e.target.value)}
                        placeholder="Shop No., Complex, Main Road, City"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <GpsLocationManager
                      roleMode="shop"
                      compact
                      title="Shop GPS Coordinates"
                      subtitle="Detect your shop location when you are at the shop so customers get accurate directions."
                      buttonLabel="Detect Shop GPS Location"
                      confirmLabel="Confirm Shop Location"
                      saving={savingShopGps}
                      initialLocation={{
                        latitude: technicianProfile.shopLatitude ?? null,
                        longitude: technicianProfile.shopLongitude ?? null,
                        locality: shopLocation || technicianProfile.serviceArea,
                        city: technicianProfile.city,
                        state: technicianProfile.state,
                        pincode: technicianProfile.pincode,
                        country: technicianProfile.country || 'India',
                        formattedAddress: shopAddress,
                      }}
                      onConfirmLocation={handleConfirmShopGps}
                    />
                  </div>
                )}
              </div>

              {/* 3. Repair Capabilities & Experience */}
              <form
                onSubmit={handleSaveServicesProfile}
                className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5"
              >
                <h1 className="text-xl font-bold text-slate-900">
                  Service &amp; Professional Profile Management
                </h1>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Experience (Years)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={experienceYears}
                      onChange={(e) =>
                        setExperienceYears(Number(e.target.value) || 0)
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Service Radius (km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={serviceRadiusKm}
                      onChange={(e) =>
                        setServiceRadiusKm(Number(e.target.value) || 10)
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Device Focus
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
                      <option value="both">Mobile &amp; Laptop</option>
                      <option value="mobile">Mobile Only</option>
                      <option value="laptop">Laptop Only</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Area / Localities Covered
                  </label>
                  <input
                    type="text"
                    value={serviceArea}
                    onChange={(e) => setServiceArea(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Professional Description
                  </label>
                  <textarea
                    rows={3}
                    value={professionalDescription}
                    onChange={(e) => setProfessionalDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Skills &amp; Specializations
                  </label>
                  <input
                    type="text"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Supported Brands (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={supportedBrands}
                    onChange={(e) => setSupportedBrands(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Mobile Problems Handled
                    </div>
                    <div className="space-y-1.5">
                      {MOBILE_REPAIR_PROBLEMS.map((p) => (
                        <label
                          key={p}
                          className="flex items-center gap-2 text-xs text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={mobileProblems.includes(p)}
                            onChange={() =>
                              toggleItem(mobileProblems, p, setMobileProblems)
                            }
                            className="accent-emerald-600"
                          />
                          <span>{p}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Laptop Problems Handled
                    </div>
                    <div className="space-y-1.5">
                      {LAPTOP_REPAIR_PROBLEMS.map((p) => (
                        <label
                          key={p}
                          className="flex items-center gap-2 text-xs text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={laptopProblems.includes(p)}
                            onChange={() =>
                              toggleItem(laptopProblems, p, setLaptopProblems)
                            }
                            className="accent-emerald-600"
                          />
                          <span>{p}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                >
                  {savingSettings ? 'Saving...' : 'Save Service Profile'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
