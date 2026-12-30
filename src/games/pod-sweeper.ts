import type { ArcadeGameInstance, ArcadeHudUpdate } from "./types";

const SIZE = 9;
const MINES = 10;

interface Cell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

export function mountPodSweeper(
  stage: HTMLElement,
  onHud: (hud: ArcadeHudUpdate) => void,
): ArcadeGameInstance {
  stage.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "sweeper-wrap";

  const toolbar = document.createElement("div");
  toolbar.className = "sweeper-toolbar";
  toolbar.innerHTML = `
    <span class="sweeper-status" id="sweeper-status">Cluster Ready · Probe any pod to start</span>
    <div class="sweeper-controls">
      <button type="button" class="sweeper-btn" id="sweeper-mode-btn" aria-pressed="false">Mode: Probe</button>
      <button type="button" class="sweeper-btn" id="sweeper-reset-btn">Redeploy Grid</button>
    </div>
  `;

  const gridEl = document.createElement("div");
  gridEl.className = "sweeper-grid";
  gridEl.setAttribute("role", "grid");
  gridEl.setAttribute("aria-label", "Pod Sweeper 9 by 9 cluster grid");

  wrap.appendChild(toolbar);
  wrap.appendChild(gridEl);
  stage.appendChild(wrap);

  const statusEl = toolbar.querySelector<HTMLElement>("#sweeper-status");
  const modeBtn = toolbar.querySelector<HTMLButtonElement>("#sweeper-mode-btn");
  const resetBtn = toolbar.querySelector<HTMLButtonElement>("#sweeper-reset-btn");

  let grid: Cell[][] = [];
  let placed = false;
  let flagMode = false;
  let state: "IDLE" | "PLAYING" | "WON" | "LOST" = "IDLE";
  let elapsed = 0;
  let timerId = 0;
  let bestSeconds = 0;

  try {
    bestSeconds = parseInt(localStorage.getItem("pod_sweeper_best") || "0", 10) || 0;
  } catch {
    bestSeconds = 0;
  }

  const countFlags = () => grid.reduce((sum, row) => sum + row.filter((c) => c.flagged).length, 0);

  const emitHud = () => {
    onHud({
      primaryLabel: "CRASHLOOPS",
      primaryValue: String(Math.max(0, MINES - countFlags())),
      secondaryLabel: "BEST",
      secondaryValue: bestSeconds > 0 ? `${bestSeconds}s` : "—",
      controlsHint: "[CLICK / TAP] Probe · [RIGHT-CLICK / FLAG MODE] Quarantine",
      statusHint: `Elapsed: ${elapsed}s · Isolate all ${MINES} CrashLooping pods`,
    });
  };

  const stopTimer = () => {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = 0;
    }
  };

  const startTimer = () => {
    stopTimer();
    timerId = window.setInterval(() => {
      if (state === "PLAYING") {
        elapsed += 1;
        emitHud();
      }
    }, 1000);
  };

  const neighbors = (r: number, c: number) => {
    const out: [number, number][] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) out.push([nr, nc]);
      }
    }
    return out;
  };

  const placeMines = (safeR: number, safeC: number) => {
    let remaining = MINES;
    while (remaining > 0) {
      const r = Math.floor(Math.random() * SIZE);
      const c = Math.floor(Math.random() * SIZE);
      if (grid[r][c].mine) continue;
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      grid[r][c].mine = true;
      remaining -= 1;
    }
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        grid[r][c].adjacent = neighbors(r, c).filter(([nr, nc]) => grid[nr][nc].mine).length;
      }
    }
    placed = true;
  };

  const checkWin = () => {
    let hiddenSafe = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!grid[r][c].mine && !grid[r][c].revealed) hiddenSafe += 1;
      }
    }
    if (hiddenSafe === 0) {
      state = "WON";
      stopTimer();
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (grid[r][c].mine) grid[r][c].flagged = true;
        }
      }
      if (bestSeconds === 0 || elapsed < bestSeconds) {
        bestSeconds = Math.max(1, elapsed);
        try {
          localStorage.setItem("pod_sweeper_best", String(bestSeconds));
        } catch {}
      }
      if (statusEl) statusEl.textContent = `CLUSTER HEALTHY · Cleared in ${elapsed}s`;
      emitHud();
    }
  };

  const reveal = (r: number, c: number) => {
    if (state === "WON" || state === "LOST") return;
    const cell = grid[r][c];
    if (cell.revealed || cell.flagged) return;

    if (!placed) {
      placeMines(r, c);
      state = "PLAYING";
      startTimer();
      if (statusEl) statusEl.textContent = "Probing cluster nodes…";
    }

    if (cell.mine) {
      cell.revealed = true;
      state = "LOST";
      stopTimer();
      for (let rr = 0; rr < SIZE; rr++) {
        for (let cc = 0; cc < SIZE; cc++) {
          if (grid[rr][cc].mine) grid[rr][cc].revealed = true;
        }
      }
      if (statusEl) statusEl.textContent = "INCIDENT TRIGGERED // Hit CrashLoopBackOff";
      render();
      emitHud();
      return;
    }

    const queue: [number, number][] = [[r, c]];
    while (queue.length > 0) {
      const [cr, cc] = queue.shift()!;
      const cur = grid[cr][cc];
      if (cur.revealed || cur.flagged) continue;
      cur.revealed = true;
      if (cur.adjacent === 0) {
        for (const [nr, nc] of neighbors(cr, cc)) {
          if (!grid[nr][nc].revealed && !grid[nr][nc].mine) {
            queue.push([nr, nc]);
          }
        }
      }
    }

    checkWin();
    render();
    emitHud();
  };

  const toggleFlag = (r: number, c: number) => {
    if (state === "WON" || state === "LOST") return;
    const cell = grid[r][c];
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    render();
    emitHud();
  };

  const render = () => {
    gridEl.innerHTML = "";
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = grid[r][c];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sweeper-cell";
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);

        if (cell.revealed) {
          btn.classList.add("is-revealed");
          if (cell.mine) {
            btn.classList.add("is-mine");
            btn.textContent = "✕";
            btn.setAttribute("aria-label", "CrashLoop pod");
          } else if (cell.adjacent > 0) {
            btn.dataset.count = String(cell.adjacent);
            btn.textContent = String(cell.adjacent);
            btn.setAttribute("aria-label", `${cell.adjacent} nearby CrashLoop pods`);
          } else {
            btn.setAttribute("aria-label", "Healthy pod");
          }
        } else if (cell.flagged) {
          btn.classList.add("is-flagged");
          btn.textContent = "⚑";
          btn.setAttribute("aria-label", "Quarantined pod");
        } else {
          btn.setAttribute("aria-label", `Unprobed pod row ${r + 1} column ${c + 1}`);
        }

        gridEl.appendChild(btn);
      }
    }
  };

  const reset = () => {
    stopTimer();
    grid = Array.from({ length: SIZE }, () =>
      Array.from({ length: SIZE }, () => ({
        mine: false,
        revealed: false,
        flagged: false,
        adjacent: 0,
      })),
    );
    placed = false;
    state = "IDLE";
    elapsed = 0;
    if (statusEl) statusEl.textContent = "Cluster Ready · Probe any pod to start";
    render();
    emitHud();
  };

  const onGridClick = (e: MouseEvent) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".sweeper-cell");
    if (!btn) return;
    const r = Number(btn.dataset.r);
    const c = Number(btn.dataset.c);
    if (flagMode || e.shiftKey) toggleFlag(r, c);
    else reveal(r, c);
  };

  const onGridContextMenu = (e: MouseEvent) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".sweeper-cell");
    if (!btn) return;
    e.preventDefault();
    toggleFlag(Number(btn.dataset.r), Number(btn.dataset.c));
  };

  const onModeClick = () => {
    flagMode = !flagMode;
    if (modeBtn) {
      modeBtn.textContent = flagMode ? "Mode: Flag ⚑" : "Mode: Probe";
      modeBtn.setAttribute("aria-pressed", String(flagMode));
      modeBtn.classList.toggle("is-active", flagMode);
    }
  };

  gridEl.addEventListener("click", onGridClick);
  gridEl.addEventListener("contextmenu", onGridContextMenu);
  modeBtn?.addEventListener("click", onModeClick);
  resetBtn?.addEventListener("click", reset);

  reset();

  return {
    destroy: () => {
      stopTimer();
      gridEl.removeEventListener("click", onGridClick);
      gridEl.removeEventListener("contextmenu", onGridContextMenu);
      modeBtn?.removeEventListener("click", onModeClick);
      resetBtn?.removeEventListener("click", reset);
      stage.innerHTML = "";
    },
  };
}
