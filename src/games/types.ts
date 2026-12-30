export type ArcadeGameId = "flappy-pod" | "node-packer" | "pod-sweeper";

export interface ArcadeHudUpdate {
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  controlsHint?: string;
  statusHint?: string;
}

export interface ArcadeGameInstance {
  destroy: () => void;
  resize?: () => void;
}

export type MountGameFn = (
  stage: HTMLElement,
  onHud: (hud: ArcadeHudUpdate) => void,
) => ArcadeGameInstance;

export function getArcadeTheme() {
  const styles = getComputedStyle(document.documentElement);
  const current = document.documentElement.dataset.theme;
  const isDark =
    current === "dark" || (!current && window.matchMedia("(prefers-color-scheme: dark)").matches);

  return {
    isDark,
    mono: styles.getPropertyValue("--font-ibm-plex-mono").trim() || '"IBM Plex Mono", monospace',
    sans:
      styles.getPropertyValue("--font-plus-jakarta").trim() || '"Plus Jakarta Sans", sans-serif',
    canvas: isDark ? "#0e1512" : "#f2f0e9",
    surface: isDark ? "#15201b" : "#fbfaf7",
    ink: isDark ? "#eceae2" : "#18231f",
    muted: isDark ? "#97a69e" : "#55615b",
    accent: isDark ? "#d8f45f" : "#3f5900",
    acid: "#d8f45f",
    gridLine: isDark ? "rgba(236, 234, 226, 0.08)" : "rgba(24, 35, 31, 0.08)",
    danger: "#d9534f",
  };
}
