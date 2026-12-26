import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { StructuredGpsLocation } from '../lib/geo';
import { mirrorAddressToSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { GpsLocationManager } from './GpsLocationManager';

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const LocationModal: React.FC<LocationModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const { profile, defaultAddress, refreshAccount, setGuestLocation } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const initialLocation: Partial<StructuredGpsLocation> | null =
    defaultAddress || profile?.latitude
      ? {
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
        }
      : null;

  const handleConfirmLocation = async (loc: StructuredGpsLocation) => {
    setError(null);
    setSaving(true);
    try {
      const fullAddressText =
        loc.formattedAddress ||
        [loc.houseNumber, loc.street, loc.locality, loc.city, loc.state, loc.pincode]
          .filter(Boolean)
          .join(', ');

      if (profile) {
        await apiRequest('/api/customer/addresses', {
          method: 'POST',
          body: JSON.stringify({
            houseNumber: loc.houseNumber,
            street: loc.street,
            fullAddress: fullAddressText,
            formattedAddress: loc.formattedAddress || fullAddressText,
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
          formattedAddress: loc.formattedAddress || fullAddressText,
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
        await refreshAccount();
      } else {
        setGuestLocation({
          locality: loc.locality,
          city: loc.city,
          pincode: loc.pincode,
          latitude: loc.latitude ?? 12.9716,
          longitude: loc.longitude ?? 77.5946,
        });
      }

      onSaved?.();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to save confirmed location.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060F21]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 border border-[#DDE5F0] shadow-xl my-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DDE5F0]">
          <div>
            <h2 className="text-lg font-bold text-[#0A1733]">
              Set your exact GPS or service location
            </h2>
            <p className="text-xs text-[#5A6A85] mt-1">
              Detect your GPS location, review or edit the address, and confirm to find nearby technicians.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location setup"
            className="p-1.5 rounded-lg text-[#5A6A85] hover:bg-[#F3F6FB] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
            {error}
          </div>
        )}

        <div className="mt-5">
          <GpsLocationManager
            roleMode="customer"
            buttonLabel="Use My Current Location"
            confirmLabel="Confirm My Location"
            initialLocation={initialLocation}
            saving={saving}
            onConfirmLocation={handleConfirmLocation}
          />
        </div>
      </div>
    </div>
  );
};
