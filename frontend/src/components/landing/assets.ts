import type { StaticImageData } from "next/image";
import cloudsDark from "../../../public/landing/clouds-dark.jpg";
import cloudsLight from "../../../public/landing/clouds-light.jpg";

/** Cloud photos (Unsplash License), served through next/image. See public/landing/CREDITS.md. */
export const CLOUDS_DARK: StaticImageData = cloudsDark;
export const CLOUDS_LIGHT: StaticImageData = cloudsLight;

// DEV ONLY: third-party (motionsites.ai). Replace before M10.
// The glass data slabs video and its poster are not ours; they are used during
// development only (decision of 2026-12-04, see the landing spec, section 6).
export const SLABS_VIDEO_URL =
  "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/435a4fe7-e43b-4e7c-af78-0be083e73569.mp4";
export const SLABS_POSTER_URL =
  "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/782a4a52-4c1e-4471-bb0c-aa232927f4a6.webp";
