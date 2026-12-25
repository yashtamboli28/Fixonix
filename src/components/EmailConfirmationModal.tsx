import React from 'react';
import { CheckCircle2, MailCheck, X } from 'lucide-react';
import { SnapXIcon } from './FixonixLogo';

interface EmailConfirmationModalProps {
  isOpen: boolean;
  email: string;
  title?: string;
  message?: string;
  buttonLabel?: string;
  onConfirm: () => void;
  onClose?: () => void;
}

export const EmailConfirmationModal: React.FC<EmailConfirmationModalProps> = ({
  isOpen,
  email,
  title = 'Confirm your email address',
  message,
  buttonLabel = 'Go to Sign In',
  onConfirm,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060F21]/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-confirmation-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#DDE5F0] shadow-2xl p-6 sm:p-7 text-center relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-[#5A6A85] hover:text-[#0A1733] hover:bg-[#F3F6FB] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-[#0A1733] flex items-center justify-center shadow-md shadow-[#0A1733]/20">
          <SnapXIcon variant="dark" className="w-7 h-7" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF1FF] border border-[#BDD4FF] text-[11px] font-semibold text-[#1A58D6] mb-3">
          <MailCheck className="w-3.5 h-3.5" />
          <span>Verification email sent</span>
        </div>

        <h2
          id="email-confirmation-title"
          className="text-xl font-bold text-[#0A1733]"
        >
          {title}
        </h2>

        <p className="mt-2.5 text-sm text-[#5A6A85] leading-relaxed">
          {message ||
            'FIXONIX has sent a confirmation email to your email ID. Kindly open your inbox and confirm your address before logging in.'}
        </p>

        {email && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-[#F3F6FB] border border-[#DDE5F0] text-xs font-mono text-[#0A1733] flex items-center justify-center gap-2 break-all">
            <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0" />
            <span>{email}</span>
          </div>
        )}

        <p className="mt-3 text-[11px] text-[#5A6A85]">
          Did not see it yet? Please check your spam or promotions folder, then come back and sign in.
        </p>

        <button
          type="button"
          onClick={onConfirm}
          className="mt-6 w-full py-3 px-4 rounded-xl bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
};
