import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "var(--color-primary, #2563EB)",
          hover: "var(--color-primary-hover, #1D4ED8)",
        },
        secondary: "#1E293B",
        surface: {
          DEFAULT: "#F8FAFC",
          card: "#FFFFFF",
        },
        success: "#10B981",
        warning: "#F59E0B",
        danger: "#EF4444",
        dark: {
          bg: "#0F172A",
          surface: "#1E293B",
        },
        // Vibrant gradient colors
        gradient: {
          indigo: "#4F46E5",
          purple: "#7C3AED",
          pink: "#EC4899",
          orange: "#F97316",
          emerald: "#10B981",
          cyan: "#06B6D4",
          rose: "#F43F5E",
        },
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: "12px",
        sm: "14px",
        base: "16px",
        lg: "18px",
        xl: "20px",
        "2xl": "24px",
        "3xl": "32px",
        "4xl": "40px",
        "5xl": "48px",
        "6xl": "64px",
      },
      spacing: {
        1: "4px",
        2: "8px",
        3: "12px",
        4: "16px",
        6: "24px",
        8: "32px",
        10: "40px",
        12: "48px",
        16: "64px",
        20: "80px",
        24: "96px",
      },
      borderRadius: {
        card: "20px",
      },
      boxShadow: {
        xs: "0 2px 12px -3px rgba(15, 23, 42, 0.08), 0 1px 4px -1px rgba(15, 23, 42, 0.04)",
        sm: "0 2px 12px -3px rgba(15, 23, 42, 0.08), 0 1px 4px -1px rgba(15, 23, 42, 0.04)",
        premium:
          "0 2px 12px -3px rgba(15, 23, 42, 0.08), 0 1px 4px -1px rgba(15, 23, 42, 0.04)",
        "premium-hover":
          "0 4px 16px -3px rgba(15, 23, 42, 0.12), 0 2px 6px -1px rgba(15, 23, 42, 0.06)",
      },
      transitionDuration: {
        150: "150ms",
        250: "250ms",
      },
      backgroundImage: {
        "gradient-vibrant": "linear-gradient(135deg, #4F46E5 0%, #7C3AED 25%, #EC4899 50%, #F97316 75%, #10B981 100%)",
        "gradient-navbar": "linear-gradient(90deg, #2563EB 0%, #4F46E5 50%, #7C3AED 100%)",
        "gradient-sidebar": "linear-gradient(180deg, #4F46E5 0%, #7C3AED 100%)",
        "gradient-card-purple": "linear-gradient(135deg, #7C3AED 0%, #EC4899 100%)",
        "gradient-card-orange": "linear-gradient(135deg, #F97316 0%, #FB923C 100%)",
        "gradient-card-emerald": "linear-gradient(135deg, #10B981 0%, #34D399 100%)",
        "gradient-card-cyan": "linear-gradient(135deg, #06B6D4 0%, #22D3EE 100%)",
      },
    },
  },
  plugins: [],
};

export default config;
