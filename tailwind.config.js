/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: { sans: ["Inter_400Regular"], display: ["InterTight_600SemiBold"] },
      colors: {
        market: {
          "canvas": "#F7F7F2",
          "surface": "#FFFFFF",
          "surface2": "#F5F5F0",
          "surface3": "#E9EBE5",
          "ink": "#0F1729",
          "muted": "#5E6678",
          "line": "#DFE2E7",
          "light": "#ECF2FD",
          "hero": "#0F1729",
          "green": "#2463EB",
          "primary": "#2463EB",
          "primary-strong": "#1B48C5",
          "accent-ink": "#1147BB",
          "primary-light": "#92C2FC",
          "wa": "#1DAA51",
          "wa-strong": "#168840",
          "danger": "#DC2828",
          "warning": "#DB7706",
        },
      },
    },
  },
  plugins: [],
}
