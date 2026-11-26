import type { Config } from "tailwindcss";

// Paleta de marca cerrada: solo estos 4 colores (y sus transparencias) están disponibles.
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      burgundy: "#490914",
      amber: "#FFB320",
      peach: "#FEB78A",
      brown: "#431A0E",
      // Tokens semánticos: cambian entre modo claro y oscuro (ver globals.css)
      bg: "rgb(var(--bg) / <alpha-value>)",
      fg: "rgb(var(--fg) / <alpha-value>)",
      primary: "rgb(var(--primary) / <alpha-value>)",
      "on-primary": "rgb(var(--on-primary) / <alpha-value>)",
      surface: "rgb(var(--surface) / var(--surface-alpha))",
      // Alertas con la paleta: burdeos en claro, ámbar en oscuro (los únicos tonos con contraste en cada fondo).
      danger: "rgb(var(--danger) / <alpha-value>)",
    },
    extend: {
      boxShadow: {
        card: "3px 3px 0 0 rgb(var(--fg) / 0.22)",
      },
      keyframes: {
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
        "sheet-in": "sheet-in 220ms ease-out",
        "dialog-in": "dialog-in 160ms ease-out",
        "toast-in": "toast-in 200ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
