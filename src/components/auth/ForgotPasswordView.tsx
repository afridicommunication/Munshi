import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from '../icons';
import { AlertBanner, Input } from '../ui';
import { AuthMode } from './authTypes';

interface ForgotPasswordViewProps {
  mode: 'forgot_email' | 'forgot_otp' | 'forgot_reset';
  onModeChange: (next: AuthMode) => void;
  onSendPasswordResetOtp: (
    email: string
  ) => { success: boolean; otp?: string; message?: string; error?: string };
  onVerifyPasswordResetOtp: (email: string, otp: string) => { success: boolean; error?: string };
  onResetPasswordWithOtp: (
    email: string,
    otp: string,
    newPassword: string
  ) => { success: boolean; error?: string };
  onResetSuccess: (email: string, password: string) => void;
}

export const ForgotPasswordView: React.FC<ForgotPasswordViewProps> = ({
  mode,
  onModeChange,
  onSendPasswordResetOtp,
  onVerifyPasswordResetOtp,
  onResetPasswordWithOtp,
  onResetSuccess,
}) => {
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [dispatchedOtpPreview, setDispatchedOtpPreview] = useState<string | null>(null);

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (!forgotEmail.trim()) {
      setForgotError('Please enter the email associated with your account.');
      return;
    }
    const res = onSendPasswordResetOtp(forgotEmail);
    if (!res.success) {
      setForgotError(res.error || 'Failed to dispatch verification OTP.');
      return;
    }
    setDispatchedOtpPreview(res.otp || null);
    onModeChange('forgot_otp');
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (!forgotOtp.trim() || forgotOtp.trim().length !== 6) {
      setForgotError('Please enter the 6-digit OTP received in your email.');
      return;
    }
    const res = onVerifyPasswordResetOtp(forgotEmail, forgotOtp.trim());
    if (!res.success) {
      setForgotError(res.error || 'Invalid OTP code.');
      return;
    }
    onModeChange('forgot_reset');
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (!newPassword || newPassword.length < 6) {
      setForgotError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setForgotError('Passwords do not match. Please retype carefully.');
      return;
    }
    const res = onResetPasswordWithOtp(forgotEmail, forgotOtp.trim(), newPassword);
    if (!res.success) {
      setForgotError(res.error || 'Failed to update password.');
      return;
    }
    onResetSuccess(forgotEmail, newPassword);
  };

  const stepMeta =
    mode === 'forgot_email'
      ? {
          icon: <KeyRound className="w-7 h-7" />,
          title: 'Reset Password',
          subtitle: 'Enter your account email to receive a 6-digit verification OTP',
        }
      : mode === 'forgot_otp'
        ? {
            icon: <ShieldCheck className="w-7 h-7" />,
            title: 'Enter Verification OTP',
            subtitle: (
              <>
                We sent a 6-digit code to <strong className="text-ink-primary">{forgotEmail}</strong>
              </>
            ),
          }
        : {
            icon: <CheckCircle2 className="w-7 h-7" />,
            title: 'Set New Password',
            subtitle: (
              <>
                Create a strong new password for <strong className="text-ink-primary">{forgotEmail}</strong>
              </>
            ),
          };

  return (
    <motion.div
      key={mode}
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mx-auto mb-2 shadow-inner">
          {stepMeta.icon}
        </div>
        <h1 className="text-3xl font-extrabold text-ink-primary font-heading">{stepMeta.title}</h1>
        <p className="text-xs sm:text-sm text-ink-muted">{stepMeta.subtitle}</p>
      </div>

      {mode === 'forgot_otp' && dispatchedOtpPreview && (
        <AlertBanner
          variant="success"
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          actions={
            <button
              type="button"
              onClick={() => setForgotOtp(dispatchedOtpPreview)}
              className="px-2.5 py-1 bg-brand text-white rounded-lg font-bold text-[11px] cursor-pointer hover:bg-brand-hover"
            >
              Fill Code
            </button>
          }
        >
          <span>
            Simulated Email OTP:{' '}
            <strong className="font-mono text-sm tracking-wider text-emerald-950">
              {dispatchedOtpPreview}
            </strong>
          </span>
        </AlertBanner>
      )}

      {forgotError && (
        <AlertBanner variant="error" icon={<AlertCircle className="w-4 h-4 text-red-500" />}>
          <span className="font-semibold">{forgotError}</span>
        </AlertBanner>
      )}

      {mode === 'forgot_email' && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <Input
            variant="filled"
            type="email"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            placeholder="e.g. hamza@wholesale.com"
            leftElement={<Mail className="w-4 h-4 text-ink-faint" />}
          />
          <button
            type="submit"
            className="w-full py-4 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md active:scale-98 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>SEND OTP CODE</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => onModeChange('signin')}
              className="text-xs text-ink-muted hover:text-ink-primary font-semibold cursor-pointer"
            >
              ← Back to Sign In
            </button>
          </div>
        </form>
      )}

      {mode === 'forgot_otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <Input
            variant="filled"
            type="text"
            maxLength={6}
            value={forgotOtp}
            onChange={(e) => setForgotOtp(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="•••••• (6 Digits)"
            className="text-center tracking-[0.4em] font-mono text-2xl"
          />
          <button
            type="submit"
            className="w-full py-4 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md active:scale-98 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>VERIFY OTP</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-between text-xs text-ink-muted pt-2">
            <button
              type="button"
              onClick={() => onModeChange('forgot_email')}
              className="hover:text-ink-primary cursor-pointer font-medium"
            >
              ← Change Email
            </button>
            <button
              type="button"
              onClick={handleSendOtp}
              className="text-brand font-bold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Resend OTP
            </button>
          </div>
        </form>
      )}

      {mode === 'forgot_reset' && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <Input
            variant="filled"
            type={showNewPassword ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (min 6 chars)"
            leftElement={<Lock className="w-4 h-4 text-ink-faint" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="text-ink-faint hover:text-brand transition-colors cursor-pointer"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
          <Input
            variant="filled"
            type={showNewPassword ? 'text' : 'password'}
            value={confirmNewPassword}
            onChange={(e) => setConfirmNewPassword(e.target.value)}
            placeholder="Confirm New Password"
            leftElement={<Lock className="w-4 h-4 text-ink-faint" />}
          />
          <button
            type="submit"
            className="w-full py-4 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md active:scale-98 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>UPDATE & SIGN IN</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}
    </motion.div>
  );
};
