import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Headphones,
  Mail,
  Send,
} from 'lucide-react';

export const ADMIN_SUPPORT_EMAIL = 'ytamboli943@gmail.com';

interface ContactSupportSectionProps {
  defaultName?: string;
  defaultEmail?: string;
  defaultPhone?: string;
  compact?: boolean;
}

export const ContactSupportSection: React.FC<ContactSupportSectionProps> = ({
  defaultName = '',
  defaultEmail = '',
  defaultPhone = '',
  compact = false,
}) => {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState(defaultPhone);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketInfo, setTicketInfo] = useState<{
    ticketId: string;
    message: string;
  } | null>(null);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(ADMIN_SUPPORT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTicketInfo(null);

    const cleanedPhone = phone.replace(/[^\d+]/g, '');
    if (message.trim().length < 10) {
      setError('Please describe your issue in at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: cleanedPhone,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not send your support request.');
        return;
      }
      setTicketInfo({
        ticketId: data.ticketId,
        message:
          data.message ||
          `Support request sent to ${ADMIN_SUPPORT_EMAIL}. Our admin team will reply shortly.`,
      });
      setSubject('');
      setMessage('');
    } catch {
      setError('Network error while sending support request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`grid grid-cols-1 ${
        compact ? 'lg:grid-cols-12 gap-5' : 'lg:grid-cols-12 gap-8'
      } items-start`}
    >
      {/* Left Admin Support Details Card */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl bg-[#0A1733] text-white border border-[#172744] shadow-lg shadow-[#0A1733]/10 p-6">
          <div className="w-11 h-11 rounded-xl bg-[#2B74FF] text-white flex items-center justify-center mb-4">
            <Headphones className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-white">
            Direct Admin Support
          </h3>
          <p className="mt-2 text-sm text-[#C5D1E2] leading-relaxed">
            Need help with a repair booking, email or Twilio OTP verification, technician onboarding, or a complaint? Reach our admin desk directly.
          </p>

          <div className="mt-5 rounded-xl bg-white/6 border border-white/15 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9FB2CF]">
              Admin Support Email
            </div>
            <a
              href={`mailto:${ADMIN_SUPPORT_EMAIL}`}
              className="mt-1.5 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#5B94FF] break-all transition-colors"
            >
              <Mail className="w-4 h-4 text-[#5B94FF] shrink-0" />
              <span>{ADMIN_SUPPORT_EMAIL}</span>
            </a>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B74FF] hover:bg-[#1D5FE0] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Email Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Email</span>
                  </>
                )}
              </button>
              <a
                href={`mailto:${ADMIN_SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Open Mail App</span>
              </a>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-[#9FB2CF]">
            <Clock className="w-4 h-4 text-[#5B94FF] shrink-0" />
            <span>Responses within 24 hours, Mon–Sun · 9 AM – 8 PM IST</span>
          </div>
        </div>
      </div>

      {/* Right Support Inquiry Form */}
      <div className="lg:col-span-7">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#F3F6FB] border border-[#DDE5F0] p-6 space-y-4"
        >
          <div className="pb-3 border-b border-[#DDE5F0]">
            <h3 className="text-lg font-bold text-[#0A1733]">
              Send a Support Request
            </h3>
            <p className="text-xs text-[#5A6A85] mt-1">
              All fields are required. Your message is logged for{' '}
              <span className="text-[#0A1733] font-semibold">{ADMIN_SUPPORT_EMAIL}</span>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
                Subject *
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Booking issue, OTP help, complaint..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2C3E5D] mb-1">
              Message *
            </label>
            <textarea
              required
              rows={4}
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your issue or question in detail..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#C5D1E2] text-[#0A1733] placeholder-[#8A98B0] rounded-xl focus:outline-none focus:border-[#2B74FF]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {ticketInfo && (
            <div className="p-3.5 rounded-xl bg-[#EAF1FF] border border-[#BDD4FF] text-xs text-[#0A1733] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#2B74FF] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#0A1733]">
                  Ticket {ticketInfo.ticketId} received
                </div>
                <p className="mt-0.5 text-[#2C3E5D]">{ticketInfo.message}</p>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#2B74FF] hover:bg-[#1D5FE0] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Sending Request...' : 'Send to Support'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
