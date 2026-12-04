import { SiteFooter } from "@/components/layout/SiteFooter";
import { ScrollMotion } from "@/components/layout/ScrollMotion";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Capabilities } from "@/components/sections/Capabilities";
import { Hero } from "@/components/sections/Hero";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <ScrollMotion />
      <SiteHeader />
      <main id="main" className="flex-1">
        <Hero />
        <Capabilities />
      </main>
      <SiteFooter />
    </div>
  );
}
