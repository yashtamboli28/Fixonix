import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FixonixLogo } from './FixonixLogo';

export type AppView =
  | 'landing'
  | 'discover'
  | 'customer-auth'
  | 'technician-onboarding'
  | 'customer-dashboard'
  | 'technician-dashboard'
  | 'admin-dashboard';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentView, onNavigate }) => {
  const { profile, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  const getDashboardTarget = (): AppView => {
    if (!profile) return 'customer-auth';
    if (profile.role === 'admin') return 'admin-dashboard';
    if (profile.role === 'technician') return 'technician-dashboard';
    return 'customer-dashboard';
  };

  const getDashboardLabel = () => {
    if (!profile) return 'Get Started';
    if (profile.role === 'admin') return 'Admin Console';
    if (profile.role === 'technician') return 'Technician Portal';
    return 'My Dashboard';
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0A1733] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-8 px-4 sm:px-6 lg:px-8 h-16">
        {/* Zone 1: Official FIXONIX Horizontal Snap X Logo */}
        <button
          type="button"
          onClick={() => handleNavClick('landing')}
          className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2B74FF] rounded-lg"
          aria-label="FIXONIX Home"
        >
          <FixonixLogo variant="dark" size="md" />
        </button>

        {/* Zone 2: Clean typographic navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#C5D1E2]">
          <button
            type="button"
            onClick={() => handleNavClick('landing')}
            className={`hover:text-white underline-offset-8 hover:underline decoration-[#2B74FF] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'landing' ? 'text-white underline decoration-[#2B74FF] decoration-2' : ''
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'services')}
            className="hover:text-white underline-offset-8 hover:underline decoration-[#2B74FF] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'how-it-works')}
            className="hover:text-white underline-offset-8 hover:underline decoration-[#2B74FF] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('discover')}
            className={`hover:text-white underline-offset-8 hover:underline decoration-[#2B74FF] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'discover' ? 'text-white underline decoration-[#2B74FF] decoration-2' : ''
            }`}
          >
            Find a Technician
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'about-us')}
            className="hover:text-white underline-offset-8 hover:underline decoration-[#2B74FF] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            About Us
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'contact-support')}
            className="hover:text-white underline-offset-8 hover:underline decoration-[#2B74FF] decoration-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Support
          </button>
        </nav>

        {/* Zone 3: Auth / Primary Fix Blue Action */}
        <div className="hidden md:flex items-center gap-5 shrink-0">
          {profile ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  handleNavClick('landing');
                }}
                className="text-sm font-semibold text-[#C5D1E2] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Logout
              </button>
              <button
                type="button"
                onClick={() => handleNavClick(getDashboardTarget())}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#2B74FF] rounded-xl hover:bg-[#1D5FE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {getDashboardLabel()}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleNavClick('landing', 'role-selection-login')}
                className="text-sm font-semibold text-white hover:text-[#5B94FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('landing', 'role-selection-signup')}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#2B74FF] rounded-xl hover:bg-[#1D5FE0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Get Started
              </button>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="md:hidden p-2 rounded-lg text-[#C5D1E2] hover:bg-white/10 transition-colors cursor-pointer"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-[#0A1733] border-t border-white/10 px-4 pt-3 pb-5 space-y-1.5">
          <button
            type="button"
            onClick={() => handleNavClick('landing')}
            className="block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-[#E9EFF7] hover:bg-white/10"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'services')}
            className="block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-[#E9EFF7] hover:bg-white/10"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'how-it-works')}
            className="block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-[#E9EFF7] hover:bg-white/10"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('discover')}
            className="block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-[#E9EFF7] hover:bg-white/10"
          >
            Find a Technician
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'about-us')}
            className="block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-[#E9EFF7] hover:bg-white/10"
          >
            About Us
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('landing', 'contact-support')}
            className="block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium text-[#E9EFF7] hover:bg-white/10"
          >
            Support
          </button>

          <div className="pt-3 mt-2 border-t border-white/10 flex flex-col gap-2">
            {profile ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNavClick(getDashboardTarget())}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#2B74FF] rounded-xl hover:bg-[#1D5FE0]"
                >
                  {getDashboardLabel()}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    handleNavClick('landing');
                  }}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#C5D1E2] border border-white/20 rounded-xl hover:bg-white/10"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNavClick('landing', 'role-selection-login')}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white border border-white/20 rounded-xl hover:bg-white/10"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('landing', 'role-selection-signup')}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#2B74FF] rounded-xl hover:bg-[#1D5FE0]"
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
