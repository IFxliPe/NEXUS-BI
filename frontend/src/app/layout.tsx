import type { Metadata } from "next";
import { Anybody, Geist } from "next/font/google";
import "./globals.css";

// Display font. `axes: ["wdth"]` adds the width axis (50–150) to the default
// weight axis. Only the "normal" style and the "latin" subset are loaded.
const anybody = Anybody({
  variable: "--font-anybody",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

// Body and interface font. Variable weight axis only, normal style only.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "NEXUS BI",
  description:
    "Turn business data into decisions. NEXUS BI is a business intelligence platform in early development.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${anybody.variable} ${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
