import type { Metadata } from "next";
import { PharmaApp } from "@/components/PharmaApp";

export const metadata: Metadata = { robots: { index: false } };

/** Exhibition stand: touch only, attract loop, returns to the start when left alone. */
export default function KioskPage() {
  return <PharmaApp kiosk />;
}
