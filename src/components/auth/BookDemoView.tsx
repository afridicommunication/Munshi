import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquare,
  Phone,
  User as UserIcon,
} from '../icons';
import { ActionLink, AlertBanner, Input, Textarea } from '../ui';
import { AuthModeTabs } from './AuthHeroPanel';
import { DEMO_WHATSAPP_INTL, DEMO_WHATSAPP_NUMBER } from './authTypes';
import { ToastMessage } from '../../types';

interface BookDemoViewProps {
  onShowToast: (toast: Omit<ToastMessage, 'id'>) => void;
  onGoToSignIn: () => void;
}

export const BookDemoView: React.FC<BookDemoViewProps> = ({ onShowToast, onGoToSignIn }) => {
  const [demoName, setDemoName] = useState('');
  const [demoBusiness, setDemoBusiness] = useState('');
  const [demoPhone, setDemoPhone] = useState('');
  const [demoCity, setDemoCity] = useState('');
  const [demoNotes, setDemoNotes] = useState('');
  const [demoError, setDemoError] = useState('');
  const [isDemoSubmitted, setIsDemoSubmitted] = useState(false);
  const [generatedWhatsAppUrl, setGeneratedWhatsAppUrl] = useState('');
  const [generatedMessageText, setGeneratedMessageText] = useState('');
  const [isCopied, setIsCopied] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError('');

    if (!demoName.trim()) {
      setDemoError('Please enter your full name.');
      return;
    }
    if (!demoBusiness.trim()) {
      setDemoError('Please enter your shop or business name.');
      return;
    }

    const formattedMessage =
      `*Munshi - Wholesale ERP & Ledger OS - Live Demo Request*\n\n` +
      `Hello! I would like to book a live demo for Munshi Wholesale ERP.\n\n` +
      `*Name:* ${demoName.trim()}\n` +
      `*Business/Shop:* ${demoBusiness.trim()}\n` +
      (demoCity.trim() ? `*City/Market:* ${demoCity.trim()}\n` : '') +
      (demoPhone.trim() ? `*Phone:* ${demoPhone.trim()}\n` : '') +
      (demoNotes.trim() ? `*Notes/Requirements:* ${demoNotes.trim()}\n\n` : '\n') +
      `Please schedule a convenient time for the walkthrough. Thank you!`;

    const encoded = encodeURIComponent(formattedMessage);
    const targetUrl = `https://api.whatsapp.com/send?phone=${DEMO_WHATSAPP_INTL}&text=${encoded}`;

    setGeneratedWhatsAppUrl(targetUrl);
    setGeneratedMessageText(formattedMessage);
    setIsDemoSubmitted(true);

    onShowToast({
      type: 'success',
      title: 'Demo Request Generated',
      description: 'Redirecting to WhatsApp (+92 314 9784156) with your details...',
    });

    try {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Fallback: user can click the rendered direct ActionLink
    }
  };

  const copyMessageToClipboard = () => {
    navigator.clipboard.writeText(generatedMessageText);
    setIsCopied(true);
    onShowToast({
      type: 'info',
      title: 'Copied to Clipboard',
      description: 'Demo request text copied. You can paste it into WhatsApp!',
    });
    setTimeout(() => setIsCopied(false), 3000);
  };

  return (
    <motion.div
      key="book_demo"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="text-center space-y-1.5">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-brand font-heading">
          Book a Live Demo
        </h1>
        <p className="text-sm text-ink-muted">
          Enter your name and business details to connect directly on WhatsApp
        </p>
      </div>

      <AuthModeTabs
        activeTab="book_demo"
        onSelectSignIn={onGoToSignIn}
        onSelectBookDemo={() => {
          setDemoError('');
          setIsDemoSubmitted(false);
        }}
      />

      {isDemoSubmitted ? (
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="p-6 rounded-2xl bg-gradient-to-br from-emerald-50 to-green-100 border border-whatsapp-border space-y-4 text-center"
        >
          <div className="w-14 h-14 rounded-full bg-whatsapp text-white flex items-center justify-center mx-auto shadow-md">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-extrabold text-emerald-950">Demo Request Ready!</h3>
            <p className="text-xs text-emerald-800 max-w-sm mx-auto">
              We have prepared your personalized demo details for WhatsApp number{' '}
              <strong className="font-mono text-sm">{DEMO_WHATSAPP_NUMBER}</strong>.
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            <ActionLink
              href={generatedWhatsAppUrl}
              external
              variant="primary"
              className="w-full py-3.5 px-4 rounded-xl bg-whatsapp hover:bg-whatsapp-hover font-bold text-sm tracking-wide shadow-md active:scale-98"
              leftIcon={<MessageSquare className="w-5 h-5" />}
              rightIcon={<ExternalLink className="w-4 h-4 ml-1" />}
            >
              OPEN WHATSAPP CHAT NOW
            </ActionLink>

            <button
              type="button"
              onClick={copyMessageToClipboard}
              className="w-full py-2.5 px-4 rounded-xl bg-surface-card border border-whatsapp-border text-xs font-bold text-emerald-700 flex items-center justify-center gap-2 hover:bg-emerald-50 transition-all cursor-pointer"
            >
              {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{isCopied ? 'Message Copied!' : 'Copy Formatted Details'}</span>
            </button>
          </div>

          <div className="pt-2 border-t border-emerald-200/60 flex items-center justify-between text-xs text-emerald-800">
            <button
              type="button"
              onClick={() => setIsDemoSubmitted(false)}
              className="hover:underline font-semibold cursor-pointer"
            >
              ← Edit Details
            </button>
            <button
              type="button"
              onClick={onGoToSignIn}
              className="hover:underline font-bold text-emerald-700 cursor-pointer"
            >
              Return to Sign In →
            </button>
          </div>
        </motion.div>
      ) : (
        <>
          {demoError && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
              <AlertBanner variant="error" icon={<AlertCircle className="w-4 h-4 text-red-500" />}>
                <span className="font-semibold">{demoError}</span>
              </AlertBanner>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Full Name"
              requiredIndicator
              variant="filled"
              value={demoName}
              onChange={(e) => setDemoName(e.target.value)}
              placeholder="Khubaib Shah"
              leftElement={<UserIcon className="w-4 h-4 text-ink-faint" />}
            />

            <Input
              label="Business Name"
              requiredIndicator
              variant="filled"
              value={demoBusiness}
              onChange={(e) => setDemoBusiness(e.target.value)}
              placeholder="Mobile & Electronics Wholesale Hub"
              leftElement={<Building2 className="w-4 h-4 text-ink-faint" />}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="WhatsApp Number"
                variant="filled"
                value={demoPhone}
                onChange={(e) => setDemoPhone(e.target.value)}
                placeholder="03001234567"
                leftElement={<Phone className="w-4 h-4 text-ink-faint" />}
              />
              <Input
                label="Area"
                variant="filled"
                value={demoCity}
                onChange={(e) => setDemoCity(e.target.value)}
                placeholder="Star City Mall"
                leftElement={<MapPin className="w-4 h-4 text-ink-faint" />}
              />
            </div>

            <Textarea
              label="Requirements"
              labelTone="uppercase"
              rows={2}
              value={demoNotes}
              onChange={(e) => setDemoNotes(e.target.value)}
              placeholder="Need system setup for 2 warehouse floors and 3 counter terminals"
              className="px-4 py-2.5 bg-surface-muted hover:bg-surface-hover focus:bg-surface-card rounded-xl border-transparent focus:border-brand focus:ring-brand/20"
            />

            <button
              type="submit"
              className="w-full py-4 mt-2 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md hover:shadow-lg active:scale-98 cursor-pointer flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-white" />
              <span>BOOK DEMO</span>
              <ArrowRight className="w-4 h-4 text-white" />
            </button>
          </form>
        </>
      )}

      <div className="text-center pt-2">
        <p className="text-xs text-ink-muted">
          Already have login credentials?{' '}
          <button
            type="button"
            onClick={onGoToSignIn}
            className="text-brand font-bold hover:underline cursor-pointer ml-1"
          >
            Sign In here
          </button>
        </p>
      </div>
    </motion.div>
  );
};
