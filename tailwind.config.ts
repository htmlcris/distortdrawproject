import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        surface: {
          DEFAULT: "var(--card-bg)",
          elevated: "var(--surface-raised)",
          inset: "var(--surface-inset)",
          border: "var(--border-muted)",
        },
        distort: {
          red: "var(--accent-red)",
          "red-text": "var(--accent-red-text)",
          "red-hover": "var(--accent-red-hover)",
          "red-glow": "var(--accent-red-glow)",
        },
      },
      fontFamily: {
        sans: ["var(--font-body)", "sans-serif"],
        display: ["var(--font-display)", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        micro: ["var(--type-micro)", { lineHeight: "1.4" }],
        caption: ["var(--type-caption)", { lineHeight: "1.5" }],
      },
    },
  },
  plugins: [],
};
export default config;
