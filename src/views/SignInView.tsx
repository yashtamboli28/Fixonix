import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  Smartphone,
  User,
  Wrench,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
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

function formatIndianPhoneE164(input: string): string {
  const digits = input.replace(/\D/g, '');
  const lastTen = digits.length > 10 ? digits.slice(-10) : digits;
  return lastTen ? `+91${lastTen}` : '';
}

export const SignInView: React.FC<SignInViewProps> = ({
  authRole = 'customer',
  initialEmail = '',
  showSignupSuccess = false,
  onSwitchToSignUp,
  onSuccessRedirect,
  onNavigate,
}) => {
  const { syncSupabaseAccount } = useAuth();
  const [authChannel, setAuthChannel] = useState<'email' | 'phone'>('email');

  const [email, setEmail] = useState(() => {
    if (initialEmail) return initialEmail;
    const params = new URLSearchParams(window.location.search);
    return params.get('email') || '';
  });
  const [password, setPassword] = useState('');

  // Mobile Twilio OTP login state
  const [mobile, setMobile] = useState('');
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

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  useEffect(() => {
    setSignupNotice(showSignupSuccess);
  }, [showSignupSuccess]);

  const isTechnicianAuth = authRole === 'technician';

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

    // Confirmed customers land immediately in Customer Dashboard (Complaint & Booking tab)
    window.history.pushState({}, '', '/dashboard');
    onSuccessRedirect('customer', false);
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const normalizedEmail = email.trim();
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
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOtpStatus(null);

    const cleaned = mobile.replace(/\D/g, '').slice(-10);
    if (!/^\d{10}$/.test(cleaned)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const e164 = formatIndianPhoneE164(cleaned);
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
      setOtpStatus(
        `OTP request accepted for ${e164}. Check your SMS inbox and enter the 6-digit code before it expires (usually 60s).`
      );
    } catch (err: any) {
      setError(err.message || 'Could not send Twilio SMS OTP. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendPhoneOtp = async () => {
    if (resendCooldown > 0 || submitting) return;
    setError(null);
    setOtpStatus(null);
    setSubmitting(true);
    try {
      const e164 = formatIndianPhoneE164(mobile);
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
      setOtpStatus(
        `Fresh OTP requested for ${e164}. Enter the newest 6-digit SMS code.`
      );
    } catch (err: any) {
      setError(err.message || 'Could not resend OTP. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const e164 = formatIndianPhoneE164(mobile);
    const cleanedOtp = otpCode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError('Please enter the exact 6-digit verification OTP.');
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
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <button
        type="button"
        onClick={() => onNavigate('landing', 'role-selection-login')}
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
          {isTechnicianAuth ? 'Technician Login' : 'Customer Login'}
        </h1>

        <p className="mt-1.5 text-sm text-[#5A6A85]">
          {isTechnicianAuth
            ? 'Sign in with your registered email & password or Twilio mobile OTP to open your Technician Portal.'
            : 'Sign in with your email & password or Twilio mobile OTP to register complaints and book technicians.'}
        </p>

        {!isTechnicianAuth && (
          <div className="mt-6 grid grid-cols-2 gap-1 p-1 bg-[#E9EFF7] border border-[#DDE5F0] rounded-xl">
            <button
              type="button"
              onClick={onSwitchToSignUp}
              className="py-2 text-xs font-semibold rounded-lg transition-colors text-[#5A6A85] hover:text-[#0A1733] cursor-pointer"
            >
              New Customer Sign Up
            </button>
            <button
              type="button"
              className="py-2 text-xs font-semibold rounded-lg transition-colors bg-white text-[#0A1733] shadow-sm cursor-pointer"
            >
              Existing Customer Login
            </button>
          </div>
        )}

        {/* Dual Auth Toggle: Email vs Twilio Mobile OTP */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setAuthChannel('email');
              setError(null);
              setOtpStatus(null);
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              authChannel === 'email'
                ? 'bg-[#EAF1FF] border-[#2B74FF] text-[#0A1733]'
                : 'bg-white border-[#DDE5F0] text-[#5A6A85] hover:border-[#2B74FF] hover:text-[#0A1733]'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#2B74FF]" />
            <span>Email & Password</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthChannel('phone');
              setError(null);
              setOtpStatus(null);
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              authChannel === 'phone'
                ? 'bg-[#EAF1FF] border-[#2B74FF] text-[#0A1733]'
                : 'bg-white border-[#DDE5F0] text-[#5A6A85] hover:border-[#2B74FF] hover:text-[#0A1733]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 text-[#2B74FF]" />
            <span>Mobile Twilio OTP</span>
          </button>
        </div>

        {signupNotice && (
          <div className="mt-5 p-3.5 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] text-xs text-[#0A1733] font-medium flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-0.5" />
            <span>
              Your account has been created. Please check your email and confirm your address before logging in.
            </span>
          </div>
        )}

        {authChannel === 'email' ? (
          <form onSubmit={handleEmailSignIn} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0A1733] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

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

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{submitting ? 'Signing In...' : 'Sign In with Email'}</span>
            </button>
          </form>
        ) : (
          <form
            onSubmit={otpSent ? handleVerifyPhoneOtp : handleSendPhoneOtp}
            className="mt-5 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#0A1733] mb-1">
                Registered Mobile Number (+91) *
              </label>
              <div className="flex">
                <span className="inline-flex items-center px-3 rounded-l-xl bg-[#F3F6FB] border border-r-0 border-[#C5D1E2] text-xs font-semibold text-[#0A1733]">
                  +91
                </span>
                <input
                  type="tel"
                  required
                  disabled={otpSent}
                  maxLength={10}
                  value={mobile}
                  onChange={(e) =>
                    setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-r-xl focus:outline-none focus:border-[#2B74FF] disabled:bg-[#F3F6FB] disabled:opacity-70"
                />
              </div>
            </div>

            {otpSent && (
              <div>
                <label className="block text-xs font-semibold text-[#0A1733] mb-1">
                  6-Digit Twilio SMS OTP *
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
              <span>
                {submitting
                  ? otpSent
                    ? 'Verifying OTP...'
                    : 'Sending Twilio OTP...'
                  : otpSent
                  ? 'Verify OTP & Sign In'
                  : 'Send Twilio Login OTP'}
              </span>
            </button>

            {otpSent && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || submitting}
                  onClick={handleResendPhoneOtp}
                  className="text-xs font-semibold text-[#2B74FF] hover:text-[#1D5FE0] disabled:text-[#8A98B0] disabled:cursor-not-allowed cursor-pointer"
                >
                  {resendCooldown > 0
                    ? `Resend OTP in ${resendCooldown}s`
                    : 'Resend Fresh OTP'}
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
                  Change mobile number
                </button>
              </div>
            )}
          </form>
        )}

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
            <div className="font-semibold">{error}</div>
            {authChannel === 'phone' &&
              (error.toLowerCase().includes('token') ||
                error.toLowerCase().includes('expired') ||
                error.toLowerCase().includes('invalid')) && (
                <div className="text-[11px] text-red-800/90 leading-relaxed space-y-1.5 pt-1 border-t border-red-200">
                  <p>
                    Did not receive an SMS on +91? Supabase accepted the request, so Twilio likely blocked or delayed delivery (common on Twilio trial accounts, unverified +91 numbers, or India DLT sender rules) or the 60s code expired.
                  </p>
                  <p>
                    Check <strong>Twilio Console → Monitor → Logs → Messaging</strong> or add a test phone number in <strong>Supabase → Authentication → Providers → Phone</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthChannel('email');
                      setError(null);
                      setOtpStatus(null);
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#2B74FF] hover:text-[#1D5FE0] underline cursor-pointer pt-0.5"
                  >
                    Use Email & Password instead
                  </button>
                </div>
              )}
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
        title="Please confirm your email first"
        message="Our company sent a confirmation email to your mail ID. Please verify your email address from your inbox before logging in to your dashboard."
        buttonLabel="Got it, back to Sign In"
        onConfirm={() => setConfirmModalEmail(null)}
        onClose={() => setConfirmModalEmail(null)}
      />
    </div>
  );
};
