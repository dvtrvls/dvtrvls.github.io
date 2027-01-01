// ---------- Theme toggle ----------
const root = document.documentElement;
const themeBtn = document.getElementById("theme");
const themeLabel = document.getElementById("theme-label");

function syncThemeLabel() {
  themeLabel.textContent = root.dataset.theme === "dark" ? "Light" : "Dark";
}
syncThemeLabel();

themeBtn.addEventListener("click", () => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  localStorage.setItem("theme", next);
  syncThemeLabel();
  draw();
});

// ---------- Copy email ----------
document.querySelectorAll(".copy").forEach((button) => {
  button.addEventListener("click", async () => {
    const original = button.textContent;
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Press Ctrl+C";
    }
    setTimeout(() => (button.textContent = original), 1600);
  });
});

document.getElementById("year").textContent = new Date().getFullYear();

// ---------- Fig. 01: 2D linear phase portrait (dx/dt = Ax) ----------
// Each preset is a 2x2 matrix [[a, b], [c, d]].
// Eigenvalues are computed directly from trace and determinant:
//   lambda = (tr +/- sqrt(tr^2 - 4*det)) / 2
const SYSTEMS = {
  spiral: [[-0.25, -1], [1, -0.25]],
  center: [[0, -1], [1, 0]],
  saddle: [[0.8, 0.4], [0.4, -0.8]],
  node: [[-0.9, 0.3], [0.3, -0.9]],
};

const canvas = document.getElementById("phase");
const ctx = canvas.getContext("2d");
const eigenEl = document.getElementById("eigen");
const modeButtons = document.querySelectorAll(".mode");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const VIEW_Y = 2.1; // math units from center to top/bottom
let VIEW_X = 4.2;   // recomputed from aspect ratio
let width = 0;
let height = 0;
let mode = "spiral";
let A = SYSTEMS[mode];
let orbits = [];
let phaseT = 0;

const fmt = (n) => n.toFixed(2).replace("-", "\u2212");

function formatEigenvalues([[a, b], [c, d]]) {
  const tr = a + d;
  const det = a * d - b * c;
  const disc = tr * tr - 4 * det;
  if (Math.abs(disc) < 1e-6) {
    return `\u03bb = ${fmt(tr / 2)}`;
  }
  if (disc < 0) {
    const re = tr / 2;
    const im = Math.sqrt(-disc) / 2;
    if (Math.abs(re) < 1e-6) return `\u03bb = \u00b1${fmt(im)}i`;
    return `\u03bb = ${fmt(re)} \u00b1 ${fmt(im)}i`;
  }
  const s = Math.sqrt(disc) / 2;
  const l1 = tr / 2 + s;
  const l2 = tr / 2 - s;
  return `\u03bb = ${fmt(l1)}, ${fmt(l2)}`;
}

// Vector field evaluation: A * [x, y]
function deriv(x, y) {
  return [A[0][0] * x + A[0][1] * y, A[1][0] * x + A[1][1] * y];
}

// Fourth-order Runge-Kutta step (keeps Center orbits accurately closed).
function rk4(x, y, h) {
  const [k1x, k1y] = deriv(x, y);
  const [k2x, k2y] = deriv(x + 0.5 * h * k1x, y + 0.5 * h * k1y);
  const [k3x, k3y] = deriv(x + 0.5 * h * k2x, y + 0.5 * h * k2y);
  const [k4x, k4y] = deriv(x + h * k3x, y + h * k3y);
  return [
    x + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    y + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y),
  ];
}

function integrateOrbit(x0, y0, steps = 220, h = 0.04) {
  const pts = [{ x: x0, y: y0 }];
  let x = x0;
  let y = y0;
  for (let i = 0; i < steps; i++) {
    [x, y] = rk4(x, y, h);
    if (Math.abs(x) > VIEW_X * 1.4 || Math.abs(y) > VIEW_Y * 1.4) break;
    pts.push({ x, y });
  }
  return pts;
}

function seedOrbits() {
  const seeds = [
    [-2.4, 1.3],
    [2.4, -1.3],
    [-1.4, -1.4],
    [1.4, 1.4],
    [0.0, 1.65],
    [0.0, -1.65],
    [-3.1, 0.2],
    [3.1, -0.2],
  ];
  orbits = seeds.map(([x, y]) => integrateOrbit(x, y, mode === "saddle" ? 110 : 260, 0.035));
}

const toX = (x) => ((x + VIEW_X) / (2 * VIEW_X)) * width;
const toY = (y) => ((VIEW_Y - y) / (2 * VIEW_Y)) * height;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  VIEW_X = VIEW_Y * (width / Math.max(height, 1));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  seedOrbits();
  draw();
}

function draw() {
  if (!width) return;
  const css = getComputedStyle(root);
  const ink = css.getPropertyValue("--ink").trim();
  const faint = css.getPropertyValue("--line").trim();
  const subtle = css.getPropertyValue("--ink-3").trim();

  ctx.clearRect(0, 0, width, height);

  // Faint coordinate axes.
  ctx.strokeStyle = faint;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, toY(0));
  ctx.lineTo(width, toY(0));
  ctx.moveTo(toX(0), 0);
  ctx.lineTo(toX(0), height);
  ctx.stroke();

  // Subtle vector field ticks.
  ctx.strokeStyle = faint;
  const gx = 15;
  const gy = 7;
  for (let i = 1; i < gx; i++) {
    for (let j = 1; j < gy; j++) {
      const x = -VIEW_X + (i / gx) * (2 * VIEW_X);
      const y = -VIEW_Y + (j / gy) * (2 * VIEW_Y);
      const [vx, vy] = deriv(x, y);
      const mag = Math.hypot(vx, vy) || 1;
      const len = 6.5;
      const sx = toX(x);
      const sy = toY(y);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (vx / mag) * len, sy - (vy / mag) * len);
      ctx.stroke();
    }
  }

  // Trajectories.
  ctx.lineWidth = 1;
  for (const pts of orbits) {
    if (pts.length < 2) continue;
    ctx.strokeStyle = subtle;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx ? ctx.lineTo(toX(p.x), toY(p.y)) : ctx.moveTo(toX(p.x), toY(p.y))));
    ctx.stroke();

    // Small moving pulse along each trajectory.
    if (!reducedMotion) {
      const pos = Math.floor((phaseT * 42) % pts.length);
      const p = pts[pos];
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.y), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Origin equilibrium marker.
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(toX(0), toY(0), 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function setMode(next) {
  mode = next;
  A = SYSTEMS[mode];
  eigenEl.textContent = formatEigenvalues(A);
  modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  seedOrbits();
  draw();
}

modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

canvas.addEventListener("click", (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * (2 * VIEW_X) - VIEW_X;
  const y = VIEW_Y - ((event.clientY - rect.top) / rect.height) * (2 * VIEW_Y);
  orbits.push(integrateOrbit(x, y, mode === "saddle" ? 110 : 280, 0.035));
  if (orbits.length > 18) orbits.shift();
  draw();
});

function tick() {
  phaseT += 0.016;
  draw();
  requestAnimationFrame(tick);
}

window.addEventListener("resize", resize);
resize();
eigenEl.textContent = formatEigenvalues(A);
if (!reducedMotion) requestAnimationFrame(tick);
