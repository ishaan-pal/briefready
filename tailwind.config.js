/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#14213D",
          soft: "#1F2F55",
          muted: "#3D4E76",
          faint: "#5C6B94",
        },
        teal: {
          DEFAULT: "#0F766E",
          soft: "#14B8A6",
          wash: "#E4F3F1",
        },
        cream: {
          DEFAULT: "#FAF8F3",
          card: "#FFFFFF",
          line: "#E5E0D3",
        },
        status: {
          confirmed: "#0F766E",
          unclear: "#B45309",
          missing: "#8A4B12",
          unverifiable: "#6B7280",
        },
      },
      fontFamily: {
        serif: ['"Source Serif 4"', "Georgia", '"Times New Roman"', "serif"],
        sans: ['"Inter"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
