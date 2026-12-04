import type { Metadata } from "next";

import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { UploadWorkspace } from "@/components/upload/UploadWorkspace";

export const metadata: Metadata = {
  title: "Upload data · NEXUS BI",
  description: "Upload a retail sales CSV and check its quality, then explore revenue, cost and margin.",
};

export default function UploadPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-wide flex-1 px-gutter py-16">
        <h1 className="font-display text-heading">Upload data</h1>
        <p className="mt-4 max-w-measure text-bone-soft">
          Upload a CSV of retail sales: one row per order line, with an order ID, date,
          category, quantity, unit price and unit cost. NEXUS BI checks every row and shows
          what it found, then builds a dashboard from the valid rows.
        </p>
        <div className="mt-10">
          <UploadWorkspace />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
