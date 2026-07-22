import type { Config } from "tailwindcss";
import { heroui } from "@heroui/theme";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "./node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
      },
    },
  },
  plugins: [
    heroui({
      themes: {
        light: {
          colors: {
            background: "#ffffff",
            foreground: "#0f1419",
            // Teal palette — matches the --accent override in globals.css so
            // HeroUI components (Button color="primary") and Tailwind utilities
            // (bg-primary, text-primary, ring-primary/30) render the same color.
            primary: {
              50: "#f0fdfa",
              100: "#ccfbf1",
              200: "#99f6e4",
              300: "#5eead4",
              400: "#2dd4bf",
              500: "#14b8a6",
              600: "#0d9488",
              700: "#0f766e",
              800: "#115e59",
              900: "#134e4a",
              DEFAULT: "#0d9488",
              foreground: "#ffffff",
            },
            focus: "#0d9488",
          },
        },
        dark: {
          colors: {
            background: "#0f1419",
            foreground: "#e6e8eb",
            primary: {
              50: "#042f2e",
              100: "#115e59",
              200: "#134e4a",
              300: "#0f766e",
              400: "#0d9488",
              500: "#14b8a6",
              600: "#2dd4bf",
              700: "#5eead4",
              800: "#99f6e4",
              900: "#ccfbf1",
              DEFAULT: "#2dd4bf",
              foreground: "#0f1419",
            },
            focus: "#2dd4bf",
          },
        },
      },
    }),
  ],
};

export default config;
