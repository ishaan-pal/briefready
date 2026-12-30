/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        page: "#F8FAFC",
        card: "#FEFEFF",
        line: "#D3DCE8",
        navy: "#14233B",
        body: "#3F4D63",
        muted: "#5B687D",
        teal: {
          DEFAULT: "#16706F",
          soft: "#14B8A6",
          wash: "#E4F3F1",
        },
        status: {
          confirmed: "#DCF0E3",
          unclear: "#FDE9B8",
          missing: "#F8DCDE",
        },
        "status-border": {
          confirmed: "#8CC7A0",
          unclear: "#E2B25C",
          missing: "#DE9CA2",
        },
        warning: "#9A5200",
      },
      fontFamily: {
        serif: ['"Source Serif 4"', "Georgia", '"Times New Roman"', "serif"],
        sans: ['"Inter"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
