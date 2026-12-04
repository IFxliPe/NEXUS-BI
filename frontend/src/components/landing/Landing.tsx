"use client";

import { useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";
import { LandingStage, type StageRefs } from "./LandingStage";
import { useScrollEngine } from "./useScrollEngine";
import "./landing.css";

/**
 * The home page: four acts on one pinned stage, driven by scroll.
 * With reduced motion the acts are plain sections and the engine stays off.
 */
export function Landing() {
  const stageRef = useRef<StageRefs | null>(null);
  const isStatic = usePrefersReducedMotion();
  const [askActive, setAskActive] = useState(false);
  useScrollEngine(stageRef, !isStatic, setAskActive);
  return <LandingStage isStatic={isStatic} stageRef={stageRef} askActive={isStatic || askActive} />;
}
