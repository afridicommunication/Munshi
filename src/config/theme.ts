/**
 * Munshi - Wholesale ERP & Ledger OS - Central Theme Configuration
 * 
 * Manage and customize the entire application color palette and styling tokens from this single file.
 * Any adjustments here and in `src/index.css` (@theme) automatically propagate across
 * all components, pages, buttons, badges, tables, and navigation elements.
 */

export const themeConfig = {
  // Primary Brand Palette (Vibrant Emerald / Teal - exactly matching the Auth page)
  primary: {
    DEFAULT: '#20a386',
    hover: '#1b8f75',
    dark: '#126854',
    light: '#e8f7f3',
    subtle: '#f0fdf9',
    border: '#99e2d0',
    ring: 'rgba(32, 163, 134, 0.25)',
  },

  // Alias brand to primary for universal consistency
  brand: {
    DEFAULT: '#20a386',
    hover: '#1b8f75',
    dark: '#126854',
    light: '#e8f7f3',
    subtle: '#f0fdf9',
    border: '#99e2d0',
    ring: 'rgba(32, 163, 134, 0.25)',
  },

  // Operational / Accent palette
  forest: {
    DEFAULT: '#20a386',
    hover: '#1b8f75',
    soft: '#e8f7f3',
    border: '#99e2d0',
  },

  // Amber / Golden Accent (Financial summaries, pending alerts)
  accent: {
    DEFAULT: '#c79b2d',
    hover: '#ad8522',
    soft: '#fff8e5',
    border: '#fde68a',
  },

  // Surfaces & Backgrounds
  surface: {
    ground: '#f7f8f4',
    card: '#ffffff',
    muted: '#f3f4f6',
    hover: '#ebedf0',
    active: '#e5e7eb',
  },

  // Typography & Text (Inks)
  ink: {
    primary: '#1b1f1c',
    secondary: '#4b5563',
    muted: '#6b7280',
    faint: '#9ca3af',
    inverse: '#ffffff',
  },

  // Borders & Dividers
  border: {
    subtle: '#e5e7eb',
    default: '#d1d5db',
    focus: '#20a386',
  },

  // Official WhatsApp Brand Colors
  whatsapp: {
    DEFAULT: '#25D366',
    hover: '#20ba5a',
    dark: '#128C7E',
    light: '#f0fdf4',
    border: '#86efac',
  },

  // Semantic Status Tones
  status: {
    success: {
      DEFAULT: '#16a34a',
      soft: '#dcfce7',
      border: '#bbf7d0',
    },
    warning: {
      DEFAULT: '#d97706',
      soft: '#fef3c7',
      border: '#fde68a',
    },
    danger: {
      DEFAULT: '#dc2626',
      soft: '#fee2e2',
      border: '#fecaca',
    },
    info: {
      DEFAULT: '#2563eb',
      soft: '#dbeafe',
      border: '#bfdbfe',
    },
  },

  // Typography Fonts
  fonts: {
    heading: "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    body: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
} as const;

export type ThemeConfig = typeof themeConfig;
