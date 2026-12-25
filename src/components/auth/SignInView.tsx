import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Lock, Mail, ShieldCheck } from '../icons';
import { AlertBanner, Input } from '../ui';
import { AuthModeTabs } from './AuthHeroPanel';
import { DEMO_ROLES, type DemoRoleId } from './authTypes';

interface SignInViewProps {
  databaseConfigured: boolean;
  activeRoute: string;
  canClaimInitialAdmin: boolean;
  hasExistingSuperAdmin: boolean;
  allowedDemoRoles?: DemoRoleId[];
  demoPresetLabel?: string;
  identifier: string;
  onIdentifierChange: (val: string) => void;
  password: string;
  onPasswordChange: (val: string) => void;
  error: string;
  onErrorChange: (val: string) => void;
  onLoginDemoUser: (role: DemoRoleId) => { success: boolean; error?: string };
  onLoginLocal: (identifier: string, password?: string) => { success: boolean; error?: string };
  onSignInCloud: (identifier: string, password: string) => Promise<{ success: boolean; error?: string }>;
  onGoToBookDemo: () => void;
  onGoToForgot: () => void;
  onGoToSuperAdminSetup: () => void;
  onGoToSuperAdminReplace: () => void;
}

export const SignInView: React.FC<SignInViewProps> = ({
  databaseConfigured,
  activeRoute,
  canClaimInitialAdmin,
  hasExistingSuperAdmin,
  allowedDemoRoles = ['owner', 'manager', 'sales'],
  demoPresetLabel,
  identifier,
  onIdentifierChange,
  password,
  onPasswordChange,
  error,
  onErrorChange,
  onLoginDemoUser,
  onLoginLocal,
  onSignInCloud,
  onGoToBookDemo,
  onGoToForgot,
  onGoToSuperAdminSetup,
  onGoToSuperAdminReplace,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedDemoRole, setSelectedDemoRole] = useState<DemoRoleId | null>(null);

  const handleQuickFill = (email: string, pass: string, role: DemoRoleId) => {
    setSelectedDemoRole(role);
    onIdentifierChange(email);
    onPasswordChange(pass);
    onErrorChange('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onErrorChange('');

    if (!identifier.trim()) {
      onErrorChange('Please enter your email or username.');
      return;
    }
    if (!password) {
      onErrorChange('Please enter your account password.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (selectedDemoRole !== null) {
        const result = onLoginDemoUser(selectedDemoRole);
        if (!result.success) {
          onErrorChange(result.error || 'Authentication failed. Please check credentials.');
        }
        return;
      }

      if (!databaseConfigured && !activeRoute.startsWith('/admin')) {
        const result = onLoginLocal(identifier, password);
        if (!result.success) {
          onErrorChange(result.error || 'Authentication failed. Please check credentials.');
        }
        return;
      }

      const cloudRes = await onSignInCloud(identifier.trim(), password);
      if (!cloudRes.success) {
        let err = cloudRes.error || 'Invalid email/username or password.';
        if (err.includes('Invalid email/username or password')) {
          err = 'Invalid email/username or password.';
        } else if (err.includes('Session expired') && (err.includes('password') || err.includes('credential'))) {
          err = 'Invalid email/username or password.';
        }
        onErrorChange(err);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key="signin"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      <div className="text-center space-y-1.5">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-brand font-heading">Welcome back</h1>
        <p className="text-sm text-ink-muted">Enter your email and password to open your shop</p>
      </div>

      <AuthModeTabs
        activeTab="signin"
        onSelectSignIn={() => onErrorChange('')}
        onSelectBookDemo={onGoToBookDemo}
      />

      {error && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
          <AlertBanner variant="error" icon={<AlertCircle className="w-4 h-4 text-red-500" />}>
            <span className="font-semibold">{error}</span>
          </AlertBanner>
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email or Username"
          variant="filled"
          type="text"
          value={identifier}
          onChange={(e) => {
            onIdentifierChange(e.target.value);
            setSelectedDemoRole(null);
          }}
          placeholder="owner@yourshop.com or username"
          leftElement={<Mail className="w-4 h-4 text-ink-faint" />}
        />

        <Input
          label="Password"
          variant="filled"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => {
            onPasswordChange(e.target.value);
            setSelectedDemoRole(null);
          }}
          placeholder="Enter password"
          leftElement={<Lock className="w-4 h-4 text-ink-faint" />}
          labelAction={
            !databaseConfigured ? (
              <button
                type="button"
                onClick={onGoToForgot}
                className="text-xs text-ink-muted hover:text-brand font-semibold transition-colors cursor-pointer"
              >
                Forgot password?
              </button>
            ) : undefined
          }
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="text-ink-faint hover:text-brand transition-colors cursor-pointer"
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 mt-2 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md hover:shadow-lg active:scale-98 cursor-pointer flex items-center justify-center gap-2"
        >
          <span>
            {isSubmitting
              ? 'SIGNING IN...'
              : selectedDemoRole
                ? `ENTER DEMO (${selectedDemoRole.toUpperCase()})`
                : 'SIGN IN'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="pt-4 border-t border-border-subtle space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Offline Demo Sandbox
            </span>
            {demoPresetLabel && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand/10 text-brand">
                {demoPresetLabel}
              </span>
            )}
          </div>
          {selectedDemoRole && (
            <button
              type="button"
              onClick={() => {
                setSelectedDemoRole(null);
                onIdentifierChange('');
                onPasswordChange('');
              }}
              className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
            >
              Clear Demo
            </button>
          )}
        </div>

        <div className={`grid gap-2.5 ${allowedDemoRoles.length === 1 ? 'grid-cols-1' : allowedDemoRoles.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {DEMO_ROLES.filter((item) => allowedDemoRoles.includes(item.role)).map((item) => {
            const isSelected = selectedDemoRole === item.role;
            return (
              <button
                key={item.role}
                type="button"
                onClick={() => handleQuickFill(item.email, item.password, item.role)}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  isSelected
                    ? 'border-brand bg-brand/10 ring-2 ring-brand/30 shadow-xs'
                    : 'border-border-subtle bg-slate-50/70 hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-primary">{item.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-brand" />}
                </div>
                <div className="text-[10px] text-ink-muted font-mono mt-0.5">{item.password}</div>
              </button>
            );
          })}
        </div>

        <div className="text-center pt-2">
          <button
            type="button"
            onClick={onGoToBookDemo}
            className="text-xs text-brand hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Need onboarding help? Book a Demo on WhatsApp</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
