"use client";
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const isDark = () => document.documentElement.classList.contains("dark");

export function setTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try { localStorage.setItem("fluxdrop-theme", dark ? "dark" : "light"); } catch { /* Private mode: applies to this visit only. */ }
  listeners.forEach((l) => l());
}

export function useTheme() {
  const dark = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, isDark, () => true);
  return { dark, toggle: () => setTheme(!isDark()) };
}
