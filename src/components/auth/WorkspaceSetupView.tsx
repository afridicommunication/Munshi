import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight, Plus, Store } from '../icons';
import { AlertBanner, Button, Input, SectionHeading } from '../ui';
import { ShopInvitation, ShopSummary } from '../../types';
import { OWNER_PORTAL_CONFIG } from '../../config/ownerPortal';

interface WorkspaceSetupViewProps {
  userEmail: string;
  activeShop: ShopSummary | null;
  pendingInvitations: ShopInvitation[];
  onCreateShopWorkspace: (params: {
    name: string;
    city?: string;
    phone?: string;
    address?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onAcceptInvitation: (shopId: string) => Promise<{ success: boolean; error?: string }>;
  onBackToActiveShop: () => void;
  onSignOut: () => void;
}

export const WorkspaceSetupView: React.FC<WorkspaceSetupViewProps> = ({
  userEmail,
  activeShop,
  pendingInvitations,
  onCreateShopWorkspace,
  onAcceptInvitation,
  onBackToActiveShop,
  onSignOut,
}) => {
  const [newShopName, setNewShopName] = useState('');
  const [newShopCity, setNewShopCity] = useState('');
  const [newShopPhone, setNewShopPhone] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [isCreatingShop, setIsCreatingShop] = useState(false);
  const [acceptingShopId, setAcceptingShopId] = useState<string | null>(null);

  const handleCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorkspaceError('');
    if (newShopName.trim().length < 2) {
      setWorkspaceError('Please enter your shop or business name.');
      return;
    }
    setIsCreatingShop(true);
    try {
      const res = await onCreateShopWorkspace({
        name: newShopName.trim(),
        city: newShopCity.trim(),
        phone: newShopPhone.trim(),
        address: newShopCity.trim(),
      });
      if (!res.success) {
        setWorkspaceError(res.error || 'Unable to create shop workspace.');
      } else {
        setNewShopName('');
        setNewShopCity('');
        setNewShopPhone('');
      }
    } finally {
      setIsCreatingShop(false);
    }
  };

  const handleAcceptInvite = async (shopId: string) => {
    setWorkspaceError('');
    setAcceptingShopId(shopId);
    try {
      const res = await onAcceptInvitation(shopId);
      if (!res.success) {
        setWorkspaceError(res.error || 'Unable to accept invitation.');
      }
    } finally {
      setAcceptingShopId(null);
    }
  };

  return (
    <motion.div
      key="workspace_setup"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      <div className="text-center space-y-1.5">
        <div className="w-12 h-12 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mx-auto mb-2">
          <Store className="w-6 h-6" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-brand font-heading">
          Set Up Your Shop Workspace
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted">
          Signed in as <strong className="text-ink-primary">{userEmail}</strong>
        </p>
      </div>

      {workspaceError && (
        <AlertBanner variant="error" icon={<AlertCircle className="w-4 h-4 text-red-500" />}>
          <span className="font-semibold">{workspaceError}</span>
        </AlertBanner>
      )}

      {pendingInvitations.length > 0 && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
          <SectionHeading
            title={`Pending Shop Invitations (${pendingInvitations.length})`}
            className="[&_h3]:text-emerald-900"
          />
          <div className="space-y-2">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-3 bg-white p-3 rounded-lg border border-emerald-200"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1b1f1c] truncate">
                    {inv.shopName || 'Invited Shop'}
                  </div>
                  <div className="text-[11px] text-[#6b7280] capitalize">
                    Role: {inv.role.replace('_', ' ')}
                  </div>
                </div>
                <Button
                  size="xs"
                  variant="primary"
                  disabled={acceptingShopId === inv.shopId}
                  onClick={() => handleAcceptInvite(inv.shopId)}
                >
                  {acceptingShopId === inv.shopId ? 'Joining...' : 'Join Shop'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {OWNER_PORTAL_CONFIG.allowBranchManagement ? (
        <form
          onSubmit={handleCreateShop}
          className="space-y-3.5 p-4 rounded-2xl bg-surface-muted/60 border border-border-subtle"
        >
          <SectionHeading
            title="Create New Branch Workspace"
            icon={<Plus className="w-3.5 h-3.5 text-brand" />}
          />

          <Input
            label="Branch Name"
            requiredIndicator
            labelTone="compact"
            value={newShopName}
            onChange={(e) => setNewShopName(e.target.value)}
            placeholder="e.g. Afridi Communication Branch 3"
            className="rounded-xl py-3 h-auto"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="City / Market"
              labelTone="compact"
              value={newShopCity}
              onChange={(e) => setNewShopCity(e.target.value)}
              placeholder="e.g. Peshawar / Saddar"
              className="rounded-xl py-3 h-auto"
            />
            <Input
              label="Branch Phone"
              labelTone="compact"
              value={newShopPhone}
              onChange={(e) => setNewShopPhone(e.target.value)}
              placeholder="0300-1234567"
              className="rounded-xl py-3 h-auto"
            />
          </div>

          <button
            type="submit"
            disabled={isCreatingShop}
            className="w-full py-3.5 rounded-full bg-brand hover:bg-brand-hover text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
          >
            <span>{isCreatingShop ? 'CREATING WORKSPACE...' : 'CREATE BRANCH & ENTER'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <div className="p-5 rounded-2xl bg-surface-muted/60 border border-border-subtle text-center space-y-1.5">
          <p className="text-xs font-bold text-ink-primary">No Active Branch Assigned</p>
          <p className="text-xs text-ink-muted leading-relaxed">
            Your account is not currently assigned to an active branch. Please contact the Owner to activate your branch access.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between text-xs pt-1">
        {activeShop ? (
          <button
            type="button"
            onClick={onBackToActiveShop}
            className="text-brand font-bold hover:underline cursor-pointer"
          >
            ← Back to {activeShop.shopName}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="text-ink-muted hover:text-red-600 font-semibold cursor-pointer"
        >
          Sign out
        </button>
      </div>
    </motion.div>
  );
};
