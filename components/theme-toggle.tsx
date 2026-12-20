"use client"

import { useTheme } from "@/lib/theme-context"

function SunIcon() {
  return (
    <svg
      className="w-5 h-5"
      style={{ fill: "none" }}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      className="w-5 h-5"
      style={{ fill: "none" }}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  )
}

export function ThemeToggle() {
  const { theme, mounted, toggleTheme } = useTheme()
  const isLight = mounted && theme === "light"

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="fixed top-6 right-6 z-50 p-3 rounded-full border border-border bg-card text-foreground hover:bg-muted transition-colors"
      aria-label={`Switch to ${isLight ? "dark" : "light"} mode`}
    >
      {isLight ? <MoonIcon /> : <SunIcon />}
    </button>
  )
}
