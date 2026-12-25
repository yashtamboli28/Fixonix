import React, { useState } from 'react';
import { Mail, X } from 'lucide-react';
import { FixonixLogo } from './FixonixLogo';
import { ADMIN_SUPPORT_EMAIL } from './ContactSupportSection';
import type { AppView } from './Navbar';

interface FooterProps {
  onNavigate: (view: AppView, sectionId?: string) => void;
}

type PolicyTopic = 'privacy' | 'terms' | 'safety' | 'support' | null;

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const [activePolicy, setActivePolicy] = useState<PolicyTopic>(null);

  const policyContent: Record<
    Exclude<PolicyTopic, null>,
    { title: string; paragraphs: string[] }
  > = {
    privacy: {
      title: 'Privacy & Data Protection Policy',
      paragraphs: [
        'Customer residential addresses and contact phone numbers are never displayed publicly on FIXONIX. Your service address is shared exclusively with the verified technician you choose to book.',
        'Technician discovery cards expose only safe public business information: name, verification status, skills, supported brands, general service area, and approximate distance.',
        'Location coordinates are stored only after explicit consent and may be updated or switched to manual city/pincode entry at any time.',
      ],
    },
    terms: {
      title: 'Platform Terms of Use',
      paragraphs: [
        'FIXONIX operates as a two-sided local discovery and booking marketplace connecting customers across India with independent mobile and laptop repair technicians.',
        'All technician registrations undergo manual administrator verification before appearing in public search results. Technicians cannot approve their own profiles.',
        'For this MVP release, repair charges are settled directly with the technician offline ("Pay Technician Directly") after inspection and agreed service completion.',
      ],
    },
    safety: {
      title: 'Device Backup & Repair Safety Guidelines',
      paragraphs: [
        'Before handing over a smartphone or laptop, back up critical personal files and remove SIM or memory cards if not required for diagnostics.',
        'Confirm the diagnostic quote directly with your assigned technician before hardware part replacement begins.',
        'Inspect screen touch response, charging, audio, and camera functionality upon repair completion before making direct offline payment.',
      ],
    },
    support: {
      title: 'Customer & Technician Support',
      paragraphs: [
        'Support Hours: Monday to Sunday, 09:00 IST – 20:00 IST.',
        `Admin Support Email: ${ADMIN_SUPPORT_EMAIL}`,
        'Use the Contact Support form on the homepage or inside your Customer Dashboard for fast ticket follow-up on complaints, bookings, and OTP verification.',
      ],
    },
  };

  return (
    <footer className="bg-[#0A1733] text-[#C5D1E2] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-4">
            <FixonixLogo variant="dark" size="md" />
            <p className="text-sm text-[#8A98B0] leading-relaxed">
              Doorstep mobile phone and laptop repair powered by verified local technicians across India.
            </p>
            <a
              href={`mailto:${ADMIN_SUPPORT_EMAIL}`}
              className="inline-flex items-center gap-1.5 text-xs text-[#C5D1E2] hover:text-[#5B94FF] transition-colors break-all"
            >
              <Mail className="w-3.5 h-3.5 text-[#5B94FF] shrink-0" />
              <span>{ADMIN_SUPPORT_EMAIL}</span>
            </a>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4 font-display">Marketplace</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('landing')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('landing', 'services')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Repair Services
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Find a Technician
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('landing', 'how-it-works')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  How It Works
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4 font-display">Get Started</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('customer-auth', 'signup')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Continue as Customer
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('technician-onboarding')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Join as Technician
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('landing', 'role-selection-login')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Existing Account Login
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4 font-display">Support & Policies</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('landing', 'contact-support')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Contact Support
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActivePolicy('safety')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Repair Safety Checklist
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActivePolicy('privacy')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActivePolicy('terms')}
                  className="hover:text-[#5B94FF] transition-colors cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8A98B0]">
          <p>© {new Date().getFullYear()} FIXONIX Doorstep Electronics Repair. All rights reserved.</p>
          <p>Admin Support: {ADMIN_SUPPORT_EMAIL}</p>
        </div>
      </div>

      {activePolicy && (
        <div
          className="fixed inset-0 z-50 bg-[#060F21]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white text-[#0A1733] rounded-2xl max-w-lg w-full p-6 border border-[#DDE5F0] shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#DDE5F0]">
              <h3 className="text-lg font-bold text-[#0A1733]">
                {policyContent[activePolicy].title}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#5A6A85] hover:bg-[#F3F6FB] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="py-5 space-y-3 text-sm text-[#465672] leading-relaxed">
              {policyContent[activePolicy].paragraphs.map((text, idx) => (
                <p key={idx}>{text}</p>
              ))}
            </div>
            <div className="pt-3 border-t border-[#E9EFF7] flex justify-end">
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#2B74FF] rounded-xl hover:bg-[#1D5FE0] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};
