import React from 'react';
import { ArrowRight } from '../icons';
import { PRODUCT_BRAND } from '../../config/brand';
import shopIllustration from '../../assets/images/munshi_shop_expanded_top_1795769456404.jpg';
import { AuthMode } from './authTypes';

interface AuthHeroPanelProps {
  mode: AuthMode;
  onSwitchToSignIn: () => void;
  onSwitchToBookDemo: () => void;
}

export const AuthHeroPanel: React.FC<AuthHeroPanelProps> = ({
  mode,
  onSwitchToSignIn,
  onSwitchToBookDemo,
}) => {
  return (
    <div className="hidden lg:flex lg:w-5/12 xl:w-5/12 bg-[#f4f8f5] border-r border-[#dde5dc] text-[#1b1f1c] flex-col justify-between shrink-0 h-full relative overflow-hidden">
      <img
        src={shopIllustration}
        alt="Shop owner behind a modern billing counter with organized wholesale shelves and boxes"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-top select-none pointer-events-none"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#f4f8f5] via-[#f4f8f5]/95 to-transparent pointer-events-none"
      />

      <div className="relative z-10 px-10 pt-8 xl:px-12 xl:pt-9 flex items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-xs border border-[#dde5dc] bg-white flex items-center justify-center">
          <img
            src={PRODUCT_BRAND.logoPrimaryBg}
            alt={PRODUCT_BRAND.name}
            className="w-full h-full object-cover"
          />
        </div>
        <span className="font-extrabold text-xl tracking-tight font-heading text-[#1b1f1c]">
          {PRODUCT_BRAND.name}
        </span>
      </div>

      <div className="relative z-10 px-10 pb-8 xl:px-12 xl:pb-9 space-y-5">
        <div className="text-center space-y-2 max-w-md mx-auto">
          <h2 className="text-2xl xl:text-3xl font-extrabold font-heading text-[#1b1f1c] tracking-tight leading-snug [text-wrap:balance]">
            {mode === 'book_demo'
              ? 'See Munshi in action.'
              : mode.startsWith('forgot')
                ? 'Reset your password.'
                : 'Run your shop with ease.'}
          </h2>
          <p className="text-sm text-[#425249] leading-relaxed">
            {mode === 'book_demo'
              ? 'Book a quick, friendly tour with our team on WhatsApp.'
              : mode.startsWith('forgot')
                ? 'Check your email code to safely set a new password.'
                : 'Make fast bills, check stock, and track customer payments in one simple place.'}
          </p>
          <div className="pt-1 flex items-center justify-center gap-2.5 text-xs font-semibold text-brand">
            <span>Fast Bills</span>
            <span className="text-[#9fb5a6]" aria-hidden="true">·</span>
            <span>Easy Stock</span>
            <span className="text-[#9fb5a6]" aria-hidden="true">·</span>
            <span>Clear Payments</span>
          </div>
        </div>

        <div className="pt-4 border-t border-[#dde5dc] flex items-center justify-between text-xs text-[#425249]">
          {mode === 'book_demo' || mode.startsWith('forgot') ? (
            <>
              <span>Already have an account?</span>
              <button
                type="button"
                onClick={onSwitchToSignIn}
                className="font-bold text-brand hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Back to Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <span>New to Munshi?</span>
              <button
                type="button"
                onClick={onSwitchToBookDemo}
                className="font-bold text-brand hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Book a free demo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const AuthModeTabs: React.FC<{
  activeTab: 'signin' | 'book_demo';
  onSelectSignIn: () => void;
  onSelectBookDemo: () => void;
}> = ({ activeTab, onSelectSignIn, onSelectBookDemo }) => (
  <div className="grid grid-cols-2 p-1 rounded-xl bg-surface-muted border border-border-subtle">
    <button
      type="button"
      onClick={onSelectSignIn}
      className={`py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer transition-colors ${
        activeTab === 'signin'
          ? 'bg-white text-brand shadow-xs'
          : 'text-ink-muted hover:text-ink-primary'
      }`}
    >
      SIGN IN
    </button>
    <button
      type="button"
      onClick={onSelectBookDemo}
      className={`py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg cursor-pointer transition-colors ${
        activeTab === 'book_demo'
          ? 'bg-white text-brand shadow-xs'
          : 'text-ink-muted hover:text-ink-primary'
      }`}
    >
      BOOK A DEMO
    </button>
  </div>
);
