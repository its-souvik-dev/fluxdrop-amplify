"use client";
import { useEffect, useState } from "react";
import { JobWorker } from "@/lib/job-worker";

/** A worker that lives as long as the screen using it. */
export function useJobWorker<P, R>(create: () => Worker) {
  const [job] = useState(() => new JobWorker<P, R>(create));
  useEffect(() => () => job.dispose(), [job]);
  return job;
}
