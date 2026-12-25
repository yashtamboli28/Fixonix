import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Laptop,
  MapPin,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  User,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { MARKETPLACE_MEDIA } from '../assets/media';
import {
  LAPTOP_REPAIR_PROBLEMS,
  MOBILE_REPAIR_PROBLEMS,
  type PublicReview,
  type PublicTechnician,
} from '../types/marketplace';
import { ProblemIconBadge } from '../components/ProblemIconBadge';
import { ContactSupportSection } from '../components/ContactSupportSection';
import { SnapXIcon } from '../components/FixonixLogo';
import type { AppView } from '../components/Navbar';

interface LandingViewProps {
  roleSelectionIntent?: 'signup' | 'login';
  onChangeRoleIntent?: (intent: 'signup' | 'login') => void;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onSelectRepairIntent: (deviceType: string, problem?: string) => void;
  onBookTechnician: (tech: PublicTechnician) => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  roleSelectionIntent = 'signup',
  onChangeRoleIntent,
  onNavigate,
  onSelectRepairIntent,
}) => {
  const { profile } = useAuth();
  const [selectedDeviceTab, setSelectedDeviceTab] = useState<
    'Mobile Phone' | 'Laptop / Desktop'
  >('Mobile Phone');
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const isLoginIntent = roleSelectionIntent === 'login';

  useEffect(() => {
    let cancelled = false;
    async function loadReviews() {
      try {
        const revRes = await apiRequest<{ reviews: PublicReview[] }>(
          '/api/reviews/public'
        );
        if (!cancelled) {
          setReviews(revRes.reviews || []);
        }
      } catch (err) {
        console.error('Error loading verified reviews:', err);
      }
    }
    loadReviews();
    return () => {
      cancelled = true;
    };
  }, []);

  const displayedProblems =
    selectedDeviceTab === 'Mobile Phone'
      ? MOBILE_REPAIR_PROBLEMS
      : LAPTOP_REPAIR_PROBLEMS;

  const fourSteps = [
    {
      number: '1',
      icon: Search,
      title: 'Tell us the problem',
      description: "Pick your device and the issue you're facing.",
    },
    {
      number: '2',
      icon: MapPin,
      title: 'Find technicians nearby',
      description: 'Compare approved technicians by distance, skills and hours.',
    },
    {
      number: '3',
      icon: Calendar,
      title: 'Book a slot',
      description: 'Choose a preferred date and time. The technician accepts.',
    },
    {
      number: '4',
      icon: ClipboardCheck,
      title: 'Track & pay directly',
      description: 'Follow progress live and pay the technician directly.',
    },
  ];

  return (
    <div className="bg-[#F3F6FB]">
      {/* HERO SECTION + DUAL ROLE CARDS */}
      <section className="fixonix-hero-surface border-b border-[#DDE5F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-16 lg:pb-24">
          {/* Split Hero Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2B74FF] mb-4">
                Doorstep Electronics Repair
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-[#0A1733] leading-[1.06]">
                Electronics repair, made{' '}
                <span className="text-[#2B74FF]">simple and local.</span>
              </h1>
              <p className="mt-6 text-base sm:text-lg text-[#5A6A85] leading-relaxed max-w-xl">
                Find trusted mobile and laptop repair technicians near you. Connect with verified professionals, compare services, and book your repair with transparent pricing.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4 text-xs font-medium text-[#5A6A85]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#2B74FF]" />
                  <span>Verified local technicians</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Doorstep & workshop options</span>
                <span aria-hidden="true">·</span>
                <span>Pay technician directly</span>
              </div>
            </div>

            {/* Right Photographic Showcase Column */}
            <div className="lg:col-span-6 relative">
              <div className="rounded-3xl overflow-hidden shadow-2xl shadow-[#0A1733]/12 border border-[#DDE5F0] bg-[#0A1733] aspect-4/3">
                {!heroImgFailed ? (
                  <img
                    src={MARKETPLACE_MEDIA.heroTechnicianPhoto}
                    alt="Skilled Indian electronics repair technician servicing a smartphone with precision tools"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-white bg-[#0A1733]">
                    <SnapXIcon variant="dark" className="w-16 h-16 mb-4" />
                    <span className="font-display text-lg font-bold">
                      Precision Mobile & Laptop Care
                    </span>
                  </div>
                )}
              </div>
              {/* Brand tile accent echoing the official FIXONIX app icon */}
              <div className="hidden sm:flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0A1733] border-2 border-white shadow-xl shadow-[#0A1733]/25 absolute -bottom-5 -left-5">
                <SnapXIcon variant="dark" className="w-8 h-8" />
              </div>
            </div>
          </div>

          {/* Two Prominent Role Entry CTA Cards */}
          <div id="role-selection" className="mt-16 lg:mt-20 scroll-mt-24">
            {!profile && (
              <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#0A1733]">
                    {isLoginIntent
                      ? 'Welcome back — choose whether you are logging in as a Customer or a Technician'
                      : 'Choose whether you are joining FIXONIX as a Customer or a Technician'}
                  </p>
                </div>
                {onChangeRoleIntent && (
                  <div className="inline-flex items-center gap-1 p-1 bg-[#E9EFF7] rounded-xl self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => onChangeRoleIntent('signup')}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        !isLoginIntent
                          ? 'bg-white text-[#0A1733] shadow-xs'
                          : 'text-[#5A6A85] hover:text-[#0A1733]'
                      }`}
                    >
                      Get Started
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeRoleIntent('login')}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        isLoginIntent
                          ? 'bg-white text-[#0A1733] shadow-xs'
                          : 'text-[#5A6A85] hover:text-[#0A1733]'
                      }`}
                    >
                      Login
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-7 items-stretch">
              {/* Card A: I am a Customer */}
              <div className="bg-white rounded-3xl p-8 sm:p-9 border border-[#DDE5F0] shadow-lg shadow-[#0A1733]/5 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-2xl bg-[#EAF1FF] text-[#2B74FF] flex items-center justify-center">
                    <User className="w-6 h-6" />
                  </div>
                  <h2 className="mt-5 text-2xl font-bold text-[#0A1733]">
                    I am a Customer
                  </h2>
                  <ul className="mt-5 space-y-3 text-sm text-[#2C3E5D]">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0" />
                      <span>Find a trusted technician</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0" />
                      <span>Register complaints & book a repair</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0" />
                      <span>Track repair requests live</span>
                    </li>
                  </ul>
                </div>
                <div className="mt-8 space-y-3">
                  <button
                    type="button"
                    onClick={() =>
                      profile?.role === 'customer'
                        ? onNavigate('customer-dashboard')
                        : onNavigate(
                            'customer-auth',
                            isLoginIntent ? 'login' : 'signup'
                          )
                    }
                    className="w-full py-3.5 px-6 rounded-xl bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer shadow-sm shadow-[#2B74FF]/25"
                  >
                    <span>
                      {profile?.role === 'customer'
                        ? 'Open Customer Dashboard'
                        : isLoginIntent
                        ? 'Login as Customer'
                        : 'Continue as Customer'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                  {!profile && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(
                            'customer-auth',
                            isLoginIntent ? 'signup' : 'login'
                          )
                        }
                        className="text-xs font-medium text-[#5A6A85] hover:text-[#2B74FF] transition-colors cursor-pointer"
                      >
                        {isLoginIntent
                          ? 'New to FIXONIX? Register as Customer'
                          : 'Already have an account? Login as Customer'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Card B: I am a Technician */}
              <div className="bg-[#0A1733] text-white rounded-3xl p-8 sm:p-9 border border-[#172744] shadow-xl shadow-[#0A1733]/20 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-2xl bg-[#2B74FF] text-white flex items-center justify-center">
                    <Wrench className="w-6 h-6" />
                  </div>
                  <h2 className="mt-5 text-2xl font-bold text-white">
                    I am a Technician
                  </h2>
                  <ul className="mt-5 space-y-3 text-sm text-[#DCE5F5]">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#5B94FF] shrink-0" />
                      <span>Join our technician network</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#5B94FF] shrink-0" />
                      <span>Receive nearby customer requests</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#5B94FF] shrink-0" />
                      <span>Grow your repair business</span>
                    </li>
                  </ul>
                </div>
                <div className="mt-8 space-y-3">
                  <button
                    type="button"
                    onClick={() =>
                      profile?.role === 'technician'
                        ? onNavigate('technician-dashboard')
                        : isLoginIntent
                        ? onNavigate('customer-auth', 'technician-login')
                        : onNavigate('technician-onboarding')
                    }
                    className="w-full py-3.5 px-6 rounded-xl bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>
                      {profile?.role === 'technician'
                        ? 'Open Technician Portal'
                        : isLoginIntent
                        ? 'Login as Technician'
                        : 'Join as Technician'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                  {!profile && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() =>
                          isLoginIntent
                            ? onNavigate('technician-onboarding')
                            : onNavigate('customer-auth', 'technician-login')
                        }
                        className="text-xs font-medium text-[#8A98B0] hover:text-[#5B94FF] transition-colors cursor-pointer"
                      >
                        {isLoginIntent
                          ? 'New technician? Join as Technician'
                          : 'Already registered? Login as Technician'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* AVAILABLE REPAIR SERVICES SECTION */}
      <section id="services" className="py-20 bg-white border-b border-[#DDE5F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2B74FF]">
              Services
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-[#0A1733] tracking-tight">
              Available repair services
            </h2>
            <p className="mt-2.5 text-base text-[#5A6A85]">
              Choose your device to get started.
            </p>
          </div>

          {/* Primary Device Horizontal Cards */}
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <button
              type="button"
              onClick={() => setSelectedDeviceTab('Mobile Phone')}
              className={`group bg-white rounded-2xl border p-6 flex items-center justify-between gap-4 text-left transition-all cursor-pointer ${
                selectedDeviceTab === 'Mobile Phone'
                  ? 'border-[#2B74FF] shadow-md shadow-[#2B74FF]/8'
                  : 'border-[#DDE5F0] hover:border-[#2B74FF]/50 shadow-xs'
              }`}
            >
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-[#0A1733] text-[#5B94FF] flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0A1733]">Mobile Phones</h3>
                  <p className="text-sm text-[#5A6A85] mt-0.5">
                    Screen, battery, charging, camera & more
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-[#2B74FF] group-hover:translate-x-1 transition-transform shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedDeviceTab('Laptop / Desktop')}
              className={`group bg-white rounded-2xl border p-6 flex items-center justify-between gap-4 text-left transition-all cursor-pointer ${
                selectedDeviceTab === 'Laptop / Desktop'
                  ? 'border-[#2B74FF] shadow-md shadow-[#2B74FF]/8'
                  : 'border-[#DDE5F0] hover:border-[#2B74FF]/50 shadow-xs'
              }`}
            >
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-[#0A1733] text-[#5B94FF] flex items-center justify-center shrink-0">
                  <Laptop className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0A1733]">
                    Laptops & Desktops
                  </h3>
                  <p className="text-sm text-[#5A6A85] mt-0.5">
                    Display, keyboard, hardware, OS & more
                  </p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-[#2B74FF] group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          </div>

          {/* 4x2 Horizontal Problem Cards */}
          <div className="mt-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <p className="text-sm font-semibold text-[#2C3E5D]">
                Select a {selectedDeviceTab === 'Mobile Phone' ? 'mobile phone' : 'laptop or desktop'} issue to find trusted nearby technicians:
              </p>
              <button
                type="button"
                onClick={() => onSelectRepairIntent(selectedDeviceTab)}
                className="text-xs font-semibold text-[#2B74FF] hover:underline inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                <span>Browse all {selectedDeviceTab === 'Mobile Phone' ? 'mobile' : 'laptop'} technicians</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {displayedProblems.map((problem) => (
                <button
                  key={`${selectedDeviceTab}-${problem}`}
                  type="button"
                  onClick={() => onSelectRepairIntent(selectedDeviceTab, problem)}
                  className="bg-white rounded-2xl border border-[#DDE5F0] hover:border-[#2B74FF] hover:shadow-md hover:shadow-[#0A1733]/6 px-5 py-4 flex items-center gap-4 text-left transition-all cursor-pointer"
                >
                  <ProblemIconBadge problem={problem} />
                  <span className="text-sm sm:text-[15px] font-semibold text-[#0A1733] leading-snug">
                    {problem}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS SECTION */}
      <section id="how-it-works" className="py-20 bg-[#F3F6FB] border-b border-[#DDE5F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2B74FF]">
              How it works
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-[#0A1733] tracking-tight">
              From problem to fixed in four steps
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {fourSteps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="bg-white rounded-2xl border border-[#DDE5F0] shadow-xs p-6"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#0A1733] text-white font-display font-bold text-sm flex items-center justify-center tabular-nums shrink-0">
                      {step.number}
                    </span>
                    <Icon className="w-5 h-5 text-[#2B74FF] shrink-0" />
                  </div>
                  <h3 className="mt-5 text-base font-bold text-[#0A1733]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#5A6A85] leading-relaxed">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BENEFITS FOR CUSTOMERS & TECHNICIANS */}
      <section id="about-us" className="py-20 bg-white border-b border-[#DDE5F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-[#F3F6FB] rounded-2xl border border-[#DDE5F0] p-7">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#2B74FF] flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-bold text-[#0A1733]">
                  Benefits for Customers
                </h3>
              </div>
              <ul className="space-y-3.5 text-sm text-[#5A6A85] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#0A1733]">Nearby Distance Search:</strong> Discover approved technicians within genuine travel range of your pincode or GPS coordinates.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#0A1733]">Protected Personal Privacy:</strong> Your street address is never exposed publicly and is revealed only to your booked technician.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#0A1733]">Doorstep or Workshop Choice:</strong> Choose home-service visits or drop off at verified local repair shops.
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-[#F3F6FB] rounded-2xl border border-[#DDE5F0] p-7">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-[#0A1733] text-[#5B94FF] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-bold text-[#0A1733]">
                  Benefits for Technicians
                </h3>
              </div>
              <ul className="space-y-3.5 text-sm text-[#5A6A85] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#0A1733]">Dedicated Professional Presence:</strong> Highlight years of experience, supported brands, and chip-level or modular specialties.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#0A1733]">Custom Radius & Working Hours:</strong> Control your kilometre coverage area, weekly schedule, and live booking toggle.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#0A1733]">Direct Offline Settlement:</strong> Customers pay you directly upon inspection with zero platform commission deductions.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* VERIFIED CUSTOMER REVIEWS */}
      {reviews.length > 0 && (
        <section className="py-16 bg-[#F3F6FB] border-b border-[#DDE5F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2B74FF]">
                Customer feedback
              </p>
              <h2 className="mt-2 text-3xl font-extrabold text-[#0A1733] tracking-tight">
                Verified repair reviews
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white rounded-2xl border border-[#DDE5F0] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#5A6A85]">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span className="font-mono tabular-nums">{rev.rating}/5</span>
                      </span>
                      <span>·</span>
                      <span>
                        {rev.deviceBrand} ({rev.repairProblem})
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-[#2C3E5D] leading-relaxed">
                      “{rev.review}”
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#E9EFF7] text-xs text-[#5A6A85]">
                    <span className="font-semibold text-[#0A1733]">{rev.customerLabel}</span>
                    <span> · {rev.city}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CONTACT SUPPORT SECTION */}
      <section
        id="contact-support"
        className="py-20 bg-white border-b border-[#DDE5F0] scroll-mt-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2B74FF]">
              Contact Support
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-[#0A1733] tracking-tight">
              Need help? Talk directly to our team
            </h2>
            <p className="mt-2.5 text-base text-[#5A6A85]">
              Questions about a repair complaint, account confirmation, or Twilio OTP login? Email our admin desk or send a ticket right here.
            </p>
          </div>

          <ContactSupportSection
            defaultName={profile?.fullName || ''}
            defaultEmail={profile?.email || ''}
            defaultPhone={profile?.phone || ''}
          />
        </div>
      </section>

      {/* FINAL REGISTRATION CTA BANNER */}
      <section className="bg-[#0A1733] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Need a repair or ready to grow your local workshop?
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#C5D1E2]">
              Register on FIXONIX as a customer in seconds, or onboard as an independent verified technician.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('customer-auth', 'signup')}
              className="px-6 py-3.5 text-sm font-semibold text-white bg-[#2B74FF] hover:bg-[#1D5FE0] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Continue as Customer
            </button>
            <button
              type="button"
              onClick={() => onNavigate('technician-onboarding')}
              className="px-6 py-3.5 text-sm font-semibold text-[#0A1733] bg-white hover:bg-[#F3F6FB] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              Join as Technician
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
