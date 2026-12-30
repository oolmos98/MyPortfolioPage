import { getArcadeTheme, type ArcadeGameInstance, type ArcadeHudUpdate } from "./types";

interface PieceDef {
  id: string;
  label: string;
  color: string;
  matrix: number[][];
}

const PIECES: PieceDef[] = [
  { id: "I", label: "api-gw", color: "#88c057", matrix: [[1, 1, 1, 1]] },
  {
    id: "O",
    label: "pg-pool",
    color: "#d8f45f",
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  {
    id: "T",
    label: "ingress",
    color: "#5ea88a",
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    id: "L",
    label: "jvm",
    color: "#d99b43",
    matrix: [
      [1, 0],
      [1, 0],
      [1, 1],
    ],
  },
  {
    id: "J",
    label: "redis",
    color: "#5a9bd4",
    matrix: [
      [0, 1],
      [0, 1],
      [1, 1],
    ],
  },
  {
    id: "S",
    label: "mesh",
    color: "#b88cd8",
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
    ],
  },
  {
    id: "Z",
    label: "cron",
    color: "#e06c66",
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
    ],
  },
];

const COLS = 10;
const ROWS = 18;

interface ActivePiece {
  def: PieceDef;
  matrix: number[][];
  x: number;
  y: number;
}

export function mountNodePacker(
  stage: HTMLElement,
  onHud: (hud: ArcadeHudUpdate) => void,
): ArcadeGameInstance {
  stage.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "packer-wrap";

  const boardWrap = document.createElement("div");
  boardWrap.className = "packer-board-wrap";

  const canvas = document.createElement("canvas");
  canvas.className = "packer-canvas";
  canvas.setAttribute("aria-label", "Node Packer cluster bin-packing game");
  boardWrap.appendChild(canvas);

  const side = document.createElement("div");
  side.className = "packer-side";
  side.innerHTML = `
    <div class="packer-stat-box">
      <span class="packer-stat-label">Next Workload</span>
      <strong class="packer-next-label" id="packer-next-name">—</strong>
      <canvas class="packer-next-canvas" id="packer-next-canvas" width="96" height="64"></canvas>
    </div>
    <div class="packer-stat-box">
      <span class="packer-stat-label">Cluster Stats</span>
      <div class="packer-stat-row"><span>Nodes Cleared</span><strong id="packer-lines">0</strong></div>
      <div class="packer-stat-row"><span>Traffic Tier</span><strong id="packer-level">1</strong></div>
    </div>
    <div class="packer-touch-controls" aria-label="Touch controls">
      <button type="button" data-act="left" aria-label="Move left">◀</button>
      <button type="button" data-act="rotate" aria-label="Rotate">↻</button>
      <button type="button" data-act="right" aria-label="Move right">▶</button>
      <button type="button" data-act="down" aria-label="Soft drop">▼</button>
      <button type="button" data-act="drop" class="packer-drop-btn">DROP</button>
    </div>
  `;

  wrap.appendChild(boardWrap);
  wrap.appendChild(side);
  stage.appendChild(wrap);

  const ctx = canvas.getContext("2d");
  const nextCanvas = side.querySelector<HTMLCanvasElement>("#packer-next-canvas");
  const nextCtx = nextCanvas?.getContext("2d") ?? null;
  const nextNameEl = side.querySelector<HTMLElement>("#packer-next-name");
  const linesEl = side.querySelector<HTMLElement>("#packer-lines");
  const levelEl = side.querySelector<HTMLElement>("#packer-level");
  if (!ctx) return { destroy: () => {} };

  let theme = getArcadeTheme();
  let cell = 24;
  let animId = 0;
  let lastTime = performance.now();
  let dropAcc = 0;
  let state: "PLAYING" | "GAMEOVER" = "PLAYING";
  let score = 0;
  let bestScore = 0;
  let lines = 0;
  let level = 1;

  try {
    bestScore = parseInt(localStorage.getItem("node_packer_best") || "0", 10) || 0;
  } catch {
    bestScore = 0;
  }

  let board: (string | null)[][] = [];
  const makeBoard = () =>
    Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => null as string | null));

  const randomPieceDef = () => PIECES[Math.floor(Math.random() * PIECES.length)];
  const cloneMatrix = (m: number[][]) => m.map((r) => [...r]);

  let nextDef = randomPieceDef();
  let current: ActivePiece = {
    def: nextDef,
    matrix: cloneMatrix(nextDef.matrix),
    x: 3,
    y: 0,
  };

  const emitHud = () => {
    onHud({
      primaryLabel: "SCORE",
      primaryValue: String(score),
      secondaryLabel: "BEST",
      secondaryValue: String(bestScore),
      controlsHint: "[← →] Move · [↑] Rotate · [↓] Soft · [SPACE] Hard drop",
      statusHint: "Pack pods into full rows to reclaim node RAM",
    });
    if (linesEl) linesEl.textContent = String(lines);
    if (levelEl) levelEl.textContent = String(level);
  };

  const drawNextPreview = () => {
    if (!nextCtx || !nextCanvas) return;
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    const m = nextDef.matrix;
    const sz = 16;
    const offX = Math.floor((nextCanvas.width - m[0].length * sz) / 2);
    const offY = Math.floor((nextCanvas.height - m.length * sz) / 2);
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        nextCtx.fillStyle = nextDef.color;
        nextCtx.fillRect(offX + c * sz + 1, offY + r * sz + 1, sz - 2, sz - 2);
      }
    }
    if (nextNameEl) nextNameEl.textContent = nextDef.label;
  };

  const collides = (matrix: number[][], px: number, py: number) => {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const nx = px + c;
        const ny = py + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  };

  const spawnPiece = () => {
    const def = nextDef;
    nextDef = randomPieceDef();
    drawNextPreview();
    const matrix = cloneMatrix(def.matrix);
    const x = Math.floor((COLS - matrix[0].length) / 2);
    current = { def, matrix, x, y: 0 };
    if (collides(current.matrix, current.x, current.y)) {
      state = "GAMEOVER";
      if (score > bestScore) {
        bestScore = score;
        try {
          localStorage.setItem("node_packer_best", String(bestScore));
        } catch {}
      }
      emitHud();
    }
  };

  const resetGame = () => {
    board = makeBoard();
    score = 0;
    lines = 0;
    level = 1;
    dropAcc = 0;
    state = "PLAYING";
    nextDef = randomPieceDef();
    spawnPiece();
    emitHud();
  };

  const rotateMatrix = (m: number[][]) => {
    const rows = m.length;
    const cols = m[0].length;
    const out = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out[c][rows - 1 - r] = m[r][c];
      }
    }
    return out;
  };

  const lockPiece = () => {
    for (let r = 0; r < current.matrix.length; r++) {
      for (let c = 0; c < current.matrix[r].length; c++) {
        if (!current.matrix[r][c]) continue;
        const ny = current.y + r;
        const nx = current.x + c;
        if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS) {
          board[ny][nx] = current.def.color;
        }
      }
    }

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((v) => v !== null)) {
        board.splice(r, 1);
        board.unshift(Array.from({ length: COLS }, () => null));
        cleared += 1;
        r += 1;
      }
    }

    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] ?? 800;
      score += pts * level;
      lines += cleared;
      level = 1 + Math.floor(lines / 6);
      if (score > bestScore) {
        bestScore = score;
        try {
          localStorage.setItem("node_packer_best", String(bestScore));
        } catch {}
      }
      emitHud();
    }

    spawnPiece();
  };

  const move = (dx: number, dy: number): boolean => {
    if (state !== "PLAYING") return false;
    if (!collides(current.matrix, current.x + dx, current.y + dy)) {
      current.x += dx;
      current.y += dy;
      return true;
    }
    if (dy > 0) lockPiece();
    return false;
  };

  const rotate = () => {
    if (state !== "PLAYING") return;
    const rotated = rotateMatrix(current.matrix);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(rotated, current.x + kick, current.y)) {
        current.matrix = rotated;
        current.x += kick;
        return;
      }
    }
  };

  const hardDrop = () => {
    if (state === "GAMEOVER") {
      resetGame();
      return;
    }
    let dropped = 0;
    while (!collides(current.matrix, current.x, current.y + 1)) {
      current.y += 1;
      dropped += 1;
    }
    score += dropped * 2;
    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem("node_packer_best", String(bestScore));
      } catch {}
    }
    emitHud();
    lockPiece();
  };

  const syncSize = () => {
    const rect = boardWrap.getBoundingClientRect();
    const maxW = Math.max(180, Math.floor(rect.width || 280));
    const maxH = Math.max(280, Math.floor(rect.height || 440));
    cell = Math.max(14, Math.min(Math.floor(maxW / COLS), Math.floor(maxH / ROWS)));
    const w = cell * COLS;
    const h = cell * ROWS;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const drawBlock = (gx: number, gy: number, color: string, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(gx * cell + 1, gy * cell + 1, cell - 2, cell - 2);
    ctx.strokeStyle = "rgba(15, 22, 19, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(gx * cell + 1.5, gy * cell + 1.5, cell - 3, cell - 3);
    ctx.restore();
  };

  const render = () => {
    const w = cell * COLS;
    const h = cell * ROWS;
    ctx.fillStyle = "#121b17";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(236, 234, 226, 0.06)";
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cell + 0.5, 0);
      ctx.lineTo(c * cell + 0.5, h);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * cell + 0.5);
      ctx.lineTo(w, r * cell + 0.5);
      ctx.stroke();
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const col = board[r]?.[c];
        if (col) drawBlock(c, r, col);
      }
    }

    if (state === "PLAYING") {
      // Ghost silhouette
      let ghostY = current.y;
      while (!collides(current.matrix, current.x, ghostY + 1)) ghostY += 1;
      for (let r = 0; r < current.matrix.length; r++) {
        for (let c = 0; c < current.matrix[r].length; c++) {
          if (current.matrix[r][c]) {
            drawBlock(current.x + c, ghostY + r, current.def.color, 0.22);
          }
        }
      }
      // Active piece
      for (let r = 0; r < current.matrix.length; r++) {
        for (let c = 0; c < current.matrix[r].length; c++) {
          if (current.matrix[r][c]) {
            drawBlock(current.x + c, current.y + r, current.def.color, 1);
          }
        }
      }
    } else {
      ctx.fillStyle = "rgba(18, 27, 23, 0.88)";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.fillStyle = theme.acid;
      ctx.font = `600 12px ${theme.mono}`;
      ctx.fillText("NODE OOMKILLED", w / 2, h / 2 - 24);
      ctx.fillStyle = "#f2f0e9";
      ctx.font = `700 18px ${theme.sans}`;
      ctx.fillText(`Score: ${score}`, w / 2, h / 2 + 4);
      ctx.fillStyle = theme.acid;
      ctx.font = `400 11px ${theme.mono}`;
      ctx.fillText("[SPACE / TAP] Reschedule", w / 2, h / 2 + 34);
      ctx.textAlign = "left";
    }
  };

  const loop = (now: number) => {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    if (state === "PLAYING") {
      const interval = Math.max(0.14, 0.72 - (level - 1) * 0.07);
      dropAcc += dt;
      if (dropAcc >= interval) {
        dropAcc = 0;
        move(0, 1);
      }
    }
    render();
    animId = requestAnimationFrame(loop);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      e.preventDefault();
      move(-1, 0);
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      e.preventDefault();
      move(1, 0);
    } else if (e.code === "ArrowDown" || e.code === "KeyS") {
      e.preventDefault();
      move(0, 1);
    } else if (e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      rotate();
    } else if (e.code === "Space") {
      e.preventDefault();
      hardDrop();
    }
  };

  const onCanvasPointer = () => {
    if (state === "GAMEOVER") resetGame();
  };

  const onTouchBtn = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "left") move(-1, 0);
    else if (act === "right") move(1, 0);
    else if (act === "down") move(0, 1);
    else if (act === "rotate") rotate();
    else if (act === "drop") hardDrop();
  };

  const onTheme = () => {
    theme = getArcadeTheme();
  };

  canvas.addEventListener("pointerdown", onCanvasPointer);
  side.addEventListener("click", onTouchBtn);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("portfolio:theme-change", onTheme);

  resetGame();
  syncSize();
  animId = requestAnimationFrame(loop);

  return {
    resize: syncSize,
    destroy: () => {
      cancelAnimationFrame(animId);
      canvas.removeEventListener("pointerdown", onCanvasPointer);
      side.removeEventListener("click", onTouchBtn);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("portfolio:theme-change", onTheme);
      stage.innerHTML = "";
    },
  };
}
