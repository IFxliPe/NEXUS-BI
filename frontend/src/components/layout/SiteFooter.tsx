import { BackendStatus } from "./BackendStatus";

export function SiteFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-wide flex-col gap-2 border-t border-line px-gutter py-8 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-small text-bone-mute">
        Early development. The planned product capabilities are not yet
        implemented.
      </p>
      <BackendStatus />
      <a href="https://github.com/IFxliPe/NEXUS-BI" className="link-quiet text-small">
        Source code on GitHub
      </a>
    </footer>
  );
}
