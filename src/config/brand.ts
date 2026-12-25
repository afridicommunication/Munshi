/**
 * Platform & Client Brand Identity Configuration
 * - PRODUCT_BRAND: Software identity shown on Login, Book a Demo, and attribution footers (Munshi / Khubaib Shah)
 * - BRAND_CONFIG: Dynamic dashboard identity shown inside Owner Dashboard, Branch fallback, and Invoices (Afridi Communication)
 */

export const PRODUCT_BRAND = {
  name: 'Munshi',
  fullName: 'Munshi - Wholesale ERP & Ledger OS',
  tagline: 'Wholesale ERP & Ledger OS',
  developer: 'Khubaib Shah',
  developedByText: 'Developed by Khubaib Shah',
  poweredByText: 'Powered by Khubaib Shah',
  logoWhiteBg: 'https://res.cloudinary.com/dvyhnxnpq/image/upload/v1792727315/1_qphb6e.webp',
  logoPrimaryBg: 'https://res.cloudinary.com/dvyhnxnpq/image/upload/v1792727315/2_zo64rb.webp',
} as const;

export const BRAND_CONFIG = {
  name: 'Afridi Communication',
  fullName: 'Afridi Communication - Wholesale ERP & Ledger OS',
  tagline: 'Wholesale ERP & Ledger OS',
  subTagline: 'Owner & Branch OS',
  // Variant 1: White background (for use on dark surfaces / deep primary backgrounds)
  logoWhiteBg: 'https://res.cloudinary.com/dvyhnxnpq/image/upload/v1792727315/1_qphb6e.webp',
  // Variant 2: Primary color background (for use on light/white surfaces)
  logoPrimaryBg: 'https://res.cloudinary.com/dvyhnxnpq/image/upload/v1792727315/2_zo64rb.webp',
};
