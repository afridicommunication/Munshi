import React, { useEffect, useState } from 'react';
import {
  Store,
  UserPlus,
  Layers,
  ShieldCheck,
  Save,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Power,
  ExternalLink,
  RefreshCw,
  KeyRound,
  Trash2,
  Lock,
} from '../icons';
import {
  addPlatformShopOwnerApi,
  createPlatformShopApi,
  deletePlatformShopMemberApi,
  fetchPlatformShopDetailApi,
  updatePlatformShopApi,
  updatePlatformShopMemberApi,
  type CreatePlatformShopPayload,
  type PlatformShopFeatureItem,
  type PlatformShopMember,
} from '../../lib/apiAdapter';
import {
  createDefaultTenantFeatureConfig,
  type FeatureKey,
  type TenantFeatureConfig,
} from '../../lib/featureFlags';
import {
  HARDCODED_BRANCH_STAFF_ROLE,
  MAX_STAFF_PER_BRANCH,
  OWNER_PORTAL_CONFIG,
} from '../../config/ownerPortal';
import type { CreditPolicySettings } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ShopLogoUploader } from './ShopLogoUploader';
import { ShopFeatureConfigEditor } from './ShopFeatureConfigEditor';

type EditorTab = 'profile' | 'owner' | 'modules' | 'credit';

interface SuperAdminShopEditorModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialShop?: PlatformShopFeatureItem | null;
  initialTab?: EditorTab;
  canManageBranches?: boolean;
  apiBaseUrl: string;
  onClose: () => void;
  onSaved: (shop: PlatformShopFeatureItem) => void;
  onOpenShopPos?: (shop: {
    shopId: string;
    shopName: string;
    slug: string;
    currency: string;
  }) => void;
}

const DEFAULT_CREDIT: CreditPolicySettings = {
  defaultCreditLimit: 100000,
  creditExceededBehavior: 'manager_approval',
  allowNegativeInventory: false,
  largeOutstandingThreshold: 250000,
  allowExceedWithApproval: true,
  requireManagerOverrideReason: true,
  maxOverLimitPercentage: 25,
};

export const SuperAdminShopEditorModal: React.FC<SuperAdminShopEditorModalProps> = ({
  isOpen,
  mode,
  initialShop,
  initialTab = 'profile',
  canManageBranches = true,
  apiBaseUrl,
  onClose,
  onSaved,
  onOpenShopPos,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [saving, setSaving] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memberNotice, setMemberNotice] = useState<string | null>(null);

  // Profile & Branding state
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [currency, setCurrency] = useState<'PKR' | 'USD' | 'AED' | 'SAR' | 'GBP'>('PKR');
  const [ntn, setNtn] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [invoiceFooterText, setInvoiceFooterText] = useState('');
  const [termsConditions, setTermsConditions] = useState('');
  const [status, setStatus] = useState<'active' | 'suspended'>('active');

  // Branch Staff setup (Hardcoded Max 1 staff per branch, role = sales_worker)
  const [ownerMode, setOwnerMode] = useState<'create' | 'link' | 'none'>('create');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPw, setShowOwnerPw] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [members, setMembers] = useState<PlatformShopMember[]>([]);

  // Inline password reset / remove for existing staff member
  const [resetPwTargetId, setResetPwTargetId] = useState<string | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [savingMemberAction, setSavingMemberAction] = useState(false);

  // Modules & Features state
  const [featureConfig, setFeatureConfig] = useState<TenantFeatureConfig>(
    createDefaultTenantFeatureConfig()
  );
  const [initialOverridesSnapshot, setInitialOverridesSnapshot] = useState<
    Partial<Record<FeatureKey, boolean>>
  >({});

  // Credit Policy state
  const [creditPolicy, setCreditPolicy] = useState<CreditPolicySettings>(DEFAULT_CREDIT);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setMemberNotice(null);
    setActiveTab(initialTab);
    setResetPwTargetId(null);
    setResetPwValue('');

    if (mode === 'create') {
      setName('');
      setTagline('');
      setLogoUrl(null);
      setPhone('');
      setEmail('');
      setAddress('');
      setCurrency('PKR');
      setNtn('');
      setTaxNumber('');
      setInvoiceFooterText('');
      setTermsConditions('');
      setStatus('active');
      setOwnerMode('create');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPhone('');
      setOwnerPassword('');
      setMembers([]);
      setFeatureConfig(createDefaultTenantFeatureConfig());
      setInitialOverridesSnapshot({});
      setCreditPolicy(DEFAULT_CREDIT);
      return;
    }

    if (mode === 'edit' && initialShop) {
      setName(initialShop.shopName || '');
      setTagline(initialShop.tagline || '');
      setLogoUrl(initialShop.logoUrl || null);
      setPhone(initialShop.phone || '');
      setEmail(initialShop.email || '');
      setAddress(initialShop.address || '');
      setCurrency(
        (['PKR', 'USD', 'AED', 'SAR', 'GBP'].includes(initialShop.currency)
          ? initialShop.currency
          : 'PKR') as 'PKR' | 'USD' | 'AED' | 'SAR' | 'GBP'
      );
      setNtn(initialShop.ntn || '');
      setTaxNumber(initialShop.taxNumber || '');
      setInvoiceFooterText(initialShop.invoiceFooterText || 'Thank you for your business!');
      setTermsConditions(
        initialShop.termsConditions ||
          'Goods once sold can be exchanged within 7 days with original receipt.'
      );
      setStatus(initialShop.status === 'suspended' ? 'suspended' : 'active');
      setFeatureConfig(initialShop.config);
      setInitialOverridesSnapshot(initialShop.config.overrides || {});
      setCreditPolicy({ ...DEFAULT_CREDIT, ...(initialShop.creditPolicy || {}) });
      setOwnerMode('create');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPhone('');
      setOwnerPassword('');

      setLoadingDetail(true);
      void fetchPlatformShopDetailApi(initialShop.shopId, apiBaseUrl).then((res) => {
        setLoadingDetail(false);
        if (res.ok && res.data) {
          const s = res.data.shop;
          setName(s.shopName);
          setTagline(s.tagline || '');
          setLogoUrl(s.logoUrl || null);
          setPhone(s.phone || '');
          setEmail(s.email || '');
          setAddress(s.address || '');
          setNtn(s.ntn || '');
          setTaxNumber(s.taxNumber || '');
          setInvoiceFooterText(s.invoiceFooterText || 'Thank you for your business!');
          setTermsConditions(s.termsConditions || '');
          setStatus(s.status === 'suspended' ? 'suspended' : 'active');
          setFeatureConfig(s.config);
          setInitialOverridesSnapshot(s.config.overrides || {});
          setCreditPolicy({ ...DEFAULT_CREDIT, ...(s.creditPolicy || {}) });
          setMembers(res.data.members || []);
        }
      });
    }
  }, [isOpen, mode, initialShop, initialTab, apiBaseUrl]);

  if (!isOpen) return null;

  const isStaffLimitReached = members.length >= MAX_STAFF_PER_BRANCH;
  const canCreateStaff = OWNER_PORTAL_CONFIG.allowStaffCreation;

  const buildOverridePatch = (): Partial<Record<FeatureKey, boolean | null>> => {
    const patch: Partial<Record<FeatureKey, boolean | null>> = {};
    for (const k of Object.keys(initialOverridesSnapshot) as FeatureKey[]) {
      if (!(k in featureConfig.overrides)) {
        patch[k] = null;
      }
    }
    for (const [k, v] of Object.entries(featureConfig.overrides)) {
      if (typeof v === 'boolean') {
        patch[k as FeatureKey] = v;
      }
    }
    return patch;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setActiveTab('profile');
      setError('Branch name must be at least 2 characters.');
      return;
    }

    if (mode === 'create') {
      if (ownerMode === 'create') {
        if (ownerName.trim().length < 2) {
          setActiveTab('owner');
          setError('Staff full name is required (min 2 characters).');
          return;
        }
        if (!ownerEmail.trim() || !ownerEmail.includes('@')) {
          setActiveTab('owner');
          setError('Please enter a valid branch staff email address.');
          return;
        }
        if (ownerPassword.length < 8) {
          setActiveTab('owner');
          setError('Initial password must be at least 8 characters.');
          return;
        }
      } else if (ownerMode === 'link') {
        if (!ownerEmail.trim() || !ownerEmail.includes('@')) {
          setActiveTab('owner');
          setError('Enter the existing user email to link to this branch.');
          return;
        }
      }

      const payload: CreatePlatformShopPayload = {
        name: name.trim(),
        tagline: tagline.trim() || undefined,
        logoUrl,
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        currency,
        ntn: ntn.trim() || null,
        taxNumber: taxNumber.trim() || null,
        invoiceFooterText: invoiceFooterText.trim() || undefined,
        termsConditions: termsConditions.trim() || undefined,
        status,
        creditPolicy,
        featureConfig: {
          enabledPacks: featureConfig.enabledPacks,
          overrides: buildOverridePatch(),
        },
        owner:
          ownerMode === 'create'
            ? {
                mode: 'create',
                name: ownerName.trim(),
                email: ownerEmail.trim().toLowerCase(),
                phone: ownerPhone.trim(),
                password: ownerPassword,
              }
            : ownerMode === 'link'
              ? { mode: 'link', email: ownerEmail.trim().toLowerCase() }
              : { mode: 'none' },
      };

      setSaving(true);
      const res = await createPlatformShopApi(payload, apiBaseUrl);
      setSaving(false);

      if (!res.ok || !res.data) {
        setError(res.error || 'Failed to create branch workspace.');
        return;
      }

      onSaved(res.data.shop);
      onClose();
      return;
    }

    if (mode === 'edit' && initialShop) {
      setSaving(true);
      const res = await updatePlatformShopApi(
        initialShop.shopId,
        {
          name: name.trim(),
          tagline: tagline.trim() || null,
          logoUrl,
          address: address.trim(),
          phone: phone.trim(),
          email: email.trim(),
          currency,
          ntn: ntn.trim() || null,
          taxNumber: taxNumber.trim() || null,
          invoiceFooterText: invoiceFooterText.trim(),
          termsConditions: termsConditions.trim(),
          ...(canManageBranches ? { status } : {}),
          creditPolicy,
          featureConfig: {
            enabledPacks: featureConfig.enabledPacks,
            overrides: buildOverridePatch(),
          },
        },
        apiBaseUrl
      );
      setSaving(false);

      if (!res.ok || !res.data) {
        setError(res.error || 'Failed to save branch changes.');
        return;
      }

      onSaved(res.data.shop);
      onClose();
    }
  };

  const handleAddMemberToExistingShop = async () => {
    if (!initialShop) return;
    setError(null);
    setMemberNotice(null);

    if (isStaffLimitReached) {
      setError(
        `Maximum ${MAX_STAFF_PER_BRANCH} staff account is allowed per branch. Remove the existing staff account first to replace it.`
      );
      return;
    }

    if (ownerMode === 'create') {
      if (ownerName.trim().length < 2) {
        setError('Staff full name must be at least 2 characters.');
        return;
      }
      if (!ownerEmail.trim().includes('@')) {
        setError('Enter a valid email address.');
        return;
      }
      if (ownerPassword.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
    } else if (ownerMode === 'link') {
      if (!ownerEmail.trim().includes('@')) {
        setError('Enter the existing user email to link.');
        return;
      }
    } else {
      return;
    }

    setAddingMember(true);
    const res = await addPlatformShopOwnerApi(
      initialShop.shopId,
      ownerMode === 'create'
        ? {
            mode: 'create',
            name: ownerName.trim(),
            email: ownerEmail.trim().toLowerCase(),
            phone: ownerPhone.trim(),
            password: ownerPassword,
            role: HARDCODED_BRANCH_STAFF_ROLE,
          }
        : {
            mode: 'link',
            email: ownerEmail.trim().toLowerCase(),
            role: HARDCODED_BRANCH_STAFF_ROLE,
          },
      apiBaseUrl
    );
    setAddingMember(false);

    if (!res.ok || !res.data) {
      setError(res.error || 'Unable to assign staff account to this branch.');
      return;
    }

    const detail = await fetchPlatformShopDetailApi(initialShop.shopId, apiBaseUrl);
    if (detail.ok && detail.data) {
      setMembers(detail.data.members || []);
      onSaved(detail.data.shop);
    }
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPhone('');
    setOwnerPassword('');
    setMemberNotice(`Assigned ${res.data.member.email} as Branch Staff.`);
  };

  const handleToggleMemberStatus = async (m: PlatformShopMember) => {
    if (!initialShop) return;
    setError(null);
    setSavingMemberAction(true);
    const nextStatus = m.status === 'active' ? 'inactive' : 'active';
    const res = await updatePlatformShopMemberApi(
      initialShop.shopId,
      m.membershipId,
      { status: nextStatus },
      apiBaseUrl
    );
    setSavingMemberAction(false);
    if (res.ok) {
      setMembers((prev) =>
        prev.map((row) =>
          row.membershipId === m.membershipId ? { ...row, status: nextStatus } : row
        )
      );
      setMemberNotice(
        `${m.name} is now ${nextStatus === 'active' ? 'active' : 'disabled'}.`
      );
    } else {
      setError(res.error || 'Failed to update staff status.');
    }
  };

  const handleResetStaffPassword = async (m: PlatformShopMember) => {
    if (!initialShop) return;
    setError(null);
    if (resetPwValue.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setSavingMemberAction(true);
    const res = await updatePlatformShopMemberApi(
      initialShop.shopId,
      m.membershipId,
      { password: resetPwValue },
      apiBaseUrl
    );
    setSavingMemberAction(false);
    if (res.ok) {
      setResetPwTargetId(null);
      setResetPwValue('');
      setMemberNotice(`Password updated for ${m.email}.`);
    } else {
      setError(res.error || 'Failed to reset staff password.');
    }
  };

  const handleRemoveMember = async (m: PlatformShopMember) => {
    if (!initialShop) return;
    setError(null);
    setSavingMemberAction(true);
    const res = await deletePlatformShopMemberApi(
      initialShop.shopId,
      m.membershipId,
      apiBaseUrl
    );
    setSavingMemberAction(false);
    if (res.ok) {
      setMembers((prev) => prev.filter((row) => row.membershipId !== m.membershipId));
      setResetPwTargetId(null);
      setMemberNotice(
        `Removed ${m.email} from this branch. You can now add a replacement staff account.`
      );
      const detail = await fetchPlatformShopDetailApi(initialShop.shopId, apiBaseUrl);
      if (detail.ok && detail.data) {
        onSaved(detail.data.shop);
      }
    } else {
      setError(res.error || 'Failed to remove branch staff.');
    }
  };

  const tabs: Array<{ id: EditorTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile & Logo', icon: <Store className="w-4 h-4" /> },
    {
      id: 'owner',
      label:
        mode === 'create'
          ? `Branch Staff (Max ${MAX_STAFF_PER_BRANCH})`
          : `Branch Staff (${members.length}/${MAX_STAFF_PER_BRANCH})`,
      icon: <UserPlus className="w-4 h-4" />,
    },
    { id: 'modules', label: 'Features & Modules', icon: <Layers className="w-4 h-4" /> },
    { id: 'credit', label: 'Credit Policy', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        mode === 'create'
          ? 'Create Branch Workspace'
          : `Manage Branch · ${initialShop?.shopName || ''}`
      }
      description={
        mode === 'create'
          ? 'Configure branch profile, logo, operational staff login (max 1), features, and credit policy.'
          : 'Update branch profile, logo, staff login (max 1), branch features, and credit policy.'
      }
      maxWidth="3xl"
      bodyClassName="flex flex-col flex-1 min-h-0 overflow-hidden bg-[#f7f8f4]"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {mode === 'edit' && initialShop && onOpenShopPos && (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                onClick={() => {
                  onClose();
                  onOpenShopPos({
                    shopId: initialShop.shopId,
                    shopName: initialShop.shopName,
                    slug: initialShop.slug,
                    currency: initialShop.currency,
                  });
                }}
              >
                Open Branch POS
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="super-admin-shop-editor-form"
              size="sm"
              variant="primary"
              isLoading={saving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {mode === 'create' ? 'Create Branch' : 'Save Branch Changes'}
            </Button>
          </div>
        </div>
      }
    >
      {/* Navigation Tabs */}
      <div className="px-4 sm:px-6 bg-white border-b border-[#dde5dc] flex items-center gap-1 overflow-x-auto shrink-0">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-[#6b7280] hover:text-[#1b1f1c]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Scrollable Form Content */}
      <form
        id="super-admin-shop-editor-form"
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col min-h-0 overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loadingDetail && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Loading latest branch details...</span>
            </div>
          )}

          {/* TAB 1: PROFILE & LOGO */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <ShopLogoUploader value={logoUrl} shopName={name} onChange={setLogoUrl} />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Branch Identity &amp; Invoice Details
                    </h3>
                    <p className="text-xs text-slate-500">
                      Printed automatically on receipts, dealer statements, and POS headers.
                    </p>
                  </div>
                  {mode === 'edit' && canManageBranches && (
                    <button
                      type="button"
                      onClick={() =>
                        setStatus((prev) => (prev === 'active' ? 'suspended' : 'active'))
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        status === 'active'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {status === 'active' ? 'Status: Active' : 'Status: Suspended'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Branch Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Afridi Communication Branch 1"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Tagline / Subtitle
                    </label>
                    <input
                      type="text"
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      placeholder="Mobile Phones & Accessories Wholesale"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Business Phone / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0300-1234567"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Branch Contact Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="branch@afridicomm.com"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Branch Address &amp; Market / City
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Shop #14, Mobile Market"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) =>
                        setCurrency(e.target.value as 'PKR' | 'USD' | 'AED' | 'SAR' | 'GBP')
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    >
                      <option value="PKR">PKR (Pakistani Rupee)</option>
                      <option value="AED">AED (UAE Dirham)</option>
                      <option value="SAR">SAR (Saudi Riyal)</option>
                      <option value="USD">USD (US Dollar)</option>
                      <option value="GBP">GBP (British Pound)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      NTN / Tax Registration (Optional)
                    </label>
                    <input
                      type="text"
                      value={ntn}
                      onChange={(e) => setNtn(e.target.value)}
                      placeholder="e.g. 42101-1234567-1"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Invoice Footer Message
                    </label>
                    <input
                      type="text"
                      value={invoiceFooterText}
                      onChange={(e) => setInvoiceFooterText(e.target.value)}
                      placeholder="Thank you for your business!"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Receipt Terms &amp; Warranty Policy
                    </label>
                    <textarea
                      rows={2}
                      value={termsConditions}
                      onChange={(e) => setTermsConditions(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BRANCH STAFF (HARDCODED MAX 1 STAFF PER BRANCH) */}
          {activeTab === 'owner' && (
            <div className="space-y-5">
              {/* Hardcoded Policy Summary */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                    <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Branch Staff Policy (Max {MAX_STAFF_PER_BRANCH} Account per Branch)</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Hardcoded Role: Branch Staff
                  </span>
                </div>
                <p className="text-[11px] text-emerald-900 leading-relaxed">
                  <strong>Allowed:</strong> POS Selling, Receipts &amp; Customer Payments, Daily Opening &amp; Closing, Expenses, and Adding/Moving Stock.{' '}
                  <strong>Restricted:</strong> Profit, Purchase Cost/COGS, Total Branch Revenue &amp; Charts, Reports Hub, Owner Drawings, Audit Logs, Settings &amp; Deletions.
                </p>
              </div>

              {memberNotice && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{memberNotice}</span>
                </div>
              )}

              {mode === 'edit' && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Assigned Branch Staff
                      </h3>
                      <p className="text-xs text-slate-500">
                        {members.length} of {MAX_STAFF_PER_BRANCH} staff slot used for this branch.
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                        isStaffLimitReached
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {members.length} / {MAX_STAFF_PER_BRANCH} Staff
                    </span>
                  </div>

                  {members.length === 0 ? (
                    <div className="px-5 py-6 text-center text-xs text-slate-500">
                      No branch staff assigned yet. Add your branch staff login below.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {members.map((m) => (
                        <div key={m.membershipId} className="px-5 py-3.5 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-slate-900 truncate">
                                  {m.name}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wide">
                                  Branch Staff
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {m.email}
                                {m.phone ? ` · ${m.phone}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <button
                                type="button"
                                disabled={savingMemberAction}
                                onClick={() => {
                                  setResetPwTargetId((prev) =>
                                    prev === m.membershipId ? null : m.membershipId
                                  );
                                  setResetPwValue('');
                                }}
                                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                Reset Password
                              </button>
                              <button
                                type="button"
                                disabled={savingMemberAction}
                                onClick={() => void handleToggleMemberStatus(m)}
                                className={`h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                  m.status === 'active'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {m.status === 'active' ? 'Active' : 'Inactive'}
                              </button>
                              {canCreateStaff && (
                                <button
                                  type="button"
                                  disabled={savingMemberAction}
                                  onClick={() => void handleRemoveMember(m)}
                                  title="Remove staff member from branch"
                                  className="h-8 px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>

                          {resetPwTargetId === m.membershipId && (
                            <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="password"
                                minLength={8}
                                value={resetPwValue}
                                onChange={(e) => setResetPwValue(e.target.value)}
                                placeholder="Enter new password (min 8 characters)"
                                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-primary"
                              />
                              <button
                                type="button"
                                disabled={savingMemberAction || resetPwValue.length < 8}
                                onClick={() => void handleResetStaffPassword(m)}
                                className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer whitespace-nowrap"
                              >
                                Save Password
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {mode === 'edit' && (!canCreateStaff || isStaffLimitReached) ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-2.5 text-xs text-amber-900">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Branch Staff Provisioned ({members.length}/{MAX_STAFF_PER_BRANCH})
                    </div>
                    <p className="mt-0.5 text-amber-800">
                      {!canCreateStaff
                        ? 'Staff account creation is locked because branch accounts are already configured. You can reset password or toggle Active/Inactive above.'
                        : 'Each branch is strictly limited to 1 staff account. To assign a different person, remove the existing staff member above first.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {mode === 'create'
                          ? 'Initial Branch Staff Login (Max 1)'
                          : 'Add Branch Staff Account (Max 1)'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Creates a restricted operational login so staff can run the branch counter.
                      </p>
                    </div>

                    <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
                      <button
                        type="button"
                        onClick={() => setOwnerMode('create')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          ownerMode === 'create'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Create New Staff
                      </button>
                      <button
                        type="button"
                        onClick={() => setOwnerMode('link')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          ownerMode === 'link'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Link Existing
                      </button>
                      {mode === 'create' && (
                        <button
                          type="button"
                          onClick={() => setOwnerMode('none')}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            ownerMode === 'none'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Skip for Now
                        </button>
                      )}
                    </div>
                  </div>

                  {ownerMode === 'none' ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                      The branch workspace will be created without a staff login yet. You can
                      open it anytime via <strong>Open Branch POS</strong> or add 1 staff account later from Edit Branch.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {ownerMode === 'create' && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1.5">
                            Staff Full Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={ownerName}
                            onChange={(e) => setOwnerName(e.target.value)}
                            placeholder="e.g. Afridi Branch 1 Staff"
                            className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                          />
                        </div>
                      )}

                      <div className={ownerMode === 'link' ? 'sm:col-span-2' : ''}>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          {ownerMode === 'link' ? 'Existing Account Email' : 'Staff Login Email'}{' '}
                          <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="email"
                          value={ownerEmail}
                          onChange={(e) => setOwnerEmail(e.target.value)}
                          placeholder="branch1@afridicomm.com"
                          className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                        />
                      </div>

                      {ownerMode === 'create' && (
                        <>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Phone Number
                            </label>
                            <input
                              type="text"
                              value={ownerPhone}
                              onChange={(e) => setOwnerPhone(e.target.value)}
                              placeholder="0300-0000000"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1.5">
                              Initial Password (min 8 chars) <span className="text-red-500">*</span>
                            </label>
                            <div className="relative">
                              <input
                                type={showOwnerPw ? 'text' : 'password'}
                                value={ownerPassword}
                                onChange={(e) => setOwnerPassword(e.target.value)}
                                placeholder="Minimum 8 characters"
                                className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                              />
                              <button
                                type="button"
                                onClick={() => setShowOwnerPw((v) => !v)}
                                aria-label="Toggle password visibility"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showOwnerPw ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        </>
                      )}

                      {mode === 'edit' && (
                        <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                          <div className="text-xs text-slate-600">
                            Assigned Role:{' '}
                            <strong className="text-slate-900">Branch Staff (Operational)</strong>
                          </div>
                          <button
                            type="button"
                            disabled={addingMember}
                            onClick={() => void handleAddMemberToExistingShop()}
                            className="h-10 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {addingMember
                              ? 'Assigning...'
                              : ownerMode === 'create'
                                ? 'Add Branch Staff'
                                : 'Link Staff to Branch'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: BRANCH FEATURES & MODULES */}
          {activeTab === 'modules' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <ShopFeatureConfigEditor
                config={featureConfig}
                onChange={setFeatureConfig}
                compact
              />
            </div>
          )}

          {/* TAB 4: CREDIT POLICY */}
          {activeTab === 'credit' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Branch Credit &amp; Inventory Guardrails
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Default limits applied to dealers and POS checkout rules for this branch.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Default Dealer Credit Limit ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={creditPolicy.defaultCreditLimit}
                    onChange={(e) =>
                      setCreditPolicy((p) => ({
                        ...p,
                        defaultCreditLimit: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Max Over-Limit Tolerance (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={creditPolicy.maxOverLimitPercentage}
                    onChange={(e) =>
                      setCreditPolicy((p) => ({
                        ...p,
                        maxOverLimitPercentage: Math.min(
                          200,
                          Math.max(0, Number(e.target.value) || 0)
                        ),
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    When Credit Limit Exceeded
                  </label>
                  <select
                    value={creditPolicy.creditExceededBehavior}
                    onChange={(e) =>
                      setCreditPolicy((p) => ({
                        ...p,
                        creditExceededBehavior: e.target.value as
                          | 'block'
                          | 'manager_approval'
                          | 'owner_approval',
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary"
                  >
                    <option value="manager_approval">Require Manager Approval</option>
                    <option value="owner_approval">Require Owner Approval</option>
                    <option value="block">Hard Block Sale</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Large Outstanding Alert Threshold ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={creditPolicy.largeOutstandingThreshold}
                    onChange={(e) =>
                      setCreditPolicy((p) => ({
                        ...p,
                        largeOutstandingThreshold: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {[
                  {
                    key: 'allowExceedWithApproval' as const,
                    title: 'Allow Over-Limit Checkout with Approval',
                    desc: 'Owners and managers can approve sales beyond a dealer credit ceiling.',
                  },
                  {
                    key: 'requireManagerOverrideReason' as const,
                    title: 'Require Reason on Credit Override',
                    desc: 'Logs a mandatory written justification in the branch audit trail.',
                  },
                  {
                    key: 'allowNegativeInventory' as const,
                    title: 'Allow Negative Quantity Stock',
                    desc: 'Permits selling accessory SKUs even when recorded shelf quantity reaches 0.',
                  },
                ].map((item) => {
                  const checked = Boolean(creditPolicy[item.key]);
                  return (
                    <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium text-slate-900">{item.title}</div>
                        <div className="text-xs text-slate-500">{item.desc}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        onClick={() =>
                          setCreditPolicy((p) => ({ ...p, [item.key]: !p[item.key] }))
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          checked ? 'bg-primary' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            checked ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
};
