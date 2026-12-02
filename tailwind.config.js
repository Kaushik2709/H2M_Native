/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        market: {
          canvas: "#F6F7F3",
          ink: "#15271F",
          muted: "#52645B",
          line: "#DCE4DD",
          light: "#EDF3EA",
          forest: "#143A2C",
          green: "#235943",
          lime: "#DFF58C",
        },
      },
    },
  },
  plugins: [],
}
