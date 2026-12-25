import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { ShieldCheck } from '../icons';
import { useApp } from '../../context/AppContext';
import { User } from '../../types';
import {
  HARDCODED_BRANCH_STAFF_PERMISSIONS,
  HARDCODED_BRANCH_STAFF_ROLE,
  MAX_STAFF_PER_BRANCH,
  OWNER_PORTAL_CONFIG,
} from '../../config/ownerPortal';

export interface AddEditEmployeeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  employee?: User | null;
}

export const AddEditEmployeeDrawer: React.FC<AddEditEmployeeDrawerProps> = ({
  isOpen,
  onClose,
  employee,
}) => {
  const {
    users = [],
    shopInvitations = [],
    addEmployee,
    updateEmployee,
    inviteEmployee,
    isCloudSession,
  } = useApp();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  const staffSlotsUsed = users.length + (isCloudSession ? shopInvitations.length : 0);
  const isStaffLimitReached =
    !employee &&
    (!OWNER_PORTAL_CONFIG.allowStaffCreation || staffSlotsUsed >= MAX_STAFF_PER_BRANCH);

  useEffect(() => {
    if (employee) {
      setName(employee.name);
      setUsername(employee.username);
      setEmail(employee.email);
      setPhone(employee.phone);
      setInitialPassword('');
      setStatus(employee.status);
    } else {
      setName('');
      setUsername('');
      setEmail('');
      setPhone('');
      setInitialPassword('');
      setStatus('active');
    }
    setErrors({});
  }, [employee, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (isStaffLimitReached) {
      errs.email = `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Remove existing branch staff before adding a new account.`;
    }
    if (!name.trim()) errs.name = 'Full name is required.';
    if (isCloudSession && !employee) {
      if (!email.trim() || !email.includes('@')) {
        errs.email = 'Valid email address is required for staff account or invite.';
      }
      if (initialPassword && initialPassword.length < 8) {
        errs.password = 'Initial password must be at least 8 characters (or leave blank to send invite).';
      }
    } else if (isCloudSession && employee && initialPassword) {
      if (initialPassword.length < 8) {
        errs.password = 'New password must be at least 8 characters.';
      }
    } else if (!phone.trim()) {
      errs.phone = 'Phone number is required.';
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsLoading(true);
    const initials =
      name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase() || 'BS';

    // Role and operational permissions are strictly hardcoded for branch staff
    const lockedRole = HARDCODED_BRANCH_STAFF_ROLE;
    const lockedOverrides = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };

    try {
      if (employee) {
        updateEmployee(employee.id, {
          name,
          username: username || name.toLowerCase().replace(/\s+/g, '.'),
          email: email || `${name.toLowerCase().replace(/\s+/g, '.')}@afridicomm.com`,
          phone,
          role: lockedRole,
          status,
          avatarInitials: initials,
          permissionOverrides: lockedOverrides,
          ...(initialPassword.trim() ? { password: initialPassword.trim() } : {}),
        });
      } else if (isCloudSession) {
        const res = await inviteEmployee({
          email: email.trim(),
          name: name.trim(),
          username: username.trim() || undefined,
          phone: phone.trim(),
          password: initialPassword || undefined,
          role: lockedRole,
          permissionOverrides: lockedOverrides,
        });
        if (!res.success) {
          setErrors({ email: res.error || 'Unable to add staff member.' });
          setIsLoading(false);
          return;
        }
      } else {
        addEmployee({
          name,
          username: username || name.toLowerCase().replace(/\s+/g, '.'),
          email: email || `${name.toLowerCase().replace(/\s+/g, '.')}@afridicomm.com`,
          phone,
          role: lockedRole,
          status,
          avatarInitials: initials,
          permissionOverrides: lockedOverrides,
        });
      }
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={
        employee
          ? `Edit Employee: ${employee.name}`
          : isCloudSession
          ? 'Add or Invite Shop Staff'
          : 'Add New Store Employee'
      }
      subtitle={
        isCloudSession && !employee
          ? 'Set an initial password for immediate login, or leave blank to invite by email'
          : 'Configure profile, role level and individual operational permissions'
      }
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            isLoading={isLoading}
            disabled={isStaffLimitReached}
          >
            {employee
              ? 'Save Staff Account'
              : isCloudSession
              ? initialPassword
                ? 'Create Staff Account'
                : 'Send Email Invite'
              : 'Create Staff Account'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Full Name"
          requiredIndicator
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
          }}
          placeholder="e.g. Asad Mehmood"
          error={errors.name}
        />

        <Input
          label="Email Address"
          type="email"
          requiredIndicator={isCloudSession && !employee}
          value={email}
          disabled={Boolean(employee && isCloudSession)}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
          }}
          placeholder="e.g. bilal.staff@yourshop.com"
          error={errors.email}
        />

        {isCloudSession && !employee && (
          <Input
            label="Initial Login Password (Optional · Min 8 Characters)"
            type="password"
            value={initialPassword}
            onChange={(e) => {
              setInitialPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
            }}
            placeholder="Set password for instant login, or leave blank to invite"
            error={errors.password}
            autoComplete="new-password"
          />
        )}

        {isCloudSession && employee && (
          <Input
            label="Reset Staff Password (Optional · Min 8 Characters)"
            type="password"
            value={initialPassword}
            onChange={(e) => {
              setInitialPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
            }}
            placeholder="Enter new password to reset, or leave blank to keep unchanged"
            error={errors.password}
            autoComplete="new-password"
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Phone Number"
            requiredIndicator={!isCloudSession}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
            }}
            placeholder="0300-1234567"
            error={errors.phone}
          />
          <Input
            label="Username / ID"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. asad.sales"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="System Role (Hardcoded)"
            value="Branch Staff (Sales Worker)"
            disabled
          />

          <Select
            label="Account Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as any)}
          >
            <option value="active">Active (Can log in)</option>
            <option value="inactive">Inactive (Access revoked)</option>
          </Select>
        </div>

        {/* Hardcoded Branch Staff Policy & Financial Restrictions */}
        <div className="p-4 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[#1b1f1c]">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <span>Hardcoded Branch Staff Access (Max {MAX_STAFF_PER_BRANCH} / Branch)</span>
          </div>
          <p className="text-[#4b5563]">
            <strong>Allowed:</strong> POS billing &amp; receipts, collect customer payments, daily opening &amp; closing register, log branch expenses, manage customers, add/restock/move stock &amp; scan mobile IMEI lots.
          </p>
          <p className="text-[#dc2626] font-semibold">
            Blocked: Profit &amp; COGS, purchase cost, total branch revenue, sales analytics charts, financial reports, owner cash drawings, audit log, settings, and delete/reverse actions.
          </p>
        </div>
      </form>
    </Drawer>
  );
};
