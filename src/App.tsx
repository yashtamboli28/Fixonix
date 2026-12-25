import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { supabase } from './supabaseClient';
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
import type { PublicTechnician } from './types/marketplace';

const PRIVATE_VIEWS: AppView[] = [
  'customer-dashboard',
  'technician-dashboard',
  'admin-dashboard',
];

const MarketplaceShell: React.FC = () => {
  const { profile, loading } = useAuth();

  const [currentView, setCurrentView] = useState<AppView>(() =>
    window.location.pathname === '/login' ? 'customer-auth' : 'landing'
  );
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

  // Protect private pages with supabase.auth.getSession() — if no session, redirect to /login
  useEffect(() => {
    let cancelled = false;
    if (!PRIVATE_VIEWS.includes(currentView)) return;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (!data.session) {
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
      }
    }

    setCurrentView(view);

    if (view === 'landing' && scrollTargetId) {
      setTimeout(() => {
        const el = document.getElementById(scrollTargetId!);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

    if (profile?.role === 'customer') {
      setCurrentView('customer-dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setCurrentView('discover');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBookTechnician = async (tech: PublicTechnician) => {
    setPreselectedTechnician(tech);
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      window.history.pushState({}, '', '/login');
      setAuthMode('login');
      setAuthRole('customer');
      setCurrentView('customer-auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (profile?.role === 'admin') {
      setCurrentView('admin-dashboard');
      return;
    }
    if (profile?.role === 'technician') {
      setCurrentView('technician-dashboard');
      return;
    }
    setCurrentView('customer-dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccessRedirect = (
    role: 'customer' | 'technician' | 'admin',
    needsLocationSetup: boolean
  ) => {
    if (role === 'admin') {
      setCurrentView('admin-dashboard');
    } else if (role === 'technician') {
      setCurrentView('technician-dashboard');
    } else {
      setCurrentView('customer-dashboard');
      if (needsLocationSetup) {
        setLocationModalOpen(true);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading Fixora Marketplace...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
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
            initialTab={preselectedTechnician ? 'book' : 'overview'}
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
