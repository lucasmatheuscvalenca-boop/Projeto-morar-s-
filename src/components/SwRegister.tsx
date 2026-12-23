"use client";
import { useEffect } from "react";
import { anotarIcone } from "@/lib/aparelho";

export function SwRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    anotarIcone();
  }, []);
  return null;
}
