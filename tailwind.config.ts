import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      burgundy: "#490914",
      amber: "#FBBF24",
      peach: "#FEB78A",
      brown: "#431A0E",
      // Tokens semánticos: cambian entre modo claro y oscuro (ver globals.css)
      bg: "rgb(var(--bg) / <alpha-value>)",
      fg: "rgb(var(--fg) / <alpha-value>)",
      muted: "rgb(var(--muted) / <alpha-value>)",
      border: "rgb(var(--border) / <alpha-value>)",
      primary: "rgb(var(--primary) / <alpha-value>)",
      "on-primary": "rgb(var(--on-primary) / <alpha-value>)",
      surface: "rgb(var(--surface) / var(--surface-alpha))",
      danger: "rgb(var(--danger) / <alpha-value>)",
    },
    extend: {
      boxShadow: {
        card: "0 4px 20px 0 rgb(0 0 0 / 0.08)",
      },
      keyframes: {
        "login-in": {
          from: { transform: "translateY(0.75rem)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        "sheet-in": {
          from: { transform: "translateY(100%)", opacity: "0.6" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        "dialog-in": {
          from: { transform: "scale(0.96)", opacity: "0" },
          to: { transform: "scale(1)", opacity: "1" },
        },
        "toast-in": {
          from: { transform: "translateY(0.75rem)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
      },
      animation: {
        "login-in": "login-in 1200ms ease-in-out",
        "sheet-in": "sheet-in 220ms ease-out",
        "dialog-in": "dialog-in 160ms ease-out",
        "toast-in": "toast-in 200ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
