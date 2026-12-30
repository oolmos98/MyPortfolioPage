import { getArcadeTheme, type ArcadeGameInstance, type ArcadeHudUpdate } from "./types";

const HAZARDS = [
  "OOMKilled:137",
  "HTTP 504",
  "CrashLoop",
  "HikariTimeout",
  "CertExpired",
  "CPUThrottled",
  "ConnRefused",
  "Deadlock:40P01",
];

interface Pipe {
  x: number;
  w: number;
  gapY: number;
  gapH: number;
  passed: boolean;
  topLabel: string;
  botLabel: string;
}

export function mountFlappyPod(
  stage: HTMLElement,
  onHud: (hud: ArcadeHudUpdate) => void,
): ArcadeGameInstance {
  stage.innerHTML = "";
  const canvas = document.createElement("canvas");
  canvas.className = "arcade-canvas";
  canvas.setAttribute("aria-label", "Flappy Pod game canvas");
  stage.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return { destroy: () => {} };

  let theme = getArcadeTheme();
  let viewW = 860;
  let viewH = 500;
  const GROUND_H = 36;
  const getPlayH = () => Math.max(240, viewH - GROUND_H);

  let animId = 0;
  let lastTime = performance.now();
  let state: "IDLE" | "PLAYING" | "GAMEOVER" = "IDLE";
  let score = 0;
  let bestScore = 0;
  let lastCrashReason = "OOMKilled:137";
  let pipes: Pipe[] = [];
  let spawnTimer = 0;
  let groundOffset = 0;

  try {
    bestScore = parseInt(localStorage.getItem("flappy_pod_best") || "0", 10) || 0;
  } catch {
    bestScore = 0;
  }

  const pod = { x: 120, y: 200, w: 32, h: 24, vy: 0, flapTimer: 0 };

  const emitHud = () => {
    onHud({
      primaryLabel: "SCORE",
      primaryValue: String(score),
      secondaryLabel: "BEST",
      secondaryValue: String(bestScore),
      controlsHint: "[SPACE / CLICK / TAP] Scale thruster",
      statusHint: "Avoid OOMKills, 504s & pool exhaustion",
    });
  };

  const syncSize = () => {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width || 860));
    const h = Math.max(280, Math.floor(rect.height || 500));
    viewW = w;
    viewH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pod.x = Math.min(140, Math.max(68, Math.floor(viewW * 0.2)));
    if (state === "IDLE") pod.y = getPlayH() / 2 - pod.h / 2;
  };

  const pickHazard = () => HAZARDS[Math.floor(Math.random() * HAZARDS.length)];

  const resetGame = () => {
    score = 0;
    pipes = [];
    spawnTimer = 0.65;
    pod.y = getPlayH() / 2 - pod.h / 2;
    pod.vy = 0;
    pod.flapTimer = 0;
    emitHud();
  };

  const spawnPipe = () => {
    const playH = getPlayH();
    const difficulty = Math.min(score, 25);
    const gapH = Math.max(122, Math.min(156, Math.floor(playH * 0.34)) - difficulty * 1.1);
    const minTop = 44;
    const maxTop = Math.max(minTop + 10, playH - gapH - 44);
    const gapY = minTop + Math.random() * (maxTop - minTop);
    pipes.push({
      x: viewW + 24,
      w: 56,
      gapY,
      gapH,
      passed: false,
      topLabel: pickHazard(),
      botLabel: pickHazard(),
    });
  };

  const crash = (reason: string) => {
    if (state === "GAMEOVER") return;
    state = "GAMEOVER";
    lastCrashReason = reason;
    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem("flappy_pod_best", String(bestScore));
      } catch {}
    }
    emitHud();
  };

  const flap = () => {
    if (state === "IDLE") {
      state = "PLAYING";
      pod.vy = -345;
      pod.flapTimer = 0.14;
      return;
    }
    if (state === "PLAYING") {
      pod.vy = -345;
      pod.flapTimer = 0.14;
      return;
    }
    resetGame();
    state = "PLAYING";
    pod.vy = -345;
    pod.flapTimer = 0.14;
  };

  const update = (dt: number) => {
    const playH = getPlayH();
    const speed = 210 + Math.min(score * 3.5, 95);

    if (state === "IDLE") {
      groundOffset = (groundOffset + 80 * dt) % 16;
      pod.y = playH / 2 - pod.h / 2 + Math.sin(performance.now() * 0.005) * 7;
      return;
    }
    if (state !== "PLAYING") return;

    groundOffset = (groundOffset + speed * dt) % 16;
    pod.vy += 1080 * dt;
    pod.y += pod.vy * dt;
    if (pod.flapTimer > 0) pod.flapTimer = Math.max(0, pod.flapTimer - dt);

    if (pod.y < 0) {
      pod.y = 0;
      pod.vy = 0;
    }
    if (pod.y + pod.h >= playH) {
      pod.y = playH - pod.h;
      crash("NodeNotReady");
      return;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnPipe();
      spawnTimer = Math.max(1.18, 1.62 - score * 0.014);
    }

    const pad = 3;
    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= speed * dt;

      if (!p.passed && p.x + p.w < pod.x) {
        p.passed = true;
        score += 1;
        if (score > bestScore) {
          bestScore = score;
          try {
            localStorage.setItem("flappy_pod_best", String(bestScore));
          } catch {}
        }
        emitHud();
      }

      const hitX = pod.x + pod.w - pad > p.x && pod.x + pad < p.x + p.w;
      if (hitX) {
        if (pod.y + pad < p.gapY) {
          crash(p.topLabel);
          return;
        }
        if (pod.y + pod.h - pad > p.gapY + p.gapH) {
          crash(p.botLabel);
          return;
        }
      }

      if (p.x + p.w < -40) pipes.splice(i, 1);
    }
  };

  const render = () => {
    const playH = getPlayH();
    ctx.fillStyle = theme.canvas;
    ctx.fillRect(0, 0, viewW, viewH);

    // Grid
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    for (let x = 0; x < viewW; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, playH);
      ctx.stroke();
    }
    for (let y = 0; y < playH; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(viewW, y + 0.5);
      ctx.stroke();
    }

    // Pipes
    for (const p of pipes) {
      const botY = p.gapY + p.gapH;
      const botH = Math.max(0, playH - botY);

      ctx.fillStyle = "#18231f";
      ctx.fillRect(p.x, 0, p.w, p.gapY);
      ctx.fillRect(p.x, botY, p.w, botH);

      ctx.fillStyle = "#435c00";
      ctx.fillRect(p.x - 3, Math.max(0, p.gapY - 12), p.w + 6, Math.min(12, p.gapY));
      ctx.fillRect(p.x - 3, botY, p.w + 6, Math.min(12, botH));

      ctx.save();
      ctx.fillStyle = "rgba(242, 240, 233, 0.78)";
      ctx.font = `500 10.5px ${theme.mono}`;
      if (p.gapY > 64) {
        ctx.translate(p.x + p.w / 2 + 4, p.gapY - 20);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(p.topLabel, 0, 0);
      }
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(242, 240, 233, 0.78)";
      ctx.font = `500 10.5px ${theme.mono}`;
      if (botH > 64) {
        ctx.translate(p.x + p.w / 2 + 4, botY + botH - 12);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(p.botLabel, 0, 0);
      }
      ctx.restore();
    }

    // Pod
    ctx.save();
    ctx.translate(pod.x + pod.w / 2, pod.y + pod.h / 2);
    const angle = state === "IDLE" ? 0 : Math.max(-0.38, Math.min(0.55, pod.vy / 580));
    ctx.rotate(angle);

    if (pod.flapTimer > 0) {
      ctx.fillStyle = theme.acid;
      ctx.fillRect(-pod.w / 2 - 9, -5, 8, 10);
      ctx.strokeStyle = "#18231f";
      ctx.lineWidth = 1;
      ctx.strokeRect(-pod.w / 2 - 9, -5, 8, 10);
    }

    ctx.fillStyle = "#18231f";
    ctx.fillRect(-pod.w / 2, -pod.h / 2, pod.w, pod.h);
    ctx.strokeStyle = theme.isDark ? "rgba(216, 244, 95, 0.45)" : "transparent";
    ctx.strokeRect(-pod.w / 2, -pod.h / 2, pod.w, pod.h);

    ctx.fillStyle = "#f2f0e9";
    ctx.fillRect(-pod.w / 2 + 5, -pod.h / 2 + 5, 14, 8);
    ctx.fillStyle = state === "GAMEOVER" ? theme.danger : theme.acid;
    ctx.fillRect(pod.w / 2 - 9, -pod.h / 2 + 5, 5, 5);
    ctx.fillStyle = "#435c00";
    ctx.fillRect(-pod.w / 2 + 5, pod.h / 2 - 6, pod.w - 10, 2);
    ctx.restore();

    // Ground
    ctx.fillStyle = "#15201b";
    ctx.fillRect(0, playH, viewW, GROUND_H);
    ctx.strokeStyle = "rgba(216, 244, 95, 0.45)";
    ctx.lineWidth = 1.5;
    for (let x = -groundOffset; x < viewW + 24; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, playH + 1);
      ctx.lineTo(x - 6, playH + 9);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(242, 240, 233, 0.85)";
    ctx.font = `400 11px ${theme.mono}`;
    const statusText =
      state === "GAMEOVER"
        ? `STATUS: CRASHLOOP (${lastCrashReason})`
        : state === "PLAYING"
          ? "STATUS: HEALTHY · LIVENESS: 200 OK"
          : "STATUS: STANDBY · READY TO SCHEDULE";
    ctx.fillText(statusText, 14, playH + 24);

    // Overlays
    const boxW = Math.min(340, viewW - 32);
    if (state === "IDLE") {
      const boxH = 118;
      const bx = (viewW - boxW) / 2;
      const by = (playH - boxH) / 2;
      ctx.fillStyle = "rgba(21, 32, 27, 0.94)";
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = theme.acid;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.textAlign = "center";
      ctx.fillStyle = theme.acid;
      ctx.font = `500 11px ${theme.mono}`;
      ctx.fillText("OPENSHIFT POD SCHEDULER", viewW / 2, by + 30);

      ctx.fillStyle = "#f2f0e9";
      ctx.font = `700 19px ${theme.sans}`;
      ctx.fillText("Keep the pod in production", viewW / 2, by + 62);

      ctx.fillStyle = "rgba(242, 240, 233, 0.78)";
      ctx.font = `400 11.5px ${theme.mono}`;
      ctx.fillText("Press SPACE, Click, or Tap to launch", viewW / 2, by + 94);
      ctx.textAlign = "left";
    } else if (state === "GAMEOVER") {
      const boxH = 152;
      const bx = (viewW - boxW) / 2;
      const by = (playH - boxH) / 2;
      ctx.fillStyle = "rgba(21, 32, 27, 0.95)";
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = theme.acid;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.textAlign = "center";
      ctx.fillStyle = theme.acid;
      ctx.font = `500 11px ${theme.mono}`;
      ctx.fillText(`POD TERMINATED // ${lastCrashReason}`, viewW / 2, by + 30);

      ctx.fillStyle = "#f2f0e9";
      ctx.font = `700 21px ${theme.sans}`;
      ctx.fillText(`Requests Routed: ${score}`, viewW / 2, by + 64);

      ctx.fillStyle = "rgba(242, 240, 233, 0.78)";
      ctx.font = `400 12px ${theme.mono}`;
      ctx.fillText(`Best Uptime: ${bestScore}`, viewW / 2, by + 92);

      ctx.fillStyle = theme.acid;
      ctx.fillText("[SPACE / TAP] git revert & redeploy", viewW / 2, by + 126);
      ctx.textAlign = "left";
    }
  };

  const loop = (now: number) => {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    update(dt);
    render();
    animId = requestAnimationFrame(loop);
  };

  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    flap();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      flap();
    }
  };

  const onTheme = () => {
    theme = getArcadeTheme();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("portfolio:theme-change", onTheme);

  syncSize();
  resetGame();
  animId = requestAnimationFrame(loop);

  return {
    resize: syncSize,
    destroy: () => {
      cancelAnimationFrame(animId);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("portfolio:theme-change", onTheme);
      stage.innerHTML = "";
    },
  };
}
