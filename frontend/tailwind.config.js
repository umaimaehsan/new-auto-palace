/** Generated from the Stitch design tokens (DESIGN.md + dashboard code.html). */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: { extend: {
  "colors": {
    "panel": "rgb(var(--panel) / <alpha-value>)",
    "subtle": "rgb(var(--subtle) / <alpha-value>)",
    "field": "rgb(var(--field) / <alpha-value>)",
    "ink-2": "rgb(var(--ink-2) / <alpha-value>)",
    "faint": "rgb(var(--faint) / <alpha-value>)",
    "ok-bg": "rgb(var(--ok-bg) / <alpha-value>)",
    "ok-line": "rgb(var(--ok-line) / <alpha-value>)",
    "ok-fg": "rgb(var(--ok-fg) / <alpha-value>)",
    "warn-bg": "rgb(var(--warn-bg) / <alpha-value>)",
    "warn-line": "rgb(var(--warn-line) / <alpha-value>)",
    "warn-fg": "rgb(var(--warn-fg) / <alpha-value>)",
    "bad-bg": "rgb(var(--bad-bg) / <alpha-value>)",
    "bad-line": "rgb(var(--bad-line) / <alpha-value>)",
    "bad-fg": "rgb(var(--bad-fg) / <alpha-value>)",
    "info-bg": "rgb(var(--info-bg) / <alpha-value>)",
    "info-line": "rgb(var(--info-line) / <alpha-value>)",
    "info-fg": "rgb(var(--info-fg) / <alpha-value>)",
    "accent": "#5B8CFF",
    "orange": { "50": "#EDF3FF", "200": "#C7D8FF", "500": "#1F5EFF", "600": "#1747C7", "700": "#12389E" },
    "on-tertiary-fixed": "#002113",
    "primary-container": "#1F5EFF",
    "on-secondary-fixed": "#101c2e",
    "surface-dim": "#cbdbf5",
    "outline-variant": "#c3c6d7",
    "on-surface": "#0b1c30",
    "on-primary-fixed-variant": "#003ea8",
    "surface-container": "#e5eeff",
    "on-surface-variant": "#434655",
    "on-primary": "#ffffff",
    "tertiary-container": "#007d55",
    "error": "#ba1a1a",
    "inverse-primary": "#b4c5ff",
    "surface-container-high": "#dce9ff",
    "surface": "#f8f9ff",
    "surface-variant": "#d3e4fe",
    "primary": "#1747C7",
    "tertiary-fixed-dim": "#4edea3",
    "tertiary-fixed": "#6ffbbe",
    "on-tertiary-fixed-variant": "#005236",
    "error-container": "#ffdad6",
    "on-secondary": "#ffffff",
    "tertiary": "#006242",
    "on-error-container": "#93000a",
    "on-primary-fixed": "#00174b",
    "surface-container-lowest": "#ffffff",
    "surface-container-low": "#eff4ff",
    "outline": "#737686",
    "surface-bright": "#f8f9ff",
    "on-secondary-container": "#586379",
    "secondary-container": "#d5e0fa",
    "secondary": "#545f74",
    "on-tertiary": "#ffffff",
    "secondary-fixed": "#d8e3fd",
    "primary-fixed": "#dbe1ff",
    "primary-fixed-dim": "#b4c5ff",
    "secondary-fixed-dim": "#bcc7e0",
    "on-secondary-fixed-variant": "#3c475c",
    "surface-container-highest": "#d3e4fe",
    "inverse-on-surface": "#eaf1ff",
    "inverse-surface": "#213145",
    "on-tertiary-container": "#bdffdb",
    "on-background": "#0b1c30",
    "surface-tint": "#0053db",
    "on-error": "#ffffff",
    "on-primary-container": "#eeefff",
    "background": "#f8f9ff",
    "chrome": "#05080F",
    "chrome-active": "#131C2E",
    "chrome-text": "#A9BBDC",
    "canvas": "rgb(var(--canvas) / <alpha-value>)",
    "line": "rgb(var(--line) / <alpha-value>)",
    "line-soft": "rgb(var(--line-soft) / <alpha-value>)",
    "ink": "rgb(var(--ink) / <alpha-value>)",
    "muted": "rgb(var(--muted) / <alpha-value>)",
    "success": "#10B981",
    "warning": "#F5A524",
    "danger": "#EF4444"
  },
  "borderRadius": {
    "DEFAULT": "0.625rem",
    "sm": "0.25rem",
    "md": "0.625rem",
    "lg": "0.875rem",
    "xl": "1rem",
    "2xl": "1.5rem",
    "full": "9999px"
  },
  "spacing": {
    "margin": "1rem",
    "space-lg": "1.25rem",
    "margin-desktop": "2rem",
    "space-xs": "0.25rem",
    "gutter": "1.25rem",
    "gutter-desktop": "1.5rem",
    "space-xl": "1.75rem",
    "margin-tablet": "1.5rem",
    "space-md": "1rem",
    "space-sm": "0.5rem"
  },
  "fontFamily": {
    "label-lg": [
      "Manrope"
    ],
    "headline-xl-mobile": [
      "Manrope"
    ],
    "headline-xl": [
      "Manrope"
    ],
    "body-md": [
      "Manrope"
    ],
    "headline-lg-mobile": [
      "Manrope"
    ],
    "headline-md": [
      "Manrope"
    ],
    "body-sm": [
      "Manrope"
    ],
    "numeric-data": [
      "Manrope"
    ],
    "body-lg": [
      "Manrope"
    ],
    "label-sm": [
      "Manrope"
    ],
    "headline-sm": [
      "Manrope"
    ],
    "headline-lg": [
      "Manrope"
    ],
    "label-md": [
      "Manrope"
    ]
  },
  "fontSize": {
    "label-lg": [
      "15px",
      {
        "lineHeight": "22px",
        "fontWeight": "600"
      }
    ],
    "headline-xl-mobile": [
      "28px",
      {
        "lineHeight": "36px",
        "letterSpacing": "-0.02em",
        "fontWeight": "700"
      }
    ],
    "headline-xl": [
      "36px",
      {
        "lineHeight": "44px",
        "letterSpacing": "-0.025em",
        "fontWeight": "700"
      }
    ],
    "body-md": [
      "15px",
      {
        "lineHeight": "22px",
        "fontWeight": "400"
      }
    ],
    "headline-lg-mobile": [
      "22px",
      {
        "lineHeight": "28px",
        "letterSpacing": "-0.015em",
        "fontWeight": "600"
      }
    ],
    "headline-md": [
      "20px",
      {
        "lineHeight": "28px",
        "letterSpacing": "-0.015em",
        "fontWeight": "600"
      }
    ],
    "body-sm": [
      "14px",
      {
        "lineHeight": "20px",
        "fontWeight": "400"
      }
    ],
    "numeric-data": [
      "14px",
      {
        "lineHeight": "20px",
        "fontWeight": "500"
      }
    ],
    "body-lg": [
      "16px",
      {
        "lineHeight": "24px",
        "fontWeight": "400"
      }
    ],
    "label-sm": [
      "12px",
      {
        "lineHeight": "16px",
        "letterSpacing": "0",
        "fontWeight": "600"
      }
    ],
    "headline-sm": [
      "16px",
      {
        "lineHeight": "24px",
        "letterSpacing": "-0.01em",
        "fontWeight": "600"
      }
    ],
    "headline-lg": [
      "30px",
      {
        "lineHeight": "36px",
        "letterSpacing": "-0.02em",
        "fontWeight": "600"
      }
    ],
    "label-md": [
      "13px",
      {
        "lineHeight": "18px",
        "letterSpacing": "0.01em",
        "fontWeight": "500"
      }
    ]
  },
  "maxWidth": {
    "canvas": "1600px"
  },
  "boxShadow": {
    "card": "0 1px 3px 0 rgba(15,23,42,0.04), 0 1px 2px -1px rgba(15,23,42,0.04)",
    "hover": "0 4px 6px -1px rgba(15,23,42,0.07), 0 2px 4px -2px rgba(15,23,42,0.05)",
    "modal": "0 20px 25px -5px rgba(15,23,42,0.1), 0 8px 10px -6px rgba(15,23,42,0.06)"
  }
} },
  plugins: [],
};
