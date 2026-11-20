import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Grafana-inspired dark theme
        panelbird: {
          bg: "#1f2128",
          "bg-secondary": "#272930",
          "bg-tertiary": "#2e3038",
          border: "#3a3d47",
          "border-hover": "#4a4d57",
          text: "#e0e0e0",
          "text-secondary": "#9a9ba3",
          "text-muted": "#6a6b73",
          accent: "#f28d1a",
          "accent-hover": "#ff9d2e",
          "accent-bg": "#3d2f1a",
          success: "#2ecc71",
          warning: "#f39c12",
          danger: "#e74c3c",
          info: "#3498db",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      spacing: {
        "18": "4.5rem",
        "88": "22rem",
      },
      boxShadow: {
        "panel": "0 1px 3px rgba(0, 0, 0, 0.3), 0 1px 2px rgba(0, 0, 0, 0.2)",
        "panel-hover": "0 4px 12px rgba(0, 0, 0, 0.4), 0 2px 4px rgba(0, 0, 0, 0.3)",
        "tooltip": "0 4px 16px rgba(0, 0, 0, 0.5)",
      },
      borderRadius: {
        "panel": "6px",
      },
      transitionDuration: {
        "250": "250ms",
      },
      transitionTimingFunction: {
        "ease-out": "cubic-bezier(0.4, 0, 0.2, 1)",
      },
    },
  },
  plugins: [],
};

export default config;