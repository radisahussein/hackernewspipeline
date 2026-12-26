"use client";

import { useEffect } from "react";
import { dashboardTarget } from "@/lib/legacy";

export function ForwardOldLinks() {
  useEffect(() => {
    const target = dashboardTarget(window.location.search, window.location.hash);
    if (target) window.location.replace(target);
  }, []);
  return null;
}
