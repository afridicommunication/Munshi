import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { PlusCircle, ShieldCheck, Edit2, Mail, User as UserIcon } from '../components/icons';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { StatusBadge } from '../components/shared/StatusBadge';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { AddEditEmployeeDrawer } from '../components/drawers/AddEditEmployeeDrawer';
import { User } from '../types';
import { MAX_STAFF_PER_BRANCH, OWNER_PORTAL_CONFIG } from '../config/ownerPortal';

export const EmployeesPage: React.FC = () => {
  const { users = [], currentUser, isCloudSession, shopInvitations, revokeShopInvitation, deleteEmployee } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<User | null>(null);

  const staffSlotsUsed = users.length + (isCloudSession ? shopInvitations.length : 0);
  const isStaffLimitReached = staffSlotsUsed >= MAX_STAFF_PER_BRANCH;
  const canCreateStaff = OWNER_PORTAL_CONFIG.allowStaffCreation && !isStaffLimitReached;

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.phone && u.phone.includes(searchQuery));
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, roleFilter]);

  const columns: Column<User>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Employee',
        sortable: true,
        render: (u) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
              <UserIcon className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-xs text-[#1b1f1c]">{u.name}</div>
              <div className="text-[10px] text-[#6b7280]">{u.email}</div>
            </div>
          </div>
        ),
      },
      {
        key: 'username',
        header: 'Login',
        sortable: true,
        render: (u) => <span className="font-mono text-xs text-[#1b1f1c]">@{u.username}</span>,
      },
      {
        key: 'role',
        header: 'Role',
        sortable: true,
        render: (u) => (
          <span className="text-xs font-semibold text-primary capitalize">
            {u.role.replace('_', ' ')}
          </span>
        ),
      },
      {
        key: 'phone',
        header: 'Phone',
        sortable: true,
        render: (u) => <span className="text-xs font-mono text-[#6b7280]">{u.phone || '—'}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        sortable: true,
        render: (u) => <StatusBadge status={u.status} />,
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        sortable: false,
        render: (u) => (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setUserToEdit(u);
                setIsAddOpen(true);
              }}
              title="Edit"
              aria-label="Edit employee"
            >
              <Edit2 className="w-4 h-4 text-[#1b1f1c]" />
            </Button>
            {OWNER_PORTAL_CONFIG.allowStaffCreation &&
              currentUser.role === 'owner' &&
              u.id !== currentUser.id && (
                <ConfirmDeleteButton
                  ariaLabel={`Remove ${u.name}`}
                  onConfirm={() => {
                    deleteEmployee(u.id);
                  }}
                />
              )}
          </div>
        ),
      },
    ],
    []
  );

  const { visibleColumns, columnControl } = useTableColumns('employees', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Branch Staff"
        actions={
          currentUser.role === 'owner' && (
            <div className="flex items-center gap-2.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  isStaffLimitReached
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-primary-light text-primary border-primary-border'
                }`}
              >
                Staff Slot: {staffSlotsUsed} / {MAX_STAFF_PER_BRANCH}
              </span>
              {canCreateStaff && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setUserToEdit(null);
                    setIsAddOpen(true);
                  }}
                  leftIcon={<PlusCircle className="w-4 h-4" />}
                >
                  {isCloudSession ? 'Add Branch Staff' : 'Add Staff'}
                </Button>
              )}
            </div>
          )
        }
      />

      <div className="p-3.5 rounded-xl bg-[#f7f9f5] border border-[#dde5dc] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#1b1f1c]">
          <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
          <span>
            <strong>Hardcoded Branch Staff Policy:</strong> Strictly{' '}
            <strong>{MAX_STAFF_PER_BRANCH} staff account per branch</strong>. Staff can bill
            sales, collect cash, run daily opening/closing, log expenses, and add/move stock —
            financial totals, profit, and cost prices stay hidden.
          </span>
        </div>
        {isStaffLimitReached && OWNER_PORTAL_CONFIG.allowStaffCreation && (
          <span className="text-[11px] font-semibold text-amber-800 whitespace-nowrap">
            Remove existing staff to assign a replacement
          </span>
        )}
      </div>

      <FilterBar
        searchPlaceholder="Search name, username, phone..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'role',
            label: 'Roles',
            value: roleFilter,
            options: [
              { label: 'All Roles', value: 'all' },
              { label: 'Owner', value: 'owner' },
              { label: 'Manager', value: 'manager' },
              { label: 'Sales Worker', value: 'sales_worker' },
            ],
            onChange: setRoleFilter,
          },
        ]}
        columnControl={columnControl}
        totalCount={filteredUsers.length}
      />

      <DataTable
        columns={visibleColumns}
        data={filteredUsers}
        keyExtractor={(u) => u.id}
        emptyTitle="No employees found"
      />

      {isCloudSession && shopInvitations.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1b1f1c] flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              <span>Pending Staff Invitations ({shopInvitations.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-[#dde5dc]">
            {shopInvitations.map((inv) => (
              <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1b1f1c] truncate">{inv.email}</div>
                  <div className="text-[11px] text-[#6b7280] capitalize">
                    {inv.name} · Role: {inv.role.replace('_', ' ')}
                  </div>
                </div>
                {currentUser.role === 'owner' && (
                  <ConfirmDeleteButton
                    ariaLabel={`Revoke invitation for ${inv.email}`}
                    label="Revoke"
                    onConfirm={() => revokeShopInvitation(inv.id)}
                  />
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <AddEditEmployeeDrawer
        isOpen={isAddOpen}
        onClose={() => {
          setIsAddOpen(false);
          setUserToEdit(null);
        }}
        employee={userToEdit}
      />
    </div>
  );
};

export const RolesPermissionsPage: React.FC = () => {
  return (
    <div className="space-y-5">
      <PageHeader title="Roles & Permissions" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-3 border-t-4 border-primary">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-[#1b1f1c]">Owner</h3>
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <ul className="text-xs space-y-1.5 text-[#1b1f1c] list-disc list-inside">
            <li>Create &amp; cancel bills</li>
            <li>Override credit limits</li>
            <li>View cost &amp; profit margins</li>
            <li>Manage employees &amp; audit log</li>
            <li>Stock movement &amp; adjustments</li>
          </ul>
        </Card>

        <Card className="p-5 space-y-3 border-t-4 border-[#3b82f6]">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-[#1b1f1c]">Manager</h3>
            <ShieldCheck className="w-5 h-5 text-[#3b82f6]" />
          </div>
          <ul className="text-xs space-y-1.5 text-[#1b1f1c] list-disc list-inside">
            <li>Approve credit overrides</li>
            <li>Cancel bills</li>
            <li>Adjust stock counts</li>
            <li>View reports &amp; dues</li>
            <li>Move stock between racks</li>
          </ul>
        </Card>

        <Card className="p-5 space-y-3 border-t-4 border-[#eab308]">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-[#1b1f1c]">Branch Staff (Hardcoded · Max 1)</h3>
            <ShieldCheck className="w-5 h-5 text-[#eab308]" />
          </div>
          <ul className="text-xs space-y-1.5 text-[#1b1f1c] list-disc list-inside">
            <li>POS billing &amp; invoice printing</li>
            <li>Collect customer payments</li>
            <li>Daily opening &amp; closing register</li>
            <li>Log branch expenses</li>
            <li>Add, restock &amp; move inventory / IMEIs</li>
            <li className="text-[#dc2626] font-semibold">Profit, COGS &amp; purchase cost hidden</li>
            <li className="text-[#dc2626] font-semibold">Total revenue, analytics, reports &amp; deletions blocked</li>
          </ul>
        </Card>
      </div>
    </div>
  );
};
