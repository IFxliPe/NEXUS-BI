"use client";

import { useRef } from "react";
import { LandingStage, type StageRefs } from "./LandingStage";
import "./landing.css";

/** The home page: four acts on one pinned stage, driven by scroll. */
export function Landing() {
  const stageRef = useRef<StageRefs | null>(null);
  // Static until the scroll engine exists (Task 7 of the Sky + Layers plan).
  const isStatic = true;
  return <LandingStage isStatic={isStatic} stageRef={stageRef} askActive={isStatic} />;
}
