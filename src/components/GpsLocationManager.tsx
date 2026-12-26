import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import {
  buildFormattedAddress,
  detectAndReverseGeocode,
  estimateCoordinatesFromAddress,
  GpsDetectionError,
  INDIAN_CITY_COORDINATES,
  type StructuredGpsLocation,
} from '../lib/geo';

interface GpsLocationManagerProps {
  roleMode: 'customer' | 'technician' | 'shop';
  title?: string;
  subtitle?: string;
  buttonLabel?: string;
  confirmLabel?: string;
  initialLocation?: Partial<StructuredGpsLocation> | null;
  requireHouseNumber?: boolean;
  saving?: boolean;
  compact?: boolean;
  onConfirmLocation: (location: StructuredGpsLocation) => Promise<void> | void;
  onDraftChange?: (location: StructuredGpsLocation) => void;
}

const EMPTY_LOCATION: StructuredGpsLocation = {
  latitude: null,
  longitude: null,
  houseNumber: '',
  street: '',
  locality: '',
  city: '',
  district: '',
  state: '',
  pincode: '',
  country: 'India',
  landmark: '',
  formattedAddress: '',
  locationUpdatedAt: null,
};

export const GpsLocationManager: React.FC<GpsLocationManagerProps> = ({
  roleMode,
  title,
  subtitle,
  buttonLabel,
  confirmLabel = 'Confirm My Location',
  initialLocation,
  requireHouseNumber = false,
  saving = false,
  compact = false,
  onConfirmLocation,
  onDraftChange,
}) => {
  const [draft, setDraft] = useState<StructuredGpsLocation>(() => ({
    ...EMPTY_LOCATION,
    ...(initialLocation || {}),
    country: initialLocation?.country || 'India',
  }));
  const [detecting, setDetecting] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [hasPendingDetection, setHasPendingDetection] = useState(false);
  const [confirmedAt, setConfirmedAt] = useState<string | null>(
    initialLocation?.locationUpdatedAt || null
  );
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!initialLocation) return;
    setDraft((prev) => {
      // Do not overwrite unsaved GPS detection in progress
      if (hasPendingDetection) return prev;
      return {
        ...EMPTY_LOCATION,
        ...initialLocation,
        country: initialLocation.country || 'India',
      };
    });
    if (initialLocation.locationUpdatedAt && !hasPendingDetection) {
      setConfirmedAt(initialLocation.locationUpdatedAt);
    }
  }, [initialLocation, hasPendingDetection]);

  const updateField = <K extends keyof StructuredGpsLocation>(
    key: K,
    value: StructuredGpsLocation[K]
  ) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      next.formattedAddress = buildFormattedAddress(next);
      onDraftChange?.(next);
      return next;
    });
    setHasPendingDetection(true);
  };

  const handleDetectGps = async () => {
    setDetecting(true);
    setError(null);
    setStatusNote(null);
    try {
      const detected = await detectAndReverseGeocode();
      const computedFormatted =
        detected.formattedAddress || buildFormattedAddress(detected);
      const nextDraft: StructuredGpsLocation = {
        ...detected,
        country: detected.country || 'India',
        formattedAddress: computedFormatted,
      };
      setDraft(nextDraft);
      setHasPendingDetection(true);
      setIsEditing(false);
      onDraftChange?.(nextDraft);
      setStatusNote(
        'Location detected via GPS. Review your address below and click "Confirm My Location" to save.'
      );
    } catch (err: any) {
      if (err instanceof GpsDetectionError) {
        setError(err.message);
        if (err.latitude !== undefined && err.longitude !== undefined) {
          setDraft((prev) => {
            const next = {
              ...prev,
              latitude: err.latitude!,
              longitude: err.longitude!,
            };
            onDraftChange?.(next);
            return next;
          });
        }
      } else {
        setError(
          'Unable to detect GPS location. Please enter your address manually below.'
        );
      }
      setIsEditing(true);
      setHasPendingDetection(true);
    } finally {
      setDetecting(false);
    }
  };

  const handleConfirm = async () => {
    setError(null);
    setStatusNote(null);

    if (requireHouseNumber && !draft.houseNumber.trim()) {
      setError('Please enter your House / Flat / Building No. before confirming.');
      setIsEditing(true);
      return;
    }
    if (!draft.locality.trim() || !draft.city.trim() || !draft.state.trim()) {
      setError('Area / Locality, City, and State are required before confirming.');
      setIsEditing(true);
      return;
    }
    if (!/^\d{6}$/.test(draft.pincode.trim())) {
      setError('Please enter a valid 6-digit Indian PIN code.');
      setIsEditing(true);
      return;
    }

    let finalLat = draft.latitude;
    let finalLng = draft.longitude;
    if (finalLat === null || finalLng === null || Number.isNaN(finalLat) || Number.isNaN(finalLng)) {
      const est = estimateCoordinatesFromAddress(
        draft.locality,
        draft.city,
        draft.pincode
      );
      finalLat = est.latitude;
      finalLng = est.longitude;
    }

    const nowIso = new Date().toISOString();
    const formattedAddress = buildFormattedAddress(draft) || draft.formattedAddress;
    const confirmedLocation: StructuredGpsLocation = {
      ...draft,
      latitude: finalLat,
      longitude: finalLng,
      country: draft.country.trim() || 'India',
      formattedAddress,
      locationUpdatedAt: nowIso,
    };

    try {
      await onConfirmLocation(confirmedLocation);
      setDraft(confirmedLocation);
      setHasPendingDetection(false);
      setIsEditing(false);
      setConfirmedAt(nowIso);
      setStatusNote('Location confirmed and saved.');
    } catch (err: any) {
      setError(err?.message || 'Could not save confirmed location.');
    }
  };

  const resolvedButtonLabel =
    buttonLabel ||
    (roleMode === 'technician'
      ? 'Detect My Current Location'
      : roleMode === 'shop'
      ? 'Detect Shop GPS Location'
      : 'Use My Current Location');

  const hasCoordinates =
    typeof draft.latitude === 'number' &&
    typeof draft.longitude === 'number' &&
    !Number.isNaN(draft.latitude) &&
    !Number.isNaN(draft.longitude);

  const previewText =
    draft.formattedAddress || buildFormattedAddress(draft);

  return (
    <div
      className={`rounded-2xl border border-[#DDE5F0] bg-[#F3F6FB] ${
        compact ? 'p-4 space-y-3.5' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          {title && (
            <h3 className="text-sm font-bold text-[#0A1733]">{title}</h3>
          )}
          {subtitle && (
            <p className="text-xs text-[#5A6A85] mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={detecting || saving}
            onClick={handleDetectGps}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {detecting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <MapPin className="w-4 h-4 shrink-0" />
            )}
            <span>
              {detecting ? 'Detecting GPS & Address...' : resolvedButtonLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsEditing((prev) => !prev);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-[#EAF1FF] border border-[#DDE5F0] text-[#0A1733] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#2B74FF]" />
            <span>{isEditing ? 'Hide Editor' : 'Edit / Enter Manually'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {statusNote && !error && (
        <div className="p-3 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] text-xs text-[#0A1733] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0" />
          <span className="font-medium">{statusNote}</span>
        </div>
      )}

      {/* Detected / Saved Address Preview Card */}
      {(previewText || hasCoordinates) && (
        <div className="rounded-xl bg-white border border-[#DDE5F0] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A1733]">
              <MapPin className="w-4 h-4 text-[#2B74FF]" />
              <span>
                {hasPendingDetection
                  ? 'Review Detected Location (Not Saved Yet)'
                  : 'Confirmed Location'}
              </span>
            </div>

            {hasCoordinates && (
              <span className="text-[11px] font-mono tabular-nums text-[#2B74FF] bg-[#EAF1FF] px-2.5 py-1 rounded-lg">
                GPS: {draft.latitude!.toFixed(5)}, {draft.longitude!.toFixed(5)}
              </span>
            )}
          </div>

          {previewText ? (
            <p className="text-sm font-medium text-[#0A1733] leading-relaxed">
              {previewText}
            </p>
          ) : (
            <p className="text-xs text-[#5A6A85]">
              GPS coordinates captured. Please fill in your address fields below to complete confirmation.
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] text-[#5A6A85]">
            {draft.houseNumber && (
              <div>
                <span className="font-semibold text-[#0A1733]">House/Bldg: </span>
                <span>{draft.houseNumber}</span>
              </div>
            )}
            {draft.street && (
              <div>
                <span className="font-semibold text-[#0A1733]">Street: </span>
                <span>{draft.street}</span>
              </div>
            )}
            {draft.locality && (
              <div>
                <span className="font-semibold text-[#0A1733]">Area: </span>
                <span>{draft.locality}</span>
              </div>
            )}
            {draft.district && (
              <div>
                <span className="font-semibold text-[#0A1733]">District: </span>
                <span>{draft.district}</span>
              </div>
            )}
            {draft.city && (
              <div>
                <span className="font-semibold text-[#0A1733]">City: </span>
                <span>{draft.city}</span>
              </div>
            )}
            {draft.state && (
              <div>
                <span className="font-semibold text-[#0A1733]">State: </span>
                <span>{draft.state}</span>
              </div>
            )}
            {draft.pincode && (
              <div>
                <span className="font-semibold text-[#0A1733]">PIN: </span>
                <span className="font-mono">{draft.pincode}</span>
              </div>
            )}
            {draft.country && (
              <div>
                <span className="font-semibold text-[#0A1733]">Country: </span>
                <span>{draft.country}</span>
              </div>
            )}
          </div>

          {confirmedAt && !hasPendingDetection && (
            <div className="text-[11px] text-[#5A6A85]">
              Last updated: {new Date(confirmedAt).toLocaleString('en-IN')}
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 border-t border-[#E9EFF7] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={detecting || saving}
                onClick={handleDetectGps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F6FB] hover:bg-[#EAF1FF] text-xs font-semibold text-[#0A1733] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#2B74FF] ${detecting ? 'animate-spin' : ''}`}
                />
                <span>Refresh Location</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditing((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F6FB] hover:bg-[#EAF1FF] text-xs font-semibold text-[#0A1733] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#2B74FF]" />
                <span>{isEditing ? 'Done Editing' : 'Edit Location'}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={saving || detecting}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1733] hover:bg-[#172744] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>{saving ? 'Saving Location...' : confirmLabel}</span>
            </button>
          </div>
        </div>
      )}

      {/* Editable Address Form */}
      {isEditing && (
        <div className="rounded-xl bg-white border border-[#DDE5F0] p-4 space-y-3.5">
          <div className="text-xs font-bold text-[#0A1733]">
            Verify or Edit Complete Address Details
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                House / Flat / Building No. {requireHouseNumber ? '*' : ''}
              </label>
              <input
                type="text"
                value={draft.houseNumber}
                onChange={(e) => updateField('houseNumber', e.target.value)}
                placeholder="e.g. House No. 42, Flat 3B"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                Street / Road
              </label>
              <input
                type="text"
                value={draft.street}
                onChange={(e) => updateField('street', e.target.value)}
                placeholder="e.g. 80 Feet Road, MG Road"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                Area / Locality *
              </label>
              <input
                type="text"
                value={draft.locality}
                onChange={(e) => updateField('locality', e.target.value)}
                placeholder="e.g. Koramangala"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                City *
              </label>
              <input
                type="text"
                list="fixonix-gps-cities"
                value={draft.city}
                onChange={(e) => {
                  const val = e.target.value;
                  const matched = INDIAN_CITY_COORDINATES.find(
                    (c) => c.city.toLowerCase() === val.toLowerCase()
                  );
                  setDraft((prev) => {
                    const next = {
                      ...prev,
                      city: val,
                      state: matched ? matched.state : prev.state,
                    };
                    next.formattedAddress = buildFormattedAddress(next);
                    onDraftChange?.(next);
                    return next;
                  });
                  setHasPendingDetection(true);
                }}
                placeholder="e.g. Bengaluru"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
              <datalist id="fixonix-gps-cities">
                {INDIAN_CITY_COORDINATES.map((c) => (
                  <option key={c.city} value={c.city} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                District
              </label>
              <input
                type="text"
                value={draft.district}
                onChange={(e) => updateField('district', e.target.value)}
                placeholder="e.g. Bengaluru Urban"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                State *
              </label>
              <input
                type="text"
                value={draft.state}
                onChange={(e) => updateField('state', e.target.value)}
                placeholder="e.g. Karnataka"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                PIN Code (6 digits) *
              </label>
              <input
                type="text"
                maxLength={6}
                value={draft.pincode}
                onChange={(e) =>
                  updateField('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="e.g. 560034"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                Country
              </label>
              <input
                type="text"
                value={draft.country}
                onChange={(e) => updateField('country', e.target.value)}
                placeholder="India"
                className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
              Landmark <span className="font-normal text-[#5A6A85]">(Optional)</span>
            </label>
            <input
              type="text"
              value={draft.landmark}
              onChange={(e) => updateField('landmark', e.target.value)}
              placeholder="e.g. Near Metro Station, Opposite City Mall"
              className="w-full px-3 py-2 text-sm bg-white border border-[#C5D1E2] rounded-xl focus:outline-none focus:border-[#2B74FF]"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={saving || detecting}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : confirmLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
