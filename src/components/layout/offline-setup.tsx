"use client";
import { useEffect } from "react";

export function OfflineSetup() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* Works online without it. */ });
  }, []);
  return null;
}
