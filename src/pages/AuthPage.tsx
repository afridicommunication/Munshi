import React, { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext';
import { PRODUCT_BRAND } from '../config/brand';
import { fetchPlatformAuthStatusApi, fetchPublicDemoConfigApi } from '../lib/apiAdapter';
import { resolveDemoPresetFromUrl } from '../lib/demoSandbox';
import { STORAGE_KEY } from '../context/storageHelpers';
import { AuthHeroPanel } from '../components/auth/AuthHeroPanel';
import { WorkspaceSetupView } from '../components/auth/WorkspaceSetupView';
import { SignInView } from '../components/auth/SignInView';
import { BookDemoView } from '../components/auth/BookDemoView';
import { ForgotPasswordView } from '../components/auth/ForgotPasswordView';
import { SuperAdminSetupView } from '../components/auth/SuperAdminSetupView';
import { AuthMode } from '../components/auth/authTypes';

export const AuthPage: React.FC = () => {
  const {
    login,
    loginDemoUser,
    sendPasswordResetOtp,
    verifyPasswordResetOtp,
    resetPasswordWithOtp,
    showToast,
    authConfig,
    currentUser,
    activeShop,
    needsWorkspaceSetup,
    setNeedsWorkspaceSetup,
    pendingInvitations,
    signInCloud,
    createShopWorkspace,
    acceptShopInvitation,
    logout,
    activeRoute,
    setActiveRoute,
    backendConfig,
    claimSuperAdmin,
    replaceSuperAdmin,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [canClaimInitialAdmin, setCanClaimInitialAdmin] = useState(false);
  const [hasExistingSuperAdmin, setHasExistingSuperAdmin] = useState(false);
  const [recoveryKeyConfigured, setRecoveryKeyConfigured] = useState(false);
  const [allowedDemoRoles, setAllowedDemoRoles] = useState<Array<'owner' | 'manager' | 'sales'>>([
    'owner',
    'manager',
    'sales',
  ]);
  const [demoPresetLabel, setDemoPresetLabel] = useState<string | undefined>(undefined);

  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInError, setSignInError] = useState('');

  useEffect(() => {
    let active = true;
    void fetchPlatformAuthStatusApi(backendConfig.apiBaseUrl).then((res) => {
      if (!active || !res.ok || !res.data) return;
      const claimable = Boolean(res.data.canClaimInitialAdmin);
      setCanClaimInitialAdmin(claimable);
      setHasExistingSuperAdmin(Boolean(res.data.hasSuperAdmin));
      setRecoveryKeyConfigured(Boolean(res.data.recoveryKeyConfigured));
      if (claimable && activeRoute.startsWith('/admin')) {
        setMode('super_admin_setup');
      }
    });
    void fetchPublicDemoConfigApi(backendConfig.apiBaseUrl).then((res) => {
      if (!active || !res.ok || !res.data) return;
      const urlPreset = resolveDemoPresetFromUrl();
      if (!urlPreset) {
        try {
          localStorage.setItem(
            `${STORAGE_KEY}_demo_features`,
            JSON.stringify(res.data.featureConfig)
          );
        } catch {
          // Ignore storage error
        }
        if (res.data.presetLabel) setDemoPresetLabel(res.data.presetLabel);
      } else {
        setDemoPresetLabel(urlPreset.label);
      }
      if (Array.isArray(res.data.allowedDemoRoles) && res.data.allowedDemoRoles.length > 0) {
        setAllowedDemoRoles(res.data.allowedDemoRoles);
      }
    });
    return () => {
      active = false;
    };
  }, [backendConfig.apiBaseUrl, activeRoute]);

  return (
    <div className="h-[100dvh] w-full flex flex-col lg:flex-row bg-surface-card font-sans relative overflow-y-auto lg:overflow-hidden">
      <AuthHeroPanel
        mode={mode}
        onSwitchToSignIn={() => {
          setMode('signin');
          setSignInError('');
        }}
        onSwitchToBookDemo={() => setMode('book_demo')}
      />

      <div className="w-full lg:w-7/12 xl:w-7/12 min-h-[100dvh] lg:h-full flex flex-col items-center justify-center p-5 sm:p-10 lg:p-16 bg-surface-card lg:overflow-y-auto">
        <div className="w-full max-w-lg space-y-6 py-4 sm:py-8 my-auto">
          {/* Compact Brand Mark on Small Screens */}
          <div className="flex lg:hidden items-center justify-center gap-2.5">
            <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-xs border border-[#dde5dc] flex items-center justify-center bg-white">
              <img
                src={PRODUCT_BRAND.logoWhiteBg}
                alt={PRODUCT_BRAND.name}
                className="w-full h-full object-cover"
              />
            </div>
            <span className="font-extrabold text-xl tracking-tight font-heading text-[#1b1f1c]">
              {PRODUCT_BRAND.name}
            </span>
          </div>

          <AnimatePresence mode="wait">
            {needsWorkspaceSetup && (
              <WorkspaceSetupView
                userEmail={currentUser.email}
                activeShop={activeShop}
                pendingInvitations={pendingInvitations}
                onCreateShopWorkspace={createShopWorkspace}
                onAcceptInvitation={acceptShopInvitation}
                onBackToActiveShop={() => setNeedsWorkspaceSetup(false)}
                onSignOut={logout}
              />
            )}

            {!needsWorkspaceSetup && mode === 'signin' && (
              <SignInView
                databaseConfigured={authConfig.databaseConfigured}
                activeRoute={activeRoute}
                canClaimInitialAdmin={canClaimInitialAdmin}
                hasExistingSuperAdmin={hasExistingSuperAdmin}
                allowedDemoRoles={allowedDemoRoles}
                demoPresetLabel={demoPresetLabel}
                identifier={signInIdentifier}
                onIdentifierChange={setSignInIdentifier}
                password={signInPassword}
                onPasswordChange={setSignInPassword}
                error={signInError}
                onErrorChange={setSignInError}
                onLoginDemoUser={loginDemoUser}
                onLoginLocal={login}
                onSignInCloud={signInCloud}
                onGoToBookDemo={() => setMode('book_demo')}
                onGoToForgot={() => setMode('forgot_email')}
                onGoToSuperAdminSetup={() => setMode('super_admin_setup')}
                onGoToSuperAdminReplace={() => setMode('super_admin_replace')}
              />
            )}

            {!needsWorkspaceSetup && mode === 'book_demo' && (
              <BookDemoView
                onShowToast={showToast}
                onGoToSignIn={() => {
                  setMode('signin');
                  setSignInError('');
                }}
              />
            )}

            {!needsWorkspaceSetup &&
              (mode === 'forgot_email' || mode === 'forgot_otp' || mode === 'forgot_reset') && (
                <ForgotPasswordView
                  mode={mode}
                  onModeChange={setMode}
                  onSendPasswordResetOtp={sendPasswordResetOtp}
                  onVerifyPasswordResetOtp={verifyPasswordResetOtp}
                  onResetPasswordWithOtp={resetPasswordWithOtp}
                  onResetSuccess={(email, nextPw) => {
                    setSignInIdentifier(email);
                    setSignInPassword(nextPw);
                    setMode('signin');
                  }}
                />
              )}

            {!needsWorkspaceSetup &&
              (mode === 'super_admin_setup' || mode === 'super_admin_replace') && (
                <SuperAdminSetupView
                  variant={mode === 'super_admin_replace' ? 'replace' : 'setup'}
                  recoveryKeyConfigured={recoveryKeyConfigured}
                  onClaimSuperAdmin={claimSuperAdmin}
                  onReplaceSuperAdmin={replaceSuperAdmin}
                  onBackToSignIn={() => {
                    setMode('signin');
                    if (mode === 'super_admin_setup' && activeRoute.startsWith('/admin')) {
                      setActiveRoute('/dashboard');
                    }
                  }}
                />
              )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
