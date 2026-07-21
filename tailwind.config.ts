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
            foreground: "#11181C",
            primary: {
              50: "#f4f7fa",
              100: "#e6edf3",
              200: "#d0dde8",
              300: "#aac4d8",
              400: "#7ba1c3",
              500: "#5785b0",
              600: "#446a93",
              700: "#395878",
              800: "#324c66",
              900: "#2d4258",
              DEFAULT: "#446a93",
              foreground: "#ffffff",
            },
            focus: "#446a93",
          },
        },
        dark: {
          colors: {
            background: "#0f1419",
            foreground: "#e6e8eb",
            primary: {
              50: "#1a2330",
              100: "#22303f",
              200: "#2d4258",
              300: "#395878",
              400: "#446a93",
              500: "#5785b0",
              600: "#7ba1c3",
              700: "#aac4d8",
              800: "#d0dde8",
              900: "#e6edf3",
              DEFAULT: "#7ba1c3",
              foreground: "#0f1419",
            },
            focus: "#7ba1c3",
          },
        },
      },
    }),
  ],
};

export default config;
