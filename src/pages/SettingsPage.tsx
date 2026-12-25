import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Save,
  Check,
  Trash2,
  Sparkles,
  Server,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Layers,
  Database,
  Printer,
} from '../components/icons';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { LockBadge } from '../components/shared/FeatureGate';
import { ShopLogoUploader } from '../components/admin/ShopLogoUploader';
import { PRODUCT_BRAND } from '../config/brand';
import { useFeature } from '../hooks/useFeature';
import {
  checkThermalPrinterHealth,
  fetchThermalPrinters,
  getDefaultThermalSettings,
  loadThermalPrinterSettings,
  LocalPrinterDevice,
  saveThermalPrinterSettings,
  ThermalPrinterSettings,
} from '../lib/thermalPrinterBridge';
import {
  validateApiBaseUrl,
  setRuntimeApiToken,
  getRuntimeApiToken,
  BACKEND_API_CONTRACT,
} from '../lib/apiAdapter';

type SettingsTabId = 'business' | 'credit' | 'backend' | 'system';

export const SettingsPage: React.FC = () => {
  const {
    businessSettings,
    creditPolicy,
    updateBusinessSettings,
    updateCreditPolicy,
    resetDataToZero,
    seedDemoData,
    loadStressTestData,
    backendConfig,
    updateBackendConfig,
    testBackendConnection,
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    pendingSyncCount,
    setIsSyncDrawerOpen,
    showToast,
    authConfig,
    isCloudSession,
    activeShop,
  } = useApp();

  const businessFeat = useFeature('settings.business_profile');
  const creditFeat = useFeature('dealers.credit_ledger');
  const backendFeat = useFeature('platform.offline_sync');
  const dataToolsFeat = useFeature('platform.data_tools');
  const integrityFeat = useFeature('platform.integrity_audit');
  const thermalFeat = useFeature('pos.thermal_printer');

  const shopScope = activeShop?.shopId || 'default';
  const [thermalSettings, setThermalSettings] = useState<ThermalPrinterSettings>(
    getDefaultThermalSettings
  );
  const [thermalOnline, setThermalOnline] = useState<boolean | null>(null);
  const [localPrinters, setLocalPrinters] = useState<LocalPrinterDevice[]>([]);
  const [isLoadingPrinters, setIsLoadingPrinters] = useState(false);

  useEffect(() => {
    if (!thermalFeat.enabled) return;
    let cancelled = false;
    void loadThermalPrinterSettings(shopScope).then(async (cfg) => {
      if (cancelled) return;
      setThermalSettings(cfg);
      const [health, res] = await Promise.all([
        checkThermalPrinterHealth(cfg.serviceUrl),
        fetchThermalPrinters(cfg.serviceUrl),
      ]);
      if (cancelled) return;
      setThermalOnline(health.online);
      if (res.ok) {
        setLocalPrinters(res.printers);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [thermalFeat.enabled, shopScope]);

  const handleGetPrinters = async () => {
    setIsLoadingPrinters(true);
    try {
      const [health, res] = await Promise.all([
        checkThermalPrinterHealth(thermalSettings.serviceUrl),
        fetchThermalPrinters(thermalSettings.serviceUrl),
      ]);
      setThermalOnline(health.online);
      if (res.ok) {
        setLocalPrinters(res.printers);
        showToast({
          type: 'success',
          title: 'Printers Loaded',
          description: `Found ${res.printers.length} Windows printer(s).`,
        });
      } else {
        showToast({
          type: 'warning',
          title: 'Printer Service Unreachable',
          description:
            res.error || 'Start Printer-services (127.0.0.1:8082) on this PC and try again.',
        });
      }
    } finally {
      setIsLoadingPrinters(false);
    }
  };

  const tabDefinitions = useMemo(
    () => [
      { id: 'business' as const, label: 'Store Info', feat: businessFeat },
      { id: 'credit' as const, label: 'Credit Policy', feat: creditFeat },
      { id: 'backend' as const, label: 'Backend & Sync', feat: backendFeat },
      { id: 'system' as const, label: 'Data & Reset', feat: dataToolsFeat },
    ],
    [businessFeat, creditFeat, backendFeat, dataToolsFeat]
  );

  const visibleTabs = useMemo(
    () => tabDefinitions.filter((t) => !t.feat || !t.feat.disabled),
    [tabDefinitions]
  );

  const firstEnabledTab = useMemo<SettingsTabId>(() => {
    const found = tabDefinitions.find((t) => !t.feat || t.feat.enabled);
    return found ? found.id : 'business';
  }, [tabDefinitions]);

  const [activeTab, setActiveTab] = useState<SettingsTabId>(firstEnabledTab);

  useEffect(() => {
    const current = tabDefinitions.find((t) => t.id === activeTab);
    if (current?.feat && !current.feat.enabled) {
      setActiveTab(firstEnabledTab);
    }
  }, [activeTab, tabDefinitions, firstEnabledTab]);

  const [isZeroConfirmOpen, setIsZeroConfirmOpen] = useState(false);
  const [isSeedConfirmOpen, setIsSeedConfirmOpen] = useState(false);
  const [isStressConfirmOpen, setIsStressConfirmOpen] = useState(false);

  // Business state
  const [bizName, setBizName] = useState(businessSettings.businessName);
  const [logoUrl, setLogoUrl] = useState<string | null>(
    businessSettings.logoUrl || activeShop?.logoUrl || null
  );
  const [tagline, setTagline] = useState(businessSettings.tagline);
  const [address, setAddress] = useState(businessSettings.address);
  const [phone, setPhone] = useState(businessSettings.phone);
  const [email, setEmail] = useState(businessSettings.email);
  const [ntn, setNtn] = useState(businessSettings.ntn || '');
  const [termsConditions, setTermsConditions] = useState(businessSettings.termsConditions || '');
  const [invoiceFooterText, setInvoiceFooterText] = useState(businessSettings.invoiceFooterText || '');

  useEffect(() => {
    setBizName(businessSettings.businessName);
    setLogoUrl(businessSettings.logoUrl || activeShop?.logoUrl || null);
    setTagline(businessSettings.tagline);
    setAddress(businessSettings.address);
    setPhone(businessSettings.phone);
    setEmail(businessSettings.email);
    setNtn(businessSettings.ntn || '');
    setTermsConditions(businessSettings.termsConditions || '');
    setInvoiceFooterText(businessSettings.invoiceFooterText || '');
  }, [businessSettings, activeShop?.logoUrl]);

  // Credit policy state
  const [defaultLimit, setDefaultLimit] = useState(creditPolicy.defaultCreditLimit);
  const [allowExceed, setAllowExceed] = useState(creditPolicy.allowExceedWithApproval);
  const [requireOverrideReason, setRequireOverrideReason] = useState(creditPolicy.requireManagerOverrideReason);
  const [maxOverLimitPercentage, setMaxOverLimitPercentage] = useState(creditPolicy.maxOverLimitPercentage);

  // Backend & Hybrid Sync state
  const [dataMode, setDataMode] = useState<'local' | 'hybrid'>(backendConfig.mode);
  const [apiUrl, setApiUrl] = useState(backendConfig.apiBaseUrl || '');
  const [autoSyncOnReconnect, setAutoSyncOnReconnect] = useState(backendConfig.autoSyncOnReconnect);
  const [sessionToken, setSessionToken] = useState(getRuntimeApiToken() || '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [showApiContract, setShowApiContract] = useState(false);

  const [saveSuccess, setSaveSuccess] = useState(false);

  const envApiUrl = (import.meta.env.VITE_API_BASE_URL || '').trim();
  const envDataMode = (import.meta.env.VITE_DATA_MODE || '').trim();

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessSettings({
      businessName: bizName,
      logoUrl: logoUrl || undefined,
      tagline,
      address,
      phone,
      email,
      ntn,
      termsConditions,
      invoiceFooterText,
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleSaveCreditPolicy = (e: React.FormEvent) => {
    e.preventDefault();
    updateCreditPolicy({
      defaultCreditLimit: defaultLimit,
      allowExceedWithApproval: allowExceed,
      requireManagerOverrideReason: requireOverrideReason,
      maxOverLimitPercentage,
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleTestBackend = async () => {
    setUrlError(null);
    setTestResult(null);

    const validation = validateApiBaseUrl(apiUrl);
    if (!validation.valid) {
      setUrlError(validation.error || 'Invalid API URL.');
      return;
    }

    // Apply in-memory session token before probing health
    setRuntimeApiToken(sessionToken);
    setIsTestingConnection(true);
    try {
      const result = await testBackendConnection(validation.normalizedUrl);
      setTestResult({ ok: result.ok, message: result.message });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleSaveBackendConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);

    let normalizedUrl = apiUrl.trim();
    if (dataMode === 'hybrid' || normalizedUrl.length > 0) {
      const validation = validateApiBaseUrl(normalizedUrl);
      if (!validation.valid) {
        setUrlError(validation.error || 'Please provide a valid HTTPS API URL (or http://localhost for local dev).');
        return;
      }
      normalizedUrl = validation.normalizedUrl || normalizedUrl;
    }

    // Keep Bearer token strictly in memory (never written to localStorage)
    setRuntimeApiToken(sessionToken);

    updateBackendConfig({
      mode: dataMode,
      apiBaseUrl: normalizedUrl,
      autoSyncOnReconnect,
    });

    setApiUrl(normalizedUrl);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
    showToast({
      type: 'success',
      title: dataMode === 'hybrid' ? 'Hybrid Live Backend Enabled' : 'Local-First Mode Active',
      description:
        dataMode === 'hybrid'
          ? `Connected to ${normalizedUrl || 'built-in Express + Neon PostgreSQL API'} with offline outbox protection.`
          : 'All operations run locally in browser storage with full offline support.',
    });
  };

  const handleQuickModeSwitch = (targetMode: 'local' | 'hybrid') => {
    setUrlError(null);
    if (targetMode === 'hybrid') {
      const candidateUrl = apiUrl.trim() || envApiUrl;
      const validation = validateApiBaseUrl(candidateUrl);
      if (!validation.valid) {
        setDataMode('hybrid');
        setUrlError(validation.error || 'Leave blank for built-in server or enter a valid HTTPS API URL.');
        return;
      }
      const normalized = validation.normalizedUrl ?? '';
      setDataMode('hybrid');
      setApiUrl(normalized);
      updateBackendConfig({
        mode: 'hybrid',
        apiBaseUrl: normalized,
        autoSyncOnReconnect,
      });
      showToast({
        type: 'success',
        title: 'Switched to Hybrid Live Backend',
        description: normalized ? `API target: ${normalized}` : 'Using built-in Express + Neon PostgreSQL API.',
      });
    } else {
      setDataMode('local');
      updateBackendConfig({ mode: 'local', autoSyncOnReconnect });
      showToast({
        type: 'info',
        title: 'Switched to Local-First Mode',
        description: 'App runs directly on local browser storage with zero server dependency.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white px-4 sm:px-5 py-4 rounded-2xl border border-[#dde5dc]">
        <div>
          <h1 className="text-lg sm:text-xl font-bold font-heading text-[#1b1f1c]">Settings</h1>
          <p className="text-[11px] text-[#6b7280] mt-0.5">
            {PRODUCT_BRAND.developedByText}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {saveSuccess && (
            <span className="text-xs font-semibold text-[#16a34a] flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#16a34a]" />
              <span>Saved</span>
            </span>
          )}
        </div>
      </div>

      {/* Feature-Aware Section Switcher */}
      <div
        role="tablist"
        aria-label="Settings Section"
        className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-[#dde5dc] w-fit"
      >
        {visibleTabs.map((tab) => {
          const isLocked = Boolean(tab.feat?.locked);
          const isActive = !isLocked && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                if (isLocked && tab.feat) {
                  tab.feat.openUpgrade();
                  return;
                }
                setActiveTab(tab.id);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                isLocked
                  ? 'text-amber-800 hover:bg-amber-50'
                  : isActive
                  ? 'bg-primary text-white shadow-2xs'
                  : 'text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef]'
              }`}
            >
              <span>{tab.label}</span>
              {isLocked && <LockBadge compact />}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Business Profile */}
      {activeTab === 'business' && businessFeat.enabled && (
        <Card className="p-6">
          <form onSubmit={handleSaveBusiness} className="space-y-5 max-w-2xl">
            <ShopLogoUploader
              value={logoUrl}
              shopName={bizName || 'Shop'}
              onChange={(nextUrl) => setLogoUrl(nextUrl)}
            />

            <Input
              label="Wholesale Business Name"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              required
            />

            <Input
              label="Business Sub-heading / Tagline"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Primary Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <Input
                label="Billing Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <Input
              label="Physical Warehouse Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />

            <Input
              label="National Tax Number (NTN)"
              value={ntn}
              onChange={(e) => setNtn(e.target.value)}
              placeholder="e.g. 1234567-8"
            />

            <div>
              <label className="block text-xs font-semibold text-[#1b1f1c] mb-1.5">
                Invoice &amp; Receipt Terms &amp; Conditions
              </label>
              <textarea
                rows={4}
                value={termsConditions}
                onChange={(e) => setTermsConditions(e.target.value)}
                placeholder={'1. Goods once sold can be exchanged within 7 days with original receipt.\n2. Physical damages or broken seals are not claimable.'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dde5dc] bg-white text-xs text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y"
              />
              <p className="text-[11px] text-[#6b7280] mt-1">
                Each line appears under Terms &amp; Conditions on your A4 Invoices and Receipts.
              </p>
            </div>

            <Input
              label="Invoice Footer Greeting"
              value={invoiceFooterText}
              onChange={(e) => setInvoiceFooterText(e.target.value)}
              placeholder="e.g. Thank you for your business!"
            />

            <div className="pt-2">
              <Button type="submit" variant="primary" leftIcon={<Save className="w-4 h-4" />}>
                Save Business Profile
              </Button>
            </div>
          </form>

          {thermalFeat.enabled && (
            <div className="mt-6 pt-6 border-t border-[#dde5dc] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#1b1f1c] flex items-center gap-2">
                    <Printer className="w-4 h-4 text-primary" />
                    <span>Thermal Receipt Printer (80mm / 58mm)</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        thermalOnline === true
                          ? 'bg-emerald-100 text-emerald-800'
                          : thermalOnline === false
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {thermalOnline === true
                        ? 'Service Online'
                        : thermalOnline === false
                        ? 'Service Offline'
                        : 'Not Checked'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#6b7280] mt-0.5">
                    Offline-first IndexedDB queue connected to local Windows Printer Service ({thermalSettings.serviceUrl}).
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={isLoadingPrinters}
                  onClick={() => void handleGetPrinters()}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Get Printers
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1f1c] mb-1">
                    Select Printer
                  </label>
                  <select
                    value={thermalSettings.printerName}
                    onChange={(e) => {
                      const next = { ...thermalSettings, printerName: e.target.value };
                      setThermalSettings(next);
                      void saveThermalPrinterSettings(shopScope, next);
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#dde5dc] bg-white text-xs font-medium"
                  >
                    <option value="">Auto-detect (Black Copper / Thermal)</option>
                    {localPrinters.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1b1f1c] mb-1">
                    Paper Width
                  </label>
                  <select
                    value={thermalSettings.paperWidthMm}
                    onChange={(e) => {
                      const next: ThermalPrinterSettings = {
                        ...thermalSettings,
                        paperWidthMm: Number(e.target.value) === 58 ? 58 : 80,
                      };
                      setThermalSettings(next);
                      void saveThermalPrinterSettings(shopScope, next);
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#dde5dc] bg-white text-xs font-medium"
                  >
                    <option value={80}>80mm (Black Copper 87AC)</option>
                    <option value={58}>58mm (Compact)</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <label className="flex items-center gap-2.5 h-10 px-3 rounded-xl border border-[#dde5dc] bg-white w-full cursor-pointer">
                    <input
                      type="checkbox"
                      checked={thermalSettings.autoPrintOnSale}
                      onChange={(e) => {
                        const next = { ...thermalSettings, autoPrintOnSale: e.target.checked };
                        setThermalSettings(next);
                        void saveThermalPrinterSettings(shopScope, next);
                      }}
                      className="rounded border-[#dde5dc] text-primary h-4 w-4"
                    />
                    <span className="text-xs font-semibold text-[#1b1f1c]">Auto-print on Sale</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: Credit Policy */}
      {activeTab === 'credit' && creditFeat.enabled && (
        <Card className="p-6">
          <form onSubmit={handleSaveCreditPolicy} className="space-y-4 max-w-2xl">
            <Input
              label="Default Customer Credit Limit (PKR)"
              type="number"
              value={defaultLimit}
              onChange={(e) => setDefaultLimit(parseFloat(e.target.value) || 0)}
              required
            />

            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowExceed}
                  onChange={(e) => setAllowExceed(e.target.checked)}
                  className="rounded border-[#dde5dc] text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-xs text-[#1b1f1c] font-semibold">
                  Allow credit limit override with Manager approval
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireOverrideReason}
                  onChange={(e) => setRequireOverrideReason(e.target.checked)}
                  className="rounded border-[#dde5dc] text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-xs text-[#1b1f1c] font-semibold">
                  Enforce mandatory written reason for all credit limit overrides
                </span>
              </label>
            </div>

            <Input
              label="Maximum Allowable Over-Limit Percentage (%)"
              type="number"
              value={maxOverLimitPercentage}
              onChange={(e) => setMaxOverLimitPercentage(parseFloat(e.target.value) || 0)}
            />

            <div className="pt-2">
              <Button type="submit" variant="primary" leftIcon={<Save className="w-4 h-4" />}>
                Save Credit Policies
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Tab 3: Backend API & Hybrid Sync */}
      {activeTab === 'backend' && backendFeat.enabled && (
        <div className="space-y-4 max-w-3xl">
          {/* 1-Click Mode Switch Card */}
          <Card className="p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#dde5dc] pb-4">
              <div>
                <h2 className="text-sm font-bold text-[#1b1f1c] flex items-center gap-2">
                  <Server className="w-4 h-4 text-primary" />
                  <span>Plug-and-Play Data Engine Mode</span>
                </h2>
                <p className="text-xs text-[#6b7280] mt-1">
                  Switch between Local-First storage and your live REST API backend in one click, or pre-configure via{' '}
                  <span className="font-mono text-[#1b1f1c]">VITE_API_BASE_URL</span> &amp;{' '}
                  <span className="font-mono text-[#1b1f1c]">VITE_DATA_MODE</span> environment variables.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                    isOnline
                      ? 'bg-[#eef7f0] text-[#166534] border-[#bbf7d0]'
                      : 'bg-[#fffbeb] text-[#92400e] border-[#fde68a]'
                  }`}
                >
                  {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>

            {/* 1-Click Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleQuickModeSwitch('local')}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                  dataMode === 'local'
                    ? 'border-primary bg-primary-light/60 ring-1 ring-primary'
                    : 'border-[#dde5dc] bg-white hover:bg-[#f7f8f4]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1b1f1c]">Local-First Mode</span>
                  {dataMode === 'local' && <CheckCircle2 className="w-4 h-4 text-primary" />}
                </div>
                <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
                  Works immediately with zero backend server. All invoices, loans, payments, and IMEIs persist in local storage.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleQuickModeSwitch('hybrid')}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                  dataMode === 'hybrid'
                    ? 'border-primary bg-primary-light/60 ring-1 ring-primary'
                    : 'border-[#dde5dc] bg-white hover:bg-[#f7f8f4]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1b1f1c]">Hybrid Live Backend API</span>
                  {dataMode === 'hybrid' && <CheckCircle2 className="w-4 h-4 text-primary" />}
                </div>
                <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
                  Syncs real-time with your REST backend using Idempotency-Keys, and queues offline seamlessly during outages.
                </p>
              </button>
            </div>

            {/* API URL & Auth Config Form */}
            <form onSubmit={handleSaveBackendConfig} className="space-y-4 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl border border-[#dde5dc] bg-[#f7f8f4]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">Neon PostgreSQL</div>
                  <div className={`font-bold mt-0.5 ${authConfig.databaseConfigured ? 'text-[#16a34a]' : 'text-[#b45309]'}`}>
                    {authConfig.databaseConfigured ? 'Configured' : 'Set DATABASE_URL'}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[#dde5dc] bg-[#f7f8f4]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">Authentication</div>
                  <div className="font-bold mt-0.5 text-[#16a34a]">
                    Own Auth (Email &amp; Password)
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[#dde5dc] bg-[#f7f8f4]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">Active Shop</div>
                  <div className="font-bold mt-0.5 text-[#1b1f1c] truncate">
                    {activeShop ? activeShop.shopName : 'Local Browser Workspace'}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Input
                  label="Backend API Base URL (Leave Blank for Built-in Express + Neon API)"
                  value={apiUrl}
                  onChange={(e) => {
                    setApiUrl(e.target.value);
                    setUrlError(null);
                  }}
                  placeholder="Blank = built-in server (/api/v1/*) or https://api.yourdomain.com"
                />
                {urlError && (
                  <p className="text-[11px] font-semibold text-[#dc2626] flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{urlError}</span>
                  </p>
                )}
                {envApiUrl && (
                  <p className="text-[11px] text-[#6b7280]">
                    Environment default (<span className="font-mono">VITE_API_BASE_URL</span>):{' '}
                    <span className="font-mono text-[#1b1f1c]">{envApiUrl}</span>
                    {envDataMode ? ` (mode: ${envDataMode})` : ''}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Input
                  label="Session API Bearer Token (Optional · Memory-Only)"
                  type="password"
                  value={sessionToken}
                  onChange={(e) => setSessionToken(e.target.value)}
                  placeholder="Paste short-lived session JWT / Bearer token"
                  autoComplete="off"
                />
                <p className="text-[11px] text-[#6b7280] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>
                    Security guarantee: tokens are held strictly in runtime memory for this tab session and are never stored in <span className="font-mono">localStorage</span>.
                  </span>
                </p>
              </div>

              <label className="flex items-center gap-3 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={autoSyncOnReconnect}
                  onChange={(e) => setAutoSyncOnReconnect(e.target.checked)}
                  className="rounded border-[#dde5dc] text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-xs text-[#1b1f1c] font-semibold">
                  Automatically flush pending offline outbox when internet reconnects
                </span>
              </label>

              {testResult && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                    testResult.ok
                      ? 'bg-[#eef7f0] border-[#bbf7d0] text-[#166534]'
                      : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex items-center flex-wrap gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isTestingConnection}
                  onClick={handleTestBackend}
                  leftIcon={<RefreshCw className={`w-4 h-4 ${isTestingConnection ? 'animate-spin' : ''}`} />}
                >
                  {isTestingConnection ? 'Testing /api/v1/health...' : 'Test Connection'}
                </Button>

                <Button type="submit" variant="primary" size="sm" leftIcon={<Save className="w-4 h-4" />}>
                  Save &amp; Apply Backend Config
                </Button>
              </div>
            </form>
          </Card>

          {/* Offline Testing & Sync Queue Shortcuts */}
          <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-xs font-bold text-[#1b1f1c] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-primary" />
                <span>
                  {integrityFeat.enabled
                    ? 'Offline Simulation & Financial Integrity Audit'
                    : 'Offline Simulation & Sync Queue'}
                </span>
              </h3>
              <p className="text-[11px] text-[#6b7280]">
                {integrityFeat.enabled
                  ? 'Test uninterrupted offline POS & IMEI scanning or run a full ledger reconciliation check across all dealers and mobile units.'
                  : 'Test uninterrupted offline checkout and manage queued sync mutations.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                type="button"
                variant={simulatedOffline ? 'primary' : 'outline'}
                size="xs"
                onClick={() => setSimulatedOffline(!simulatedOffline)}
              >
                {simulatedOffline ? 'Exit Offline Test' : 'Simulate Offline'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setIsSyncDrawerOpen(true)}
                leftIcon={<Layers className="w-3.5 h-3.5" />}
              >
                Sync Queue {pendingSyncCount > 0 ? `(${pendingSyncCount})` : ''}
              </Button>
            </div>
          </Card>

          {/* Collapsible REST API Endpoint Contract Reference */}
          <Card className="overflow-hidden">
            <button
              type="button"
              onClick={() => setShowApiContract((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left bg-[#f7f8f4] hover:bg-[#eef2ec] transition-colors cursor-pointer"
            >
              <div>
                <h3 className="text-xs font-bold text-[#1b1f1c]">
                  Backend REST API Endpoint Contract (Idempotency-Key Ready)
                </h3>
                <p className="text-[11px] text-[#6b7280] mt-0.5">
                  Implement these {BACKEND_API_CONTRACT.length} endpoints on your server to plug in immediately with zero frontend code changes.
                </p>
              </div>
              {showApiContract ? (
                <ChevronUp className="w-4 h-4 text-[#6b7280] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#6b7280] shrink-0" />
              )}
            </button>

            {showApiContract && (
              <div className="p-5 space-y-3 border-t border-[#dde5dc]">
                <div className="text-[11px] text-[#4b5563] bg-[#f7f8f4] p-3 rounded-lg border border-[#dde5dc]">
                  Every <span className="font-mono font-bold">POST</span> mutation includes an{' '}
                  <span className="font-mono font-bold">Idempotency-Key</span> HTTP header and matching{' '}
                  <span className="font-mono font-bold">idempotencyKey</span> JSON property. Treat repeated keys as safe no-ops (HTTP 200 or 409) to guarantee zero duplicate invoices, loans, payments, or IMEIs on retry.
                </div>

                <div className="overflow-x-auto border border-[#dde5dc] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f7f8f4] border-b border-[#dde5dc] text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3">Endpoint Path</th>
                        <th className="py-2 px-3">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dde5dc]">
                      {BACKEND_API_CONTRACT.map((ep) => (
                        <tr key={ep.path} className="bg-white">
                          <td className="py-2 px-3 font-mono font-bold text-primary whitespace-nowrap">
                            {ep.method}
                          </td>
                          <td className="py-2 px-3 font-mono text-[#1b1f1c] whitespace-nowrap">
                            {ep.path}
                          </td>
                          <td className="py-2 px-3 text-[#4b5563]">{ep.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 4: System Data Maintenance */}
      {activeTab === 'system' && dataToolsFeat.enabled && (
        <div className="space-y-4 max-w-2xl">
          {!isCloudSession && (
            <>
              {/* Card 1: Seed Demo Data */}
              <Card className="p-6 space-y-4 bg-white border border-[#dde5dc]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#1b1f1c] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-primary" />
                      <span>Seed Wholesale Demo Dataset</span>
                    </h3>
                    <p className="text-xs text-[#6b7280] mt-1">
                      Populate complete wholesale demo data: 24 mobile accessory SKUs, Dubai serialized iPhone IMEI lots, 10+ physical warehouse racks, 6 wholesale dealer accounts, cash loans, payment records, and sales history.
                    </p>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsSeedConfirmOpen(true)}
                  leftIcon={<Sparkles className="w-4 h-4" />}
                >
                  Seed Full Demo Data
                </Button>
              </Card>

              {/* Card 1b: 1,000+ Row Stress Test Dataset */}
              <Card className="p-6 space-y-4 bg-white border border-[#dde5dc]">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#1b1f1c] flex items-center gap-2">
                    <Database className="w-4 h-4 text-primary" />
                    <span>Stress Test Dataset (1,000+ Rows)</span>
                  </h3>
                  <p className="text-xs text-[#6b7280] mt-1">
                    Load 1,380+ reconciled records (120 dealers, 256 products, 360 IMEI phones, 450 bills, payments &amp; loans) including Urdu names, 120-char strings, and multi-crore PKR figures to test speed and overflow.
                  </p>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsStressConfirmOpen(true)}
                  leftIcon={<Database className="w-4 h-4 text-primary" />}
                >
                  Load Stress Test (1,000+ Rows)
                </Button>
              </Card>
            </>
          )}

          {/* Card 2: Reset to Zero State */}
          <Card className="p-6 space-y-4 bg-[#fffaf9] border border-[#fecaca]">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#dc2626] flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-[#dc2626]" />
                <span>Reset Entire Database to Zero (Clean Initial State)</span>
              </h3>
              <p className="text-xs text-[#6b7280] mt-1">
                Wipe all sales invoices, dealer cash loans, counter payments, serialized mobile IMEI units, inventory quantities, custom categories, brands, and catalog products to a completely fresh 0-record slate.
              </p>
            </div>

            <Button
              variant="destructive"
              size="sm"
              onClick={() => setIsZeroConfirmOpen(true)}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Clear Everything to Zero
            </Button>
          </Card>
        </div>
      )}

      {!isCloudSession && (
        <>
          {/* Confirm Seed Demo Dialog */}
          <ConfirmDialog
            isOpen={isSeedConfirmOpen}
            onClose={() => setIsSeedConfirmOpen(false)}
            onConfirm={() => {
              seedDemoData();
              setIsSeedConfirmOpen(false);
            }}
            title="Seed Wholesale Demo Data"
            message="Are you sure you want to seed the wholesale demo dataset? This will populate catalog products, Dubai mobile IMEI lots, dealer cash loans, physical racks, and customer accounts."
            confirmLabel="Seed Demo Data"
            confirmVariant="primary"
          />

          {/* Confirm Stress Test Dataset Dialog */}
          <ConfirmDialog
            isOpen={isStressConfirmOpen}
            onClose={() => setIsStressConfirmOpen(false)}
            onConfirm={() => {
              loadStressTestData();
              setIsStressConfirmOpen(false);
            }}
            title="Load 1,000+ Row Stress Test Data"
            message="This replaces current data with 1,380+ edge-case records (Urdu names, very long names, multi-crore bills, 360 IMEIs, 450 sales) to test pagination, search, and overflow. You can switch back to Demo Data or Zero anytime."
            confirmLabel="Load Stress Test Data"
            confirmVariant="primary"
          />
        </>
      )}

      {/* Developer Attribution Footer */}
      <div className="pt-2">
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6b7280]">
          <span className="font-semibold text-[#1b1f1c]">{PRODUCT_BRAND.fullName}</span>
          <span>
            Developed by <strong className="text-primary">{PRODUCT_BRAND.developer}</strong>
          </span>
        </div>
      </div>

      {/* Confirm Reset to Zero Dialog */}
      <ConfirmDialog
        isOpen={isZeroConfirmOpen}
        onClose={() => setIsZeroConfirmOpen(false)}
        onConfirm={() => {
          resetDataToZero();
          setIsZeroConfirmOpen(false);
        }}
        title="Reset Database to Zero"
        message="Are you sure you want to clear all data to zero? All transactions, sales invoices, cash loans, IMEI records, stock counts, and custom dealer records will be deleted."
        confirmLabel="Yes, Clear Everything to Zero"
        confirmVariant="destructive"
      />
    </div>
  );
};
