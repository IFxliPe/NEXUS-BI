import { FlowBackdrop } from "@/components/flow/FlowBackdrop";
import { createStrands } from "@/components/flow/strands";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Hero } from "@/components/sections/Hero";

export default function Home() {
  // Deterministic: the same strands on every build and every request.
  const strands = createStrands();

  return (
    // `isolate` keeps the fixed backdrop (z -10) inside this page, behind the
    // content but above the page background.
    <div className="isolate flex flex-1 flex-col">
      <FlowBackdrop strands={strands} />
      <SiteHeader />
      <main id="main" className="flex-1">
        <Hero />
      </main>
      <SiteFooter />
    </div>
  );
}
