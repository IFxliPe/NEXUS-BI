import type { Metadata } from "next";
import { notFound } from "next/navigation";

// Lab pages are development tools. They are not indexed, not linked from the
// site, and they do not exist in production builds (they answer 404).
export const metadata: Metadata = {
  title: "Lab · NEXUS BI",
  robots: { index: false, follow: false },
};

export default function LabLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return <>{children}</>;
}
