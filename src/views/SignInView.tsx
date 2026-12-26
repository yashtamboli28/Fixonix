import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, User, Wrench } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { apiRequest } from '../lib/api';
import { useAuth, type AccountBundleResponse } from '../context/AuthContext';
import { FixonixLogo } from '../components/FixonixLogo';
import { EmailConfirmationModal } from '../components/EmailConfirmationModal';
import type { AppView } from '../components/Navbar';

interface SignInViewProps {
  authRole?: 'customer' | 'technician';
  initialEmail?: string;
  showSignupSuccess?: boolean;
  onSwitchToSignUp: () => void;
  onSuccessRedirect: (
    role: 'customer' | 'technician' | 'admin',
    isNewLocationNeeded: boolean
  ) => void;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

function detectContactType(value: string): 'email' | 'phone' | 'unknown' {
  const trimmed = value.trim();
  if (!trimmed) return 'unknown';
  if (trimmed.includes('@')) return 'email';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length > 0 && /^[\d\s+\-()]+$/.test(trimmed)) return 'phone';
  return 'unknown';
}

function formatIndianPhoneE164(input: string): string {
  const digits = input.replace(/\D/g, '');
  const lastTen = digits.length > 10 ? digits.slice(-10) : digits;
  return lastTen ? `+91${lastTen}` : '';
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export const SignInView: React.FC<SignInViewProps> = ({
  authRole = 'customer',
  initialEmail = '',
  showSignupSuccess = false,
  onSwitchToSignUp,
  onSuccessRedirect,
  onNavigate,
}) => {
  const { syncSupabaseAccount, applyOtpLoginBundle } = useAuth();
  const [loadingDemo, setLoadingDemo] = useState(false);

  const [contact, setContact] = useState(() => {
    if (initialEmail) return initialEmail;
    const params = new URLSearchParams(window.location.search);
    return params.get('email') || '';
  });
  const [password, setPassword] = useState('');

  // SMS OTP login state (when user enters a mobile number)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [signupNotice, setSignupNotice] = useState<boolean>(() => {
    if (showSignupSuccess) return true;
    const params = new URLSearchParams(window.location.search);
    return params.get('signup') === 'success';
  });
  const [confirmModalEmail, setConfirmModalEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isTechnicianAuth = authRole === 'technician';
  const contactType = detectContactType(contact);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (initialEmail) {
      setContact(initialEmail);
    }
  }, [initialEmail]);

  useEffect(() => {
    setSignupNotice(showSignupSuccess);
  }, [showSignupSuccess]);

  const routeAfterVerifiedLogin = async (supaUser: any) => {
    const bundle = await syncSupabaseAccount(
      supaUser,
      isTechnicianAuth ? 'technician' : 'customer'
    );
    const resolvedRole =
      bundle?.profile?.role ||
      (isTechnicianAuth ? 'technician' : 'customer');

    if (resolvedRole === 'admin') {
      window.history.pushState({}, '', '/admin');
      onSuccessRedirect('admin', false);
      return;
    }

    if (resolvedRole === 'technician' || isTechnicianAuth) {
      if (!bundle?.technicianProfile) {
        window.history.pushState({}, '', '/technician-onboarding');
        onNavigate('technician-onboarding');
        return;
      }
      window.history.pushState({}, '', '/technician');
      onSuccessRedirect('technician', false);
      return;
    }

    window.history.pushState({}, '', '/dashboard');
    onSuccessRedirect('customer', false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (contactType === 'email') {
      const normalizedEmail = contact.trim();
      if (!isValidEmail(normalizedEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (!password) {
        setError('Please enter your password.');
        return;
      }

      setSubmitting(true);
      try {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (signInError) {
          const lower = signInError.message.toLowerCase();
          if (lower.includes('email not confirmed') || lower.includes('confirm')) {
            setConfirmModalEmail(normalizedEmail);
          } else {
            setError(signInError.message);
          }
          return;
        }

        if (!data?.session) {
          setConfirmModalEmail(normalizedEmail);
          return;
        }

        setSignupNotice(false);
        await routeAfterVerifiedLogin(data.user);
      } catch (err: any) {
        setError(err.message || 'Could not sign in. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (contactType === 'phone') {
      const digits = contact.replace(/\D/g, '');
      const lastTen = digits.length > 10 ? digits.slice(-10) : digits;
      if (!/^\d{10}$/.test(lastTen)) {
        setError('Please enter a valid 10-digit mobile number.');
        return;
      }
      const e164 = formatIndianPhoneE164(lastTen);

      // Step 2: verify OTP
      if (otpSent) {
        const cleanedOtp = otpCode.replace(/\D/g, '');
        if (!/^\d{6}$/.test(cleanedOtp)) {
          setError('Please enter the 6-digit OTP sent to your mobile number.');
          return;
        }

        setSubmitting(true);
        try {
          const { data, error: verifyError } = await supabase.auth.verifyOtp({
            phone: e164,
            token: cleanedOtp,
            type: 'sms',
          });

          if (verifyError) {
            setError(verifyError.message);
            return;
          }

          if (!data?.session) {
            setError('Invalid or expired OTP. Please try again.');
            return;
          }

          setSignupNotice(false);
          await routeAfterVerifiedLogin(data.user);
        } catch (err: any) {
          setError(err.message || 'OTP verification failed. Please try again.');
        } finally {
          setSubmitting(false);
        }
        return;
      }

      // Step 1: send OTP
      setSubmitting(true);
      setOtpStatus(null);
      try {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          phone: e164,
          options: {
            data: {
              phone: e164,
              role: isTechnicianAuth ? 'technician' : 'customer',
            },
          },
        });

        if (otpError) {
          setError(otpError.message);
          return;
        }

        setOtpSent(true);
        setOtpCode('');
        setResendCooldown(60);
        setOtpStatus(`A 6-digit verification code has been sent to ${e164}.`);
      } catch (err: any) {
        setError(err.message || 'Could not send OTP. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setError('Please enter a valid 10-digit mobile number or email address.');
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || submitting) return;
    setError(null);
    setOtpStatus(null);
    setSubmitting(true);
    try {
      const e164 = formatIndianPhoneE164(contact);
      const { error: otpError } = await supabase.auth.signInWithOtp({
        phone: e164,
        options: {
          data: {
            phone: e164,
            role: isTechnicianAuth ? 'technician' : 'customer',
          },
        },
      });
      if (otpError) {
        setError(otpError.message);
        return;
      }
      setOtpCode('');
      setResendCooldown(60);
      setOtpStatus(`A new 6-digit verification code has been sent to ${e164}.`);
    } catch (err: any) {
      setError(err.message || 'Could not resend OTP. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const getButtonLabel = () => {
    if (submitting) {
      if (otpSent) return 'Verifying OTP...';
      if (contactType === 'phone') return 'Sending OTP...';
      return 'Signing In...';
    }
    if (otpSent) return 'Verify OTP & Sign In';
    if (contactType === 'phone') return 'Send Login OTP';
    if (contactType === 'email') return 'Sign In';
    return 'Continue';
  };

  const handleLaunchDemoTechnician = async () => {
    setError(null);
    setLoadingDemo(true);
    try {
      const res = await apiRequest<
        { sessionToken: string } & AccountBundleResponse
      >('/api/auth/demo-technician', { method: 'POST' });
      applyOtpLoginBundle(res.sessionToken, {
        profile: res.profile,
        addresses: res.addresses || [],
        technicianProfile: res.technicianProfile || null,
        savedTechnicianIds: res.savedTechnicianIds || [],
      });
      window.history.pushState({}, '', '/technician');
      onSuccessRedirect('technician', false);
    } catch (err: any) {
      setError(
        err?.message || 'Could not launch the demo technician account.'
      );
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <button
        type="button"
        onClick={() => onNavigate('landing', 'role-selection')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6A85] hover:text-[#0A1733] mb-6 cursor-pointer transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Customer / Technician Selection</span>
      </button>

      <div className="bg-white rounded-2xl border border-[#DDE5F0] shadow-sm p-6 sm:p-8">
        <div className="mb-6 pb-5 border-b border-[#E9EFF7] flex items-center justify-between gap-4">
          <FixonixLogo variant="light" size="sm" />
          <span className="w-9 h-9 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] text-[#2B74FF] flex items-center justify-center shrink-0">
            {isTechnicianAuth ? (
              <Wrench className="w-4 h-4" />
            ) : (
              <User className="w-4 h-4" />
            )}
          </span>
        </div>

        <h1 className="text-2xl font-bold text-[#0A1733]">
          {isTechnicianAuth ? 'Technician Login' : 'Existing Customer Login'}
        </h1>

        <p className="mt-1.5 text-sm text-[#5A6A85]">
          Enter your registered mobile number or email address to open your{' '}
          {isTechnicianAuth ? 'Technician Portal' : 'Customer Dashboard'}.
        </p>

        {/* Simple Two-Option Switcher: New Customer vs Existing Customer */}
        {!isTechnicianAuth && (
          <div className="mt-6 grid grid-cols-2 gap-1 p-1 bg-[#E9EFF7] border border-[#DDE5F0] rounded-xl">
            <button
              type="button"
              onClick={onSwitchToSignUp}
              className="py-2 text-xs font-semibold rounded-lg transition-colors text-[#5A6A85] hover:text-[#0A1733] cursor-pointer"
            >
              New Customer
            </button>
            <button
              type="button"
              className="py-2 text-xs font-semibold rounded-lg transition-colors bg-white text-[#0A1733] shadow-sm cursor-pointer"
            >
              Existing Customer
            </button>
          </div>
        )}

        {signupNotice && (
          <div className="mt-5 p-3.5 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] text-xs text-[#0A1733] font-medium flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-0.5" />
            <span>
              Your account has been created. Please verify your email from your Gmail inbox before signing in.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0A1733] mb-1">
              Mobile Number or Email Address *
            </label>
            <input
              type="text"
              required
              disabled={otpSent}
              value={contact}
              onChange={(e) => {
                setContact(e.target.value);
                setError(null);
              }}
              placeholder="10-digit mobile number or you@gmail.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF] disabled:bg-[#F3F6FB] disabled:opacity-70"
            />
          </div>

          {contactType === 'email' && (
            <div>
              <label className="block text-xs font-semibold text-[#0A1733] mb-1">
                Password *
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>
          )}

          {otpSent && (
            <div>
              <label className="block text-xs font-semibold text-[#0A1733] mb-1">
                6-Digit Verification OTP *
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="Enter 6-digit OTP"
                className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>
          )}

          {otpStatus && (
            <div className="p-3 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] text-xs text-[#0A1733] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-0.5" />
              <span>{otpStatus}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{getButtonLabel()}</span>
          </button>

          {otpSent && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={resendCooldown > 0 || submitting}
                onClick={handleResendOtp}
                className="text-xs font-semibold text-[#2B74FF] hover:text-[#1D5FE0] disabled:text-[#8A98B0] disabled:cursor-not-allowed cursor-pointer"
              >
                {resendCooldown > 0
                  ? `Resend OTP in ${resendCooldown}s`
                  : 'Resend OTP'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode('');
                  setOtpStatus(null);
                  setResendCooldown(0);
                  setError(null);
                }}
                className="text-xs font-semibold text-[#5A6A85] hover:text-[#0A1733] cursor-pointer"
              >
                Change mobile or email
              </button>
            </div>
          )}
        </form>

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}

        {isTechnicianAuth && (
          <div className="mt-5 p-4 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] space-y-2.5">
            <div className="text-xs font-semibold text-[#0A1733]">
              Preview the complete Technician Dashboard
            </div>
            <p className="text-[11px] text-[#5A6A85] leading-relaxed">
              Launch an approved sample technician account (<strong>Rajesh Sharma</strong> · Koramangala, Bengaluru) pre-loaded with jobs across all status tabs, availability hours, and service settings.
            </p>
            <button
              type="button"
              disabled={loadingDemo || submitting}
              onClick={handleLaunchDemoTechnician}
              className="w-full py-2.5 px-4 bg-[#0A1733] hover:bg-[#172744] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loadingDemo
                ? 'Opening Demo Dashboard...'
                : 'Open Demo Technician Dashboard'}
            </button>
          </div>
        )}

        <div className="mt-6 pt-6 border-t border-[#E9EFF7] text-center text-xs text-[#5A6A85] space-y-1.5">
          {isTechnicianAuth ? (
            <>
              <div>
                Not registered as a technician yet?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('technician-onboarding')}
                  className="font-semibold text-[#2B74FF] hover:text-[#1D5FE0] hover:underline cursor-pointer"
                >
                  Join as Technician
                </button>
              </div>
              <div>
                Looking to book a repair?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('customer-auth', 'login')}
                  className="font-semibold text-[#0A1733] hover:text-[#2B74FF] hover:underline cursor-pointer"
                >
                  Switch to Customer Login
                </button>
              </div>
            </>
          ) : (
            <div>
              Are you a mobile or laptop technician?{' '}
              <button
                type="button"
                onClick={() => onNavigate('customer-auth', 'technician-login')}
                className="font-semibold text-[#2B74FF] hover:text-[#1D5FE0] hover:underline cursor-pointer"
              >
                Switch to Technician Login
              </button>
            </div>
          )}
        </div>
      </div>

      <EmailConfirmationModal
        isOpen={Boolean(confirmModalEmail)}
        email={confirmModalEmail || ''}
        title="Verify your email from Gmail"
        message="We sent a verification link to your email address. Please open your Gmail inbox and confirm your email first, then click sign in to open your dashboard."
        buttonLabel="Got it, back to Sign In"
        onConfirm={() => setConfirmModalEmail(null)}
        onClose={() => setConfirmModalEmail(null)}
      />
    </div>
  );
};
