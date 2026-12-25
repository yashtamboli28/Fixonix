import React, { useEffect, useState } from 'react';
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
  const { profile, loading, isAuthenticated } = useAuth();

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

  // Repair booking intent state
  const [selectedDeviceIntent, setSelectedDeviceIntent] = useState<string>('all');
  const [selectedProblemIntent, setSelectedProblemIntent] = useState<string>('');
  const [preselectedTechnician, setPreselectedTechnician] =
    useState<PublicTechnician | null>(null);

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

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#0A1733] text-sm text-[#C5D1E2]">
        <FixonixLogo variant="dark" layout="stacked" size="lg" showTagline />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FB] text-[#0A1733]">
      <Navbar currentView={currentView} onNavigate={handleNavigate} />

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
            initialTab="book"
            preselectedDevice={
              selectedDeviceIntent !== 'all' ? selectedDeviceIntent : undefined
            }
            preselectedProblem={selectedProblemIntent || undefined}
            preselectedTechnician={preselectedTechnician}
            onClearPreselectedTechnician={() => setPreselectedTechnician(null)}
            onOpenLocationModal={() => setLocationModalOpen(true)}
            onNavigate={handleNavigate}
          />
        )}

        {currentView === 'technician-dashboard' && (
          <TechnicianDashboardView onNavigate={handleNavigate} />
        )}

        {currentView === 'admin-dashboard' && (
          <AdminDashboardView onNavigate={handleNavigate} />
        )}
      </main>

      <Footer onNavigate={handleNavigate} />

      <LocationModal
        isOpen={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />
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
