"use client";

import { BorderBeam, type BorderBeamColorVariant, type BorderBeamSize } from "border-beam";
import { DistortionWave, type DistortionWaveHandle, type DistortionWaveProps } from "distortion-waves";
import { MetalBadge, MetalFx, type MetalFxPreset, useMetalBend } from "metal-fx";
import { useReducedMotion } from "motion/react";
import { forwardRef, useRef, useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/utils/cx";
import { ThinkingOrb, type OrbSize, type OrbState } from "thinking-orbs";
import { useThemeMode } from "@/components/application/theme/theme-toggle";

export type { DistortionWaveHandle, OrbSize, OrbState };

/** Map Zeke tool/activity names to one of the 9 hand-tuned ThinkingOrb states. */
const noopSubscribe = () => () => {};
/** False during SSR and hydration, true after: MetalFx picks canvas vs fallback from browser support, so it must not render on the server. */
function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

export function orbStateForTool(toolName?: string): OrbState {
  if (!toolName) return "working";
  if (/discover|search|web_search/i.test(toolName)) return "searching";
  if (/compare|check_stock|manage_stock|get_restock/i.test(toolName)) return "solving";
  if (/draft|clarify|propose/i.test(toolName)) return "composing";
  if (/send|chase|inbound|record_quote/i.test(toolName)) return "connecting";
  if (/compact/i.test(toolName)) return "weaving";
  return "working";
}

/** Theme- and reduced-motion-aware AI thinking orb (replaces generic spinners). */
export function ZekeThinkingOrb({
  state = "working",
  size = 20,
  speed = 1,
  paused = false,
  className,
}: {
  state?: OrbState;
  size?: OrbSize;
  speed?: number;
  paused?: boolean;
  className?: string;
}) {
  const mode = useThemeMode();
  const reduced = useReducedMotion();
  return (
    <span className={className} aria-hidden>
      <ThinkingOrb state={state} size={size} speed={speed} theme={mode} paused={paused || Boolean(reduced)} />
    </span>
  );
}

/** Animated glowing border beam synchronized to Zeke's theme and reduced-motion state. */
export function ZekeBorderBeam({
  children,
  size = "md",
  colorVariant = "colorful",
  strength = 0.65,
  active = true,
  borderRadius,
  className,
}: {
  children: ReactNode;
  size?: BorderBeamSize;
  colorVariant?: BorderBeamColorVariant;
  strength?: number;
  active?: boolean;
  borderRadius?: number;
  className?: string;
}) {
  const mode = useThemeMode();
  const reduced = useReducedMotion();
  return (
    <BorderBeam
      size={size}
      colorVariant={colorVariant}
      strength={strength}
      active={active && !reduced}
      theme={mode}
      borderRadius={borderRadius}
      className={className}
    >
      {children}
    </BorderBeam>
  );
}

/** Real-time WebGL liquid-metal ring around pill buttons, synced to theme. */
export function ZekeMetalButton({
  children,
  preset = "chromatic",
  strength = 0.65,
  className,
}: {
  children: ReactNode;
  preset?: MetalFxPreset;
  strength?: number;
  className?: string;
}) {
  const mode = useThemeMode();
  const reduced = useReducedMotion();
  const hydrated = useHydrated();
  if (!hydrated) return <div className={cx("inline-flex", className)}>{children}</div>;
  return (
    <MetalFx
      preset={preset}
      variant="button"
      strength={strength}
      theme={mode}
      paused={Boolean(reduced)}
      className={className}
    >
      {children}
    </MetalFx>
  );
}

/** Circular icon control with liquid-metal ring + cursor dent (`useMetalBend`). */
function MetalCircleLive({
  children,
  preset = "chromatic",
  strength = 0.85,
  className,
}: {
  children: ReactNode;
  preset?: MetalFxPreset;
  strength?: number;
  className?: string;
}) {
  const mode = useThemeMode();
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  useMetalBend(ref);
  return (
    <MetalFx
      ref={ref}
      preset={preset}
      variant="circle"
      innerShadow
      strength={strength}
      theme={mode}
      paused={Boolean(reduced)}
      className={className}
    >
      {children}
    </MetalFx>
  );
}

/** Metallic shimmer badge for AI / OpenUI labels. */
/** Circular icon control with liquid-metal ring + cursor dent (`useMetalBend`). */
export function ZekeMetalCircle(props: { children: ReactNode; preset?: MetalFxPreset; strength?: number; className?: string }) {
  const hydrated = useHydrated();
  if (!hydrated) return <div className={cx("inline-flex", props.className)}>{props.children}</div>;
  return <MetalCircleLive {...props} />;
}

export function ZekeMetalBadge({
  children,
  strength = 0.85,
  scale = 1,
}: {
  children: string;
  strength?: number;
  scale?: number;
}) {
  const mode = useThemeMode();
  return <MetalBadge theme={mode} strength={strength} scale={scale}>{children}</MetalBadge>;
}

/**
 * DistortionWave wrapper defaulting to Zeke's colourful palette and reduced-motion preference.
 * Ensure both `children` and `revealedContent` carry opaque backgrounds and avoid nested iframes.
 */
export const ZekeWave = forwardRef<DistortionWaveHandle, DistortionWaveProps>(function ZekeWave(
  { palette = "colorful", type = "vertical", reducedMotion, ...rest },
  ref,
) {
  const reduced = useReducedMotion();
  return (
    <DistortionWave
      ref={ref}
      type={type}
      palette={palette}
      reducedMotion={reducedMotion ?? (reduced ? "always" : "system")}
      {...rest}
    />
  );
});
