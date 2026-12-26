import React, { useEffect, useState } from 'react';
import { LogOut, Trash2, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { supabase } from './supabaseClient';
import { auth as firebaseAuth } from './lib/firebase';
import { getOtpSessionToken } from './lib/api';
import { Navbar, type AppView } from './components/Navbar';
import { Footer } from './components/Footer';
import { LocationModal } from './components/LocationModal';
import { LandingView } from './views/LandingView';
import { DiscoveryView } from './views/DiscoveryView';
import { CustomerAuthView } from './views/CustomerAuthView';
import { TechnicianOnboardingView } from './views/TechnicianOnboardingView';
import { CustomerDashboardView } from './views/CustomerDashboardView';
import { TechnicianDashboardView } from './views/TechnicianDashboardView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { FixonixLogo } from './components/FixonixLogo';
import type { PublicTechnician } from './types/marketplace';

const PRIVATE_VIEWS: AppView[] = [
  'customer-dashboard',
  'technician-dashboard',
  'admin-dashboard',
];

const MarketplaceShell: React.FC = () => {
  const { profile, loading, isAuthenticated, logout, deleteAccount } = useAuth();

  const [currentView, setCurrentView] = useState<AppView>(() => {
    const path = window.location.pathname;
    if (path === '/login' || path === '/signup') return 'customer-auth';
    if (path === '/dashboard') return 'customer-dashboard';
    if (path === '/technician') return 'technician-dashboard';
    if (path === '/technician-onboarding') return 'technician-onboarding';
    if (path === '/admin') return 'admin-dashboard';
    return 'landing';
  });
  const [authMode, setAuthMode] = useState<'signup' | 'login'>(() =>
    window.location.pathname === '/login' ? 'login' : 'signup'
  );
  const [authRole, setAuthRole] = useState<'customer' | 'technician'>('customer');
  const [roleSelectionIntent, setRoleSelectionIntent] = useState<'signup' | 'login'>(
    'signup'
  );
  const [locationModalOpen, setLocationModalOpen] = useState<boolean>(false);

  // Delete account confirmation modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
  const [deletingAccount, setDeletingAccount] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Repair booking intent state
  const [selectedDeviceIntent, setSelectedDeviceIntent] = useState<string>('all');
  const [selectedProblemIntent, setSelectedProblemIntent] = useState<string>('');
  const [preselectedTechnician, setPreselectedTechnician] =
    useState<PublicTechnician | null>(null);

  // When already signed in, keep users inside their own isolated dashboard instead of the public landing site
  useEffect(() => {
    if (loading) return;
    if (isAuthenticated && profile) {
      if (
        currentView === 'landing' ||
        currentView === 'discover' ||
        currentView === 'customer-auth'
      ) {
        if (profile.role === 'admin') {
          window.history.replaceState({}, '', '/admin');
          setCurrentView('admin-dashboard');
        } else if (profile.role === 'technician') {
          window.history.replaceState({}, '', '/technician');
          setCurrentView('technician-dashboard');
        } else {
          window.history.replaceState({}, '', '/dashboard');
          setCurrentView('customer-dashboard');
        }
      }
    }
  }, [loading, isAuthenticated, profile, currentView]);

  // Protect private pages — check Supabase session, Firebase session, or Phone OTP token
  useEffect(() => {
    let cancelled = false;
    if (!PRIVATE_VIEWS.includes(currentView)) return;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const hasAnySession = Boolean(
        data.session || firebaseAuth.currentUser || getOtpSessionToken()
      );
      if (!hasAnySession) {
        window.history.pushState({}, '', '/login');
        setAuthMode('login');
        setAuthRole('customer');
        setCurrentView('customer-auth');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentView]);

  const handleNavigate = (view: AppView, sectionOrMode?: string) => {
    // Logged-in users stay strictly inside their dashboard unless they logout or delete account
    if (isAuthenticated && profile && (view === 'landing' || view === 'discover')) {
      const target: AppView =
        profile.role === 'admin'
          ? 'admin-dashboard'
          : profile.role === 'technician'
          ? 'technician-dashboard'
          : 'customer-dashboard';
      setCurrentView(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (view === 'customer-auth') {
      if (sectionOrMode === 'technician-login') {
        setAuthMode('login');
        setAuthRole('technician');
        window.history.pushState({}, '', '/login');
      } else if (sectionOrMode === 'login') {
        setAuthMode('login');
        setAuthRole('customer');
        window.history.pushState({}, '', '/login');
      } else {
        setAuthMode('signup');
        setAuthRole('customer');
        window.history.pushState({}, '', '/signup');
      }
    } else if (view === 'landing' && window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    } else if (view === 'customer-dashboard') {
      window.history.pushState({}, '', '/dashboard');
    } else if (view === 'technician-dashboard') {
      window.history.pushState({}, '', '/technician');
    } else if (view === 'technician-onboarding') {
      window.history.pushState({}, '', '/technician-onboarding');
    } else if (view === 'admin-dashboard') {
      window.history.pushState({}, '', '/admin');
    }

    let scrollTargetId = sectionOrMode;

    if (view === 'landing') {
      if (sectionOrMode === 'role-selection-login') {
        setRoleSelectionIntent('login');
        scrollTargetId = 'role-selection';
      } else if (sectionOrMode === 'role-selection-signup') {
        setRoleSelectionIntent('signup');
        scrollTargetId = 'role-selection';
      } else if (sectionOrMode === 'role-selection') {
        scrollTargetId = 'role-selection';
      } else if (sectionOrMode === 'contact-support') {
        scrollTargetId = 'contact-support';
      }
    }

    setCurrentView(view);

    if (view === 'landing' && scrollTargetId) {
      setTimeout(() => {
        const el = document.getElementById(scrollTargetId!);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectRepairIntent = (deviceType: string, problem?: string) => {
    setSelectedDeviceIntent(deviceType);
    setSelectedProblemIntent(problem || '');
    setPreselectedTechnician(null);

    if (isAuthenticated && profile?.role === 'customer') {
      handleNavigate('customer-dashboard');
    } else {
      handleNavigate('discover');
    }
  };

  const handleBookTechnician = async (tech: PublicTechnician) => {
    setPreselectedTechnician(tech);
    const { data } = await supabase.auth.getSession();
    const hasAnySession = Boolean(
      data.session || firebaseAuth.currentUser || getOtpSessionToken()
    );
    if (!hasAnySession) {
      window.history.pushState({}, '', '/login');
      setAuthMode('login');
      setAuthRole('customer');
      setCurrentView('customer-auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (profile?.role === 'admin') {
      handleNavigate('admin-dashboard');
      return;
    }
    if (profile?.role === 'technician') {
      handleNavigate('technician-dashboard');
      return;
    }
    handleNavigate('customer-dashboard');
  };

  const handleAuthSuccessRedirect = (
    role: 'customer' | 'technician' | 'admin',
    needsLocationSetup: boolean
  ) => {
    if (role === 'admin') {
      window.history.pushState({}, '', '/admin');
      setCurrentView('admin-dashboard');
    } else if (role === 'technician') {
      window.history.pushState({}, '', '/technician');
      setCurrentView('technician-dashboard');
    } else {
      window.history.pushState({}, '', '/dashboard');
      setCurrentView('customer-dashboard');
      if (needsLocationSetup) {
        setLocationModalOpen(true);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDashboardLogout = async () => {
    await logout();
    window.history.pushState({}, '', '/');
    setCurrentView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      await deleteAccount();
      setDeleteModalOpen(false);
      window.history.pushState({}, '', '/');
      setCurrentView('landing');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setDeleteError(err?.message || 'Could not delete your account. Please try again.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const isDashboardView = PRIVATE_VIEWS.includes(currentView);
  const dashboardTitle =
    currentView === 'admin-dashboard'
      ? 'Admin Console'
      : currentView === 'technician-dashboard'
      ? 'Technician Dashboard'
      : 'Customer Dashboard';

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#0A1733] text-sm text-[#C5D1E2]">
        <FixonixLogo variant="dark" layout="stacked" size="lg" showTagline />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FB] text-[#0A1733]">
      {isDashboardView ? (
        /* Isolated Dashboard Header — Only Logout & Delete Account, no marketing site links */
        <header className="sticky top-0 z-40 bg-[#0A1733] text-white border-b border-white/10">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 h-16">
            <div className="flex items-center gap-4 min-w-0">
              <FixonixLogo variant="dark" size="md" />
              <span className="hidden sm:inline-block h-5 w-px bg-white/15" />
              <span className="hidden sm:inline-block text-sm font-semibold text-[#C5D1E2] truncate">
                {dashboardTitle}
              </span>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {profile?.fullName && (
                <span className="hidden md:inline-block text-xs font-medium text-[#C5D1E2] mr-1 truncate max-w-[160px]">
                  {profile.fullName}
                </span>
              )}
              <button
                type="button"
                onClick={handleDashboardLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-100 bg-red-600/80 hover:bg-red-600 border border-red-400/40 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Account</span>
              </button>
            </div>
          </div>
        </header>
      ) : (
        <Navbar currentView={currentView} onNavigate={handleNavigate} />
      )}

      <main className="flex-1">
        {currentView === 'landing' && (
          <LandingView
            roleSelectionIntent={roleSelectionIntent}
            onChangeRoleIntent={setRoleSelectionIntent}
            onNavigate={handleNavigate}
            onSelectRepairIntent={handleSelectRepairIntent}
            onBookTechnician={handleBookTechnician}
          />
        )}

        {currentView === 'discover' && (
          <DiscoveryView
            initialDeviceFilter={selectedDeviceIntent}
            initialProblemFilter={selectedProblemIntent}
            onOpenLocationModal={() => setLocationModalOpen(true)}
            onBookTechnician={handleBookTechnician}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'customer-auth' && (
          <CustomerAuthView
            initialMode={authMode}
            authRole={authRole}
            onSuccessRedirect={handleAuthSuccessRedirect}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'technician-onboarding' && (
          <TechnicianOnboardingView onNavigate={handleNavigate} />
        )}

        {currentView === 'customer-dashboard' && (
          <CustomerDashboardView
            initialTab="overview"
            preselectedDevice={
              selectedDeviceIntent !== 'all' ? selectedDeviceIntent : undefined
            }
            preselectedProblem={selectedProblemIntent || undefined}
            preselectedTechnician={preselectedTechnician}
            onClearPreselectedTechnician={() => setPreselectedTechnician(null)}
            onOpenLocationModal={() => setLocationModalOpen(true)}
            onRequestDeleteAccount={() => {
              setDeleteError(null);
              setDeleteModalOpen(true);
            }}
            onLogout={handleDashboardLogout}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'technician-dashboard' && (
          <TechnicianDashboardView
            onLogout={handleDashboardLogout}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'admin-dashboard' && (
          <AdminDashboardView onNavigate={handleNavigate} />
        )}
      </main>

      {!isDashboardView && <Footer onNavigate={handleNavigate} />}

      <LocationModal
        isOpen={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />

      {/* Delete Account Confirmation Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1733]/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div className="relative w-full max-w-md rounded-2xl bg-white border border-[#DDE5F0] shadow-2xl p-6 sm:p-7">
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#5A6A85] hover:text-[#0A1733] hover:bg-[#F3F6FB] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mb-4">
              <Trash2 className="w-5 h-5" />
            </div>

            <h2
              id="delete-account-title"
              className="text-lg font-bold text-[#0A1733]"
            >
              Delete your account?
            </h2>
            <p className="mt-2 text-sm text-[#5A6A85] leading-relaxed">
              This will permanently remove your profile, saved addresses, and booking history from FIXONIX and sign you out. This action cannot be undone.
            </p>

            {deleteError && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2.5 text-sm font-semibold text-[#0A1733] bg-[#F3F6FB] hover:bg-[#E9EFF7] rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleConfirmDeleteAccount}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
              >
                {deletingAccount ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MarketplaceShell />
    </AuthProvider>
  );
}
