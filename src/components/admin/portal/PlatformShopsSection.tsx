import React from 'react';
import {
  Edit3,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from '../../icons';
import { Badge, Button, Input, PageHeader, PageSection } from '../../ui';
import { ResponsiveTable, type ResponsiveTableColumn } from '../../shared/ResponsiveTable';
import { type PlatformShopFeatureItem } from '../../../lib/apiAdapter';
import { MAX_STAFF_PER_BRANCH, OWNER_PORTAL_CONFIG } from '../../../config/ownerPortal';
import { ShopAvatar, formatPkr } from './adminPortalUtils';

interface PlatformShopsSectionProps {
  shops: PlatformShopFeatureItem[];
  filteredShops: PlatformShopFeatureItem[];
  loading: boolean;
  canManageBranches: boolean;
  shopSearch: string;
  onShopSearchChange: (val: string) => void;
  shopStatusFilter: 'all' | 'active' | 'suspended';
  onShopStatusFilterChange: (val: 'all' | 'active' | 'suspended') => void;
  openingPosShopId: string | null;
  onRefresh: () => void;
  onCreateShop: () => void;
  onEditShop: (shopId: string, tab: 'profile' | 'owner' | 'modules' | 'credit') => void;
  onOpenShopPos: (shop: {
    shopId: string;
    shopName: string;
    slug?: string;
    currency?: string;
  }) => void;
  onRequestToggleStatus: (shop: PlatformShopFeatureItem) => void;
  onRequestDeleteBranch: (shop: PlatformShopFeatureItem) => void;
}

export const PlatformShopsSection: React.FC<PlatformShopsSectionProps> = ({
  shops,
  filteredShops,
  loading,
  canManageBranches,
  shopSearch,
  onShopSearchChange,
  shopStatusFilter,
  onShopStatusFilterChange,
  openingPosShopId,
  onRefresh,
  onCreateShop,
  onEditShop,
  onOpenShopPos,
  onRequestToggleStatus,
  onRequestDeleteBranch,
}) => {
  const directoryColumns: ResponsiveTableColumn<PlatformShopFeatureItem>[] = [
    {
      key: 'branch',
      header: 'Branch',
      render: (branch) => (
        <div className="flex items-center gap-3 min-w-0">
          <ShopAvatar name={branch.shopName} logoUrl={branch.logoUrl} />
          <div className="min-w-0">
            <div className="font-bold text-[#1b1f1c] truncate">{branch.shopName}</div>
            <div className="text-[11px] text-[#6b7280] truncate">
              {branch.address || branch.slug} {branch.phone ? `· ${branch.phone}` : ''}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'staff',
      header: `Branch Staff (Max ${MAX_STAFF_PER_BRANCH})`,
      render: (branch) => {
        const assigned = branch.owners && branch.owners.length > 0 ? branch.owners[0] : null;
        return assigned ? (
          <button
            type="button"
            onClick={() => onEditShop(branch.shopId, 'owner')}
            className="text-left min-w-0 group cursor-pointer"
            title="Manage branch staff account"
          >
            <div className="font-semibold text-[#1b1f1c] group-hover:text-primary truncate">
              {assigned.name}
            </div>
            <div className="text-[11px] text-[#6b7280] truncate">{assigned.email}</div>
          </button>
        ) : OWNER_PORTAL_CONFIG.allowStaffCreation ? (
          <Button
            size="xs"
            variant="outline"
            leftIcon={<UserPlus className="w-3 h-3" />}
            onClick={() => onEditShop(branch.shopId, 'owner')}
          >
            Add Staff (0/{MAX_STAFF_PER_BRANCH})
          </Button>
        ) : (
          <span className="text-xs text-[#6b7280]">Unassigned</span>
        );
      },
    },
    {
      key: 'monthSales',
      header: 'This Month Sales',
      align: 'right',
      render: (branch) => (
        <div className="font-mono tabular-nums">
          <div className="font-bold text-[#1b1f1c]">{formatPkr(branch.thisMonthSales || 0)}</div>
          <div className="text-[11px] text-[#6b7280]">{branch.thisMonthInvoices || 0} bills</div>
        </div>
      ),
    },
    {
      key: 'monthCash',
      header: 'Cash Collected',
      align: 'right',
      render: (branch) => (
        <div className="font-mono tabular-nums">
          <div className="font-semibold text-primary">
            {formatPkr(branch.thisMonthCashCollected || 0)}
          </div>
          <div className="text-[11px] text-[#6b7280]">
            Exp: {formatPkr(branch.thisMonthExpenses || 0)}
          </div>
        </div>
      ),
    },
    {
      key: 'allTime',
      header: 'All-Time Sales',
      align: 'right',
      render: (branch) => (
        <span className="font-mono font-semibold text-[#4b5563] tabular-nums">
          {formatPkr(branch.allTimeSales || 0)}
        </span>
      ),
    },
    {
      key: 'features',
      header: 'Features',
      align: 'center',
      render: (branch) => (
        <button
          type="button"
          onClick={() => onEditShop(branch.shopId, 'modules')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f2f5ef] border border-[#dde5dc] text-xs font-semibold text-[#1b1f1c] hover:bg-primary-light hover:text-primary transition-colors cursor-pointer"
          title="Turn branch modules and features on or off"
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span>
            {branch.summary.enabled}/{branch.summary.total}
          </span>
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (branch) => (
        <Badge variant={branch.status !== 'suspended' ? 'success' : 'danger'}>
          {branch.status !== 'suspended' ? 'Active' : 'Suspended'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (branch) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            size="xs"
            variant="outline"
            leftIcon={<Edit3 className="w-3 h-3" />}
            onClick={() => onEditShop(branch.shopId, 'profile')}
          >
            Edit
          </Button>
          <Button
            size="xs"
            variant="secondary"
            disabled={openingPosShopId === branch.shopId}
            leftIcon={<ExternalLink className="w-3 h-3" />}
            onClick={() => onOpenShopPos(branch)}
          >
            {openingPosShopId === branch.shopId ? '...' : 'Open POS'}
          </Button>
          {canManageBranches && (
            <>
              <Button
                size="xs"
                variant={branch.status !== 'suspended' ? 'ghost' : 'primary'}
                onClick={() => onRequestToggleStatus(branch)}
                title={branch.status !== 'suspended' ? 'Suspend branch' : 'Reactivate branch'}
              >
                {branch.status !== 'suspended' ? (
                  <PauseCircle className="w-3.5 h-3.5 text-[#d97706]" />
                ) : (
                  <PlayCircle className="w-3.5 h-3.5" />
                )}
              </Button>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => onRequestDeleteBranch(branch)}
                title="Delete branch permanently"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#dc2626]" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={`Branches (${shops.length})`}
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={onRefresh}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            >
              Refresh
            </Button>
            {canManageBranches && (
              <Button
                size="sm"
                variant="primary"
                onClick={onCreateShop}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Create Branch
              </Button>
            )}
          </>
        }
      />

      <PageSection
        title="All Branches"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="text"
              inputSize="sm"
              variant="filled"
              leftIcon={<Search className="w-3.5 h-3.5 text-[#6b7280]" />}
              value={shopSearch}
              onChange={(e) => onShopSearchChange(e.target.value)}
              placeholder="Search branch, staff, phone..."
              containerClassName="w-48 sm:w-60"
            />
            <select
              value={shopStatusFilter}
              onChange={(e) =>
                onShopStatusFilterChange(e.target.value as 'all' | 'active' | 'suspended')
              }
              className="h-8 px-2.5 rounded-lg border border-[#dde5dc] bg-white text-xs font-semibold text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="suspended">Suspended Only</option>
            </select>
          </div>
        }
      >
        <ResponsiveTable<PlatformShopFeatureItem>
          data={filteredShops}
          columns={directoryColumns}
          keyExtractor={(row) => row.shopId}
          emptyMessage="No branches match your current filter."
        />
      </PageSection>
    </>
  );
};
