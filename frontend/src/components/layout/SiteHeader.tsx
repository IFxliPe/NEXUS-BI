import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="mx-auto w-full max-w-wide px-gutter pt-8">
      <Link
        href="/"
        className="font-display inline-block text-xl font-bold tracking-wide"
      >
        NEXUS BI
      </Link>
    </header>
  );
}
