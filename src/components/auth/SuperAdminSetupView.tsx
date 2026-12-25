import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from '../icons';
import { AlertBanner, Input } from '../ui';

interface SuperAdminSetupViewProps {
  variant: 'setup' | 'replace';
  recoveryKeyConfigured: boolean;
  onClaimSuperAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onReplaceSuperAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    recoveryKey: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onBackToSignIn: () => void;
}

export const SuperAdminSetupView: React.FC<SuperAdminSetupViewProps> = ({
  variant,
  recoveryKeyConfigured,
  onClaimSuperAdmin,
  onReplaceSuperAdmin,
  onBackToSignIn,
}) => {
  const isReplace = variant === 'replace';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (isReplace && !recoveryKey.trim()) {
      setError('Enter your PLATFORM_ADMIN_SECRET recovery key.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Please enter your full name (min 2 characters).');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid Owner email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please retype carefully.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isReplace) {
        const res = await onReplaceSuperAdmin({
          recoveryKey: recoveryKey.trim(),
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        if (!res.success) {
          setError(res.error || 'Unable to replace Owner account.');
        } else {
          setRecoveryKey('');
          setPassword('');
          setConfirmPassword('');
        }
      } else {
        const res = await onClaimSuperAdmin({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        if (!res.success) {
          setError(res.error || 'Unable to complete Owner setup.');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key={variant === 'replace' ? 'super_admin_replace' : 'super_admin_setup'}
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      <div className="text-center space-y-1.5">
        <div className="w-12 h-12 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mx-auto mb-2">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-brand font-heading">
          {isReplace ? 'Replace Owner Account' : 'Owner Account Setup'}
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted">
          {isReplace
            ? 'Replace previous Owner Dashboard access and create a new Owner login using your server recovery key.'
            : 'One-time Owner registration. Once created, you will sign in right from the standard Sign In screen.'}
        </p>
      </div>

      {isReplace && !recoveryKeyConfigured && (
        <AlertBanner variant="warning">
          Set <span className="font-mono font-bold">PLATFORM_ADMIN_SECRET</span> in Settings → Secrets first,
          then enter that exact secret below.
        </AlertBanner>
      )}

      {error && (
        <AlertBanner variant="error" icon={<AlertCircle className="w-4 h-4 text-red-500" />}>
          <span className="font-semibold">{error}</span>
        </AlertBanner>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {isReplace && (
          <Input
            label="Recovery Key (PLATFORM_ADMIN_SECRET)"
            requiredIndicator
            variant="filled"
            type={showRecoveryKey ? 'text' : 'password'}
            required
            autoComplete="off"
            value={recoveryKey}
            onChange={(e) => setRecoveryKey(e.target.value)}
            placeholder="Enter PLATFORM_ADMIN_SECRET"
            leftElement={<Lock className="w-4 h-4 text-ink-faint" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowRecoveryKey((v) => !v)}
                className="text-ink-faint hover:text-brand cursor-pointer"
                aria-label={showRecoveryKey ? 'Hide recovery key' : 'Show recovery key'}
              >
                {showRecoveryKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
        )}

        <Input
          label={isReplace ? 'New Owner Name' : 'Full Name'}
          requiredIndicator
          variant="filled"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Afridi Communication"
          leftElement={<UserIcon className="w-4 h-4 text-ink-faint" />}
        />

        <Input
          label={isReplace ? 'New Owner Email' : 'Owner Email'}
          requiredIndicator
          variant="filled"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="afridi.communication@gmail.com"
          leftElement={<Mail className="w-4 h-4 text-ink-faint" />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={isReplace ? 'New Password' : 'Password'}
            requiredIndicator
            variant="filled"
            type={showPw ? 'text' : 'password'}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 8 characters"
            leftElement={<Lock className="w-4 h-4 text-ink-faint" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="text-ink-faint hover:text-brand cursor-pointer"
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
          <Input
            label="Confirm Password"
            requiredIndicator
            variant="filled"
            type={showPw ? 'text' : 'password'}
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            leftElement={<Lock className="w-4 h-4 text-ink-faint" />}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 mt-1 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md hover:shadow-lg active:scale-98 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <span>
            {isReplace
              ? isSubmitting
                ? 'UPDATING OWNER ACCOUNT...'
                : 'UPDATE OWNER ACCOUNT & ENTER'
              : isSubmitting
                ? 'SETTING UP OWNER ACCOUNT...'
                : 'CREATE OWNER ACCOUNT & ENTER'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="text-center pt-1">
        <button
          type="button"
          onClick={onBackToSignIn}
          className="text-xs text-ink-muted hover:text-brand font-semibold hover:underline cursor-pointer"
        >
          ← Back to Sign In
        </button>
      </div>
    </motion.div>
  );
};
