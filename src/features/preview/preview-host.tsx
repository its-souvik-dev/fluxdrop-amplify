"use client";
import { lazy, Suspense } from "react";
import { usePreview } from "@/stores/preview";

const Viewer = lazy(() => import("./viewer"));

/** Sits in the layout. The viewer itself is only loaded the first time something is opened. */
export function PreviewHost() {
  const open = usePreview((s) => s.files.length > 0);
  return open ? <Suspense fallback={null}><Viewer /></Suspense> : null;
}
