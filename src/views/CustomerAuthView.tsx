import React, { useEffect, useState } from 'react';
import { SignInView } from './SignInView';
import { SignUpView } from './SignUpView';
import type { AppView } from '../components/Navbar';

interface CustomerAuthViewProps {
  initialMode?: 'signup' | 'login';
  authRole?: 'customer' | 'technician';
  onSuccessRedirect: (
    role: 'customer' | 'technician' | 'admin',
    isNewLocationNeeded: boolean
  ) => void;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export const CustomerAuthView: React.FC<CustomerAuthViewProps> = ({
  initialMode = 'signup',
  authRole = 'customer',
  onSuccessRedirect,
  onNavigate,
}) => {
  const [mode, setMode] = useState<'signup' | 'login'>(
    authRole === 'technician' ? 'login' : initialMode
  );
  const [prefillEmail, setPrefillEmail] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('email') || '';
  });
  const [showSignupSuccess, setShowSignupSuccess] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('signup') === 'success';
  });

  useEffect(() => {
    setMode(authRole === 'technician' ? 'login' : initialMode);
  }, [initialMode, authRole]);

  const handleSwitchToSignIn = (emailFromSignup?: string, fromSignup = false) => {
    if (emailFromSignup !== undefined) {
      setPrefillEmail(emailFromSignup);
    }
    setShowSignupSuccess(fromSignup);
    setMode('login');
  };

  const handleSwitchToSignUp = () => {
    setShowSignupSuccess(false);
    window.history.pushState({}, '', '/signup');
    setMode('signup');
  };

  if (mode === 'login' || authRole === 'technician') {
    return (
      <SignInView
        authRole={authRole}
        initialEmail={prefillEmail}
        showSignupSuccess={showSignupSuccess}
        onSwitchToSignUp={handleSwitchToSignUp}
        onSuccessRedirect={onSuccessRedirect}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <SignUpView
      onSwitchToSignIn={handleSwitchToSignIn}
      onSuccessRedirect={onSuccessRedirect}
      onNavigate={onNavigate}
    />
  );
};
