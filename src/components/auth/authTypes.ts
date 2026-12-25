export type AuthMode =
  | 'signin'
  | 'book_demo'
  | 'super_admin_setup'
  | 'super_admin_replace'
  | 'forgot_email'
  | 'forgot_otp'
  | 'forgot_reset';

export type DemoRoleId = 'owner' | 'manager' | 'sales';

export const DEMO_WHATSAPP_NUMBER = '03149784156';
export const DEMO_WHATSAPP_INTL = '923149784156';

export const DEMO_ROLES: Array<{
  role: DemoRoleId;
  label: string;
  email: string;
  password: string;
}> = [
  { role: 'owner', label: 'Owner', email: 'hamza@wholesale.com', password: 'admin123' },
  { role: 'manager', label: 'Manager', email: 'tariq@wholesale.com', password: 'manager123' },
  { role: 'sales', label: 'Sales', email: 'bilal@wholesale.com', password: 'sales123' },
];
