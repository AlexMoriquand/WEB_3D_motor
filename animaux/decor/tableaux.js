// Les tableaux du salon et le tapis persan : tout est peint au pinceau du code sur une seule grande toile
// (un canvas 2D, puis une texture), et chaque toile du décor y lit sa part.
// Le salon ne porte plus de cadres de moulure vides : à leur place, de vrais tableaux encadrés.
// Repère du salon (formes.js) : mur de gauche en x = 140 (il regarde vers -x), mur de droite en x = -220 (vers +x),
// mur du fond en z = 40 (vers -z). Vu de face : sur le mur de gauche la droite est +z, sur celui de droite -z,
// sur le mur du fond -x.
import { ROOM, toW, dirW, rbox, boxes } from './formes.js?v=3a843b11ee';

const ATLAS = 2048;

// le tapis persan, au pied du canapé (à la place du tapis clair)
const RUG = { x0: 52, x1: 122, z0: -140, z1: -50 };

// wall : 'L' | 'R' | 'B' ; c : centre sur le mur (z pour L et R, x pour B) ; y : hauteur du centre ; w, h : taille de la toile
const PAINTINGS = [
  { id: 'paris', wall: 'L', c: -96, y: 80, w: 62, h: 40, frame: 'gilt', paint: paintParis },
  { id: 'chaton', wall: 'L', c: -252, y: 72, w: 36, h: 46, frame: 'gilt', paint: paintCatPortrait },
  { id: 'bouquet', wall: 'L', c: -196, y: 74, w: 30, h: 38, frame: 'wood', paint: paintBouquet },
  { id: 'berger', wall: 'R', c: -252, y: 72, w: 40, h: 50, frame: 'gilt', paint: paintDogNap },
  { id: 'marine', wall: 'R', c: -140, y: 72, w: 50, h: 36, frame: 'wood', paint: paintSea },
  { id: 'nuit', wall: 'R', c: 4, y: 74, w: 38, h: 48, frame: 'black', paint: paintNight },
  { id: 'lavande', wall: 'B', c: -181, y: 72, w: 46, h: 34, frame: 'wood', paint: paintLavender },
  { id: 'formes', wall: 'B', c: -14, y: 88, w: 34, h: 40, frame: 'black', paint: paintAbstract },
];
const FRAME = { gilt: { b: 3.6, d: 2.4 }, wood: { b: 2.4, d: 1.8 }, black: { b: 1.3, d: 1.5 } };

/* ---------- Petits outils de peinture ---------- */
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const lerp = (a, b, t) => a + (b - a) * t;
function grad(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) g.addColorStop(t, c); return g; }
function ell(ctx, x, y, rx, ry, col, rot = 0) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); ctx.fill(); }
function poly(ctx, pts, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fill(); }
// touches de pinceau : de courts traits clairs et sombres, presque transparents, qui donnent le grain de la peinture à l'huile
function strokes(ctx, w, h, n = 1400, a = 0.06, len = 0.025) {
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, an = rnd() * Math.PI, l = (0.4 + rnd()) * len * w;
    ctx.globalAlpha = a * (0.4 + rnd());
    ctx.strokeStyle = rnd() < 0.5 ? '#fff8e8' : '#1a1208';
    ctx.lineWidth = 1 + rnd() * 2.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l * 0.4); ctx.stroke();
  }
  ctx.restore();
}
function vignette(ctx, w, h, k = 0.45) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(20,10,0,${k})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

/* ---------- Les tableaux ---------- */
function paintParis(ctx, w, h) {             // Paris au couchant : ciel orangé, la tour Eiffel, les toits de zinc
  ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#3b3a6e'], [0.35, '#8e5a9b'], [0.6, '#f0846a'], [0.8, '#f9b56b'], [1, '#fbd38d']]); ctx.fillRect(0, 0, w, h);
  const sx = w * 0.3, sy = h * 0.66;
  const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, w * 0.35); g.addColorStop(0, 'rgba(255,236,170,0.95)'); g.addColorStop(0.15, 'rgba(255,214,140,0.6)'); g.addColorStop(1, 'rgba(255,170,110,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ell(ctx, sx, sy, w * 0.045, w * 0.045, '#fff1c4');
  for (let i = 0; i < 6; i++) ell(ctx, w * (0.1 + 0.16 * i + 0.05 * rnd()), h * (0.18 + 0.2 * rnd()), w * (0.08 + 0.06 * rnd()), h * 0.02, `rgba(255,190,170,${0.25 + 0.2 * rnd()})`);
  // la tour
  const tx = w * 0.64, base = h * 0.86, top = h * 0.1, half = w * 0.13, ink = '#2a2036';
  ctx.fillStyle = ink; ctx.beginPath();
  ctx.moveTo(tx - half, base); ctx.quadraticCurveTo(tx - half * 0.32, h * 0.55, tx - w * 0.008, top); ctx.lineTo(tx + w * 0.008, top);
  ctx.quadraticCurveTo(tx + half * 0.32, h * 0.55, tx + half, base); ctx.lineTo(tx + half * 0.62, base);
  ctx.quadraticCurveTo(tx, h * 0.62, tx - half * 0.62, base); ctx.closePath(); ctx.fill();
  for (const [y, k] of [[0.62, 0.55], [0.42, 0.3], [0.24, 0.14]]) ctx.fillRect(tx - half * k, h * y, half * k * 2, h * 0.018);
  ctx.fillRect(tx - 1.5, top - h * 0.06, 3, h * 0.06);
  // les toits
  for (let row = 0; row < 3; row++) {
    const y0 = h * (0.78 + row * 0.07), col = ['#5b5876', '#4a4762', '#3a374f'][row];
    let x = -10;
    while (x < w + 10) {
      const bw = w * (0.08 + 0.08 * rnd()), roof = h * (0.03 + 0.04 * rnd());
      poly(ctx, [[x, h], [x, y0], [x + bw * 0.15, y0 - roof], [x + bw * 0.85, y0 - roof], [x + bw, y0], [x + bw, h]], col);
      for (let c = 0; c < 2; c++) { const cx = x + bw * (0.25 + 0.4 * c); ctx.fillStyle = '#7a4a3a'; ctx.fillRect(cx, y0 - roof - h * 0.025, w * 0.01, h * 0.025); }
      for (let k = 0; k < 3; k++) if (rnd() < 0.55) { ctx.fillStyle = '#ffd27a'; ctx.fillRect(x + bw * (0.2 + 0.25 * k), y0 + h * 0.02, w * 0.012, h * 0.022); }
      x += bw;
    }
  }
  strokes(ctx, w, h, 1600, 0.06);
  vignette(ctx, w, h, 0.35);
}
/* ---------- Le pelage peint : des milliers de petites touches qui suivent le poil ---------- */
// un bruit doux (pour les taches du merle, le moucheté de l'écaille de tortue)
function hash2(i, j) { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v);
}
const fbm = (x, y) => 0.55 * noise2(x, y) + 0.3 * noise2(x * 2.1 + 5, y * 2.1 + 9) + 0.15 * noise2(x * 4.3 + 11, y * 4.3 + 3);
const inE = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rgb = (c, k = 1, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
// une forme (chemin) couverte de poils : la couleur vient de col(x, y), la direction de ang(x, y) ; L : longueur, Wd : épaisseur
function furFill(ctx, path, box, col, ang, n, L, Wd, light) {
  ctx.save(); path(); ctx.clip();
  const [x0, y0, x1, y1] = box;
  ctx.fillStyle = rgb(col((x0 + x1) / 2, (y0 + y1) / 2), 0.8); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // un premier passage serré, à gros grain, puis des poils fins et plus clairs par-dessus
  for (const [nn, ll, ww, al] of [[n * 0.6, L * 0.8, Wd * 1.8, 0.9], [n, L, Wd, 0.75], [n * 0.5, L * 1.15, Wd * 0.55, 0.6]]) {
    ctx.lineCap = 'round';
    for (let i = 0; i < nn; i++) {
      const x = lerp(x0, x1, rnd()), y = lerp(y0, y1, rnd()), a = ang(x, y) + (rnd() - 0.5) * 0.5, l = ll * (0.6 + 0.8 * rnd());
      const sh = light ? light(x, y) : 1;
      ctx.globalAlpha = al; ctx.strokeStyle = rgb(col(x, y), sh * (0.82 + 0.36 * rnd())); ctx.lineWidth = ww * (0.6 + 0.8 * rnd());
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * l * 0.3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
  }
  ctx.restore();
}
function shade(ctx, path, x0, y0, r0, x1, y1, r1, stops) {
  ctx.save(); path(); ctx.clip();
  const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); for (const [t, c] of stops) g.addColorStop(t, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 4000, 4000); ctx.restore();
}

// « Sa Majesté » : le chat écaille de tortue, assis bien droit sur un coussin de velours, une petite couronne de travers,
// dans la lumière chaude d'un portrait d'apparat (fond de draperie vert olive)
function paintCatPortrait(ctx, w, h) {
  const k = w / 100, H = h / k;                                     // l'espace de dessin : 100 de large
  ctx.save(); ctx.scale(k, k);
  // le fond : une draperie sombre, éclairée en haut à gauche
  ctx.fillStyle = grad(ctx, 0, 0, 100, H, [[0, '#4d4b2c'], [0.55, '#2c2c19'], [1, '#17170d']]); ctx.fillRect(0, 0, 100, H);
  const halo = ctx.createRadialGradient(42, 36, 2, 46, 44, 60); halo.addColorStop(0, 'rgba(236,196,120,0.55)'); halo.addColorStop(0.5, 'rgba(160,120,60,0.18)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, 100, H);
  for (let i = 0; i < 7; i++) {                                     // les plis du rideau, à droite
    const x = 70 + i * 5 + rnd() * 2; ctx.fillStyle = grad(ctx, x - 3, 0, x + 3, 0, [[0, 'rgba(0,0,0,0)'], [0.5, i % 2 ? 'rgba(0,0,0,0.35)' : 'rgba(120,110,60,0.22)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(x - 3, 0, 6, H * 0.85);
  }
  ctx.strokeStyle = '#b08a3a'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(100, 8); ctx.quadraticCurveTo(80, 34, 88, 64); ctx.stroke();   // l'embrasse dorée
  ell(ctx, 88, 66, 2.4, 3.6, '#c9a248');
  // la console de bois
  ctx.fillStyle = grad(ctx, 0, 112, 0, H, [[0, '#4a2c18'], [0.2, '#2e1a0e'], [1, '#160c06']]); ctx.fillRect(0, 112, 100, H - 112);
  ctx.fillStyle = 'rgba(255,210,150,0.18)'; ctx.fillRect(0, 112, 100, 1.2);
  // le coussin de velours cramoisi, galon et glands d'or
  const cush = () => { ctx.beginPath(); ctx.moveTo(8, 112); ctx.bezierCurveTo(6, 100, 20, 99, 50, 100); ctx.bezierCurveTo(80, 99, 94, 100, 92, 112); ctx.bezierCurveTo(94, 123, 80, 124, 50, 123); ctx.bezierCurveTo(20, 124, 6, 123, 8, 112); ctx.closePath(); };
  cush(); ctx.fillStyle = grad(ctx, 0, 99, 0, 124, [[0, '#c23048'], [0.45, '#8d1628'], [1, '#3e0610']]); ctx.fill();
  shade(ctx, cush, 30, 103, 1, 40, 108, 40, [[0, 'rgba(255,170,170,0.35)'], [1, 'rgba(255,170,170,0)']]);
  ctx.strokeStyle = '#d4af52'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(8, 112); ctx.bezierCurveTo(20, 115.5, 80, 115.5, 92, 112); ctx.stroke();
  for (const [x, s] of [[8, -1], [92, 1]]) {
    ctx.strokeStyle = '#c9a248'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x, 112); ctx.quadraticCurveTo(x + s * 2, 116, x + s * 1.5, 119); ctx.stroke();
    poly(ctx, [[x + s * 1.5 - 1.3, 119], [x + s * 1.5 + 1.3, 119], [x + s * 1.5 + 2.4, 126], [x + s * 1.5 - 2.4, 126]], '#d4af52');
    ell(ctx, x + s * 1.5, 119, 1.6, 1.3, '#e6c86e');
  }
  // l'écaille de tortue : du noir, du roux en grandes plaques et en moucheture, du blanc au plastron, au museau, aux pattes
  const BLACK = hex('#2e231d'), RED = hex('#c8702c'), CREAM = hex('#e6a35c'), WHITE = hex('#f3ede2');
  const white = (x, y) => inE(x, y, 50, 67, 8.5, 15) || inE(x, y, 50, 47.5, 7.2, 5) || inE(x, y, 50, 52, 4, 3.2) || (y > 101 && x > 40 && x < 60) || (inE(x, y, 50, 41, 1.6, 6) && y > 37);
  const col = (x, y) => {
    if (white(x, y)) return WHITE;
    const n = fbm(x * 0.13, y * 0.13);
    let red = (x < 50 && y < 46 && inE(x, y, 50, 40, 18.5, 16.5)) || inE(x, y, 61, 62, 7, 10) || inE(x, y, 30, 93, 9, 10) || inE(x, y, 72, 103, 6, 4);
    if (!red && n > 0.62) red = true; if (red && n < 0.3) red = false;
    return red ? (fbm(x * 0.3 + 7, y * 0.3) > 0.55 ? CREAM : RED) : BLACK;
  };
  const light = (x, y) => 1.15 - 0.012 * Math.hypot(x - 36, y - 30);
  // le corps (vu de face : le poitrail, les cuisses de part et d'autre, les deux pattes avant)
  const body = () => {
    ctx.beginPath(); ctx.moveTo(40, 50); ctx.bezierCurveTo(33, 62, 24, 78, 21, 94); ctx.bezierCurveTo(19, 104, 26, 109, 34, 108);
    ctx.lineTo(66, 108); ctx.bezierCurveTo(74, 109, 81, 104, 79, 94); ctx.bezierCurveTo(76, 78, 67, 62, 60, 50); ctx.closePath();
  };
  furFill(ctx, body, [18, 46, 82, 110], col, (x, y) => Math.PI / 2 + (x - 50) * 0.02, 2600, 4.2, 1.1, light);
  // les pattes avant, et les pattes blanches
  for (const lx of [44.5, 55.5]) {
    const leg = () => { ctx.beginPath(); ctx.moveTo(lx - 3.6, 84); ctx.bezierCurveTo(lx - 4.4, 92, lx - 4, 100, lx - 4.4, 107); ctx.lineTo(lx + 4.4, 107); ctx.bezierCurveTo(lx + 4, 100, lx + 4.4, 92, lx + 3.6, 84); ctx.quadraticCurveTo(lx, 78, lx - 3.6, 84); ctx.closePath(); };
    furFill(ctx, leg, [lx - 5, 77, lx + 5, 108], (x, y) => y > 99 ? WHITE : col(x, y), () => Math.PI / 2, 300, 3.2, 0.9, light);
    ell(ctx, lx, 107.5, 5.2, 2.6, '#f4efe6'); for (const d of [-2.2, 0, 2.2]) { ctx.strokeStyle = 'rgba(120,100,90,0.6)'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(lx + d * 0.8, 106.3); ctx.lineTo(lx + d, 109.5); ctx.stroke(); }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(50, 82); ctx.lineTo(50, 107); ctx.stroke();
  for (const lx of [44.5, 55.5]) { ctx.strokeStyle = 'rgba(255,214,160,0.28)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(lx - 3.8, 86); ctx.bezierCurveTo(lx - 4.2, 92, lx - 3.8, 99, lx - 4.1, 104); ctx.stroke(); }   // un reflet chaud le long des pattes
  ctx.strokeStyle = 'rgba(255,214,160,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(40, 51); ctx.bezierCurveTo(33, 62, 24, 78, 21.4, 94); ctx.stroke();   // la lumière qui frise le contour, à gauche
  // la queue, enroulée devant les pattes, rousse annelée de noir, au bout noir
  ctx.save(); ctx.globalAlpha = 0.45; ell(ctx, 50, 109.5, 30, 3, '#1a0508'); ctx.restore();
  for (let i = 0; i < 34; i++) {
    const t = i / 33, x = lerp(79, 33, t), y = 105 + Math.sin(t * Math.PI) * 4.5 - t * 1.5;
    const band = Math.sin(t * 19) > 0.35;
    ell(ctx, x, y, 3.4 - 1.2 * t, 2.8 - 0.9 * t, rgb(t > 0.86 ? BLACK : band ? BLACK : t < 0.5 ? RED : CREAM, 0.9 + 0.2 * rnd() + 0.15 * (1 - t)));
  }
  ctx.strokeStyle = 'rgba(255,220,170,0.35)'; ctx.lineWidth = 0.5; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const t = i / 20; ctx.lineTo(lerp(79, 33, t), 105 + Math.sin(t * Math.PI) * 4.5 - t * 1.5 - (2.8 - 0.9 * t)); } ctx.stroke();
  // les oreilles
  for (const s of [-1, 1]) {
    poly(ctx, [[50 + s * 6, 27.5], [50 + s * 17.5, 33], [50 + s * 16, 14]], s < 0 ? rgb(RED) : rgb(BLACK));
    poly(ctx, [[50 + s * 8.5, 28.5], [50 + s * 15.5, 31.5], [50 + s * 15, 18]], '#d98f8c');
    ctx.strokeStyle = 'rgba(250,240,230,0.7)'; ctx.lineWidth = 0.3;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(50 + s * (12 + rnd() * 3), 31); ctx.lineTo(50 + s * (13 + rnd() * 2), 22 + rnd() * 4); ctx.stroke(); }
  }
  // la tête
  const head = () => { ctx.beginPath(); ctx.ellipse(50, 41, 18.5, 16.5, 0, 0, Math.PI * 2); ctx.moveTo(33, 46); ctx.ellipse(50, 49, 17, 9, 0, 0, Math.PI); };
  furFill(ctx, head, [30, 23, 70, 60], col, (x, y) => Math.atan2(y - 47, x - 50) * 0.6 + (x < 50 ? Math.PI : 0) * 0.4 + 0.3, 1500, 3, 0.85, light);
  shade(ctx, head, 38, 30, 2, 50, 42, 26, [[0, 'rgba(255,225,170,0.18)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(10,5,0,0.3)']]);
  shade(ctx, body, 34, 52, 2, 52, 76, 46, [[0, 'rgba(255,225,170,0.15)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(10,5,0,0.45)']]);
  // les yeux verts, en amande, pupilles fendues
  for (const s of [-1, 1]) {
    const ex = 50 + s * 7.2, ey = 40.5;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(s * 0.12);
    ell(ctx, 0, 0, 4.1, 2.9, '#1a1410');
    const ig = ctx.createRadialGradient(-0.6, -0.6, 0.2, 0, 0, 3.4); ig.addColorStop(0, '#d8e27a'); ig.addColorStop(0.55, '#8fb84a'); ig.addColorStop(1, '#4f7a26');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ell(ctx, 0, 0, 0.75, 2.2, '#0c0a08'); ell(ctx, -1.2, -0.9, 0.7, 0.55, 'rgba(255,255,255,0.9)');
    ctx.restore();
  }
  // la truffe rose, la bouche, les moustaches
  poly(ctx, [[47.6, 46.4], [52.4, 46.4], [50, 49.2]], '#d98585'); ell(ctx, 49.2, 46.9, 0.8, 0.4, 'rgba(255,220,220,0.8)');
  ctx.strokeStyle = '#6a4a42'; ctx.lineWidth = 0.45; ctx.beginPath(); ctx.moveTo(50, 49.2); ctx.lineTo(50, 50.6); ctx.quadraticCurveTo(48.4, 52.2, 46.6, 51.2); ctx.moveTo(50, 50.6); ctx.quadraticCurveTo(51.6, 52.2, 53.4, 51.2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.25;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(50 + s * 4, 49 + i * 0.6); ctx.quadraticCurveTo(50 + s * 13, 47 + i * 1.6, 50 + s * 21, 47.5 + i * 2.6); ctx.stroke(); }
  // la petite couronne, de travers
  ctx.save(); ctx.translate(55, 24.5); ctx.rotate(0.28);
  const crown = () => { ctx.beginPath(); ctx.moveTo(-6, 3); ctx.lineTo(-6.4, -3); ctx.lineTo(-3.5, 0); ctx.lineTo(0, -4.5); ctx.lineTo(3.5, 0); ctx.lineTo(6.4, -3); ctx.lineTo(6, 3); ctx.closePath(); };
  crown(); ctx.fillStyle = grad(ctx, -6, 0, 6, 0, [[0, '#8a6420'], [0.35, '#f2d77a'], [0.6, '#c99a36'], [1, '#6e4c14']]); ctx.fill();
  ctx.fillStyle = '#7a5418'; ctx.fillRect(-6, 1.6, 12, 1.4);
  ell(ctx, 0, -0.3, 1, 1, '#c3203a'); ell(ctx, -3.6, 1, 0.7, 0.7, '#2f6fc0'); ell(ctx, 3.6, 1, 0.7, 0.7, '#2f9a5a');
  for (const x of [-6.4, 0, 6.4]) ell(ctx, x, x ? -3.2 : -4.8, 0.7, 0.7, '#fff2c0');
  ctx.restore();
  // la petite plaque de laiton
  ctx.fillStyle = grad(ctx, 34, 0, 66, 0, [[0, '#7a5a1e'], [0.5, '#e0c068'], [1, '#7a5a1e']]); ctx.fillRect(34, 117, 32, 6.2);
  ctx.fillStyle = '#3a2808'; ctx.font = 'italic 700 3.6px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Sa Majesté', 50, 120.2);
  ctx.restore();
  strokes(ctx, w, h, 900, 0.035, 0.018);
  vignette(ctx, w, h, 0.55);
}

// « La sieste » : le berger australien bleu merle couché dans l'herbe d'un pré au couchant, la tête haute,
// le chat écaille roulé en boule qui dort sur son dos, un papillon bleu devant la truffe
function paintDogNap(ctx, w, h) {
  const k = w / 100, H = h / k;
  ctx.save(); ctx.scale(k, k);
  // le ciel du soir, le soleil bas à droite, des nuages roses
  ctx.fillStyle = grad(ctx, 0, 0, 0, 62, [[0, '#7c8fbf'], [0.35, '#e6a98e'], [0.75, '#f6c47e'], [1, '#fbe0a6']]); ctx.fillRect(0, 0, 100, 62);
  const sun = ctx.createRadialGradient(82, 52, 1, 82, 52, 46); sun.addColorStop(0, 'rgba(255,246,206,1)'); sun.addColorStop(0.1, 'rgba(255,226,160,0.8)'); sun.addColorStop(1, 'rgba(255,190,120,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, 100, 70);
  for (let i = 0; i < 9; i++) ell(ctx, 6 + rnd() * 70, 10 + rnd() * 26, 9 + rnd() * 10, 1.2 + rnd() * 1.5, `rgba(255,${190 + rnd() * 40 | 0},${170 + rnd() * 30 | 0},${0.35 + 0.25 * rnd()})`);
  // les collines bleutées, puis le pré
  ctx.fillStyle = '#9aa6a8'; ctx.beginPath(); ctx.moveTo(0, 60); for (let x = 0; x <= 100; x += 5) ctx.lineTo(x, 55 + 3 * Math.sin(x * 0.09) + 2 * Math.sin(x * 0.23)); ctx.lineTo(100, 70); ctx.lineTo(0, 70); ctx.fill();
  ctx.fillStyle = '#7f975c'; ctx.beginPath(); ctx.moveTo(0, 64); for (let x = 0; x <= 100; x += 5) ctx.lineTo(x, 60 + 2.5 * Math.sin(x * 0.07 + 1)); ctx.lineTo(100, H); ctx.lineTo(0, H); ctx.fill();
  ctx.fillStyle = grad(ctx, 0, 60, 0, H, [[0, 'rgba(160,170,80,0.5)'], [0.4, 'rgba(90,120,50,0.3)'], [1, 'rgba(30,50,15,0.75)']]); ctx.fillRect(0, 58, 100, H - 58);
  ctx.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {                                   // l'herbe
    const x = rnd() * 100, y = 62 + rnd() ** 0.7 * (H - 62), l = 1 + (y - 60) * 0.06 * (0.5 + rnd());
    ctx.globalAlpha = 0.6; ctx.strokeStyle = rnd() < 0.3 ? '#c9c26a' : rnd() < 0.5 ? '#5d7f33' : '#3f5f22'; ctx.lineWidth = 0.25 + 0.3 * rnd();
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * l * 0.5, y - l); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 70; i++) { const y = 64 + rnd() ** 0.8 * (H - 66), r = 0.25 + (y - 60) * 0.012; ell(ctx, rnd() * 100, y, r, r * 0.8, ['#fff8ea', '#f5d34a', '#b58fd6', '#f2a0b0'][i % 4]); }
  // le berger : bleu merle (gris bleuté, taches noires), liste et collerette blanches, marques feu aux joues, aux sourcils, aux pattes
  const MERLE = hex('#949eab'), DARK = hex('#2a2c33'), MID = hex('#5e6672'), WHITE = hex('#f2eee6'), TAN = hex('#b8723a');
  const merle = (x, y) => { const n = fbm(x * 0.16 + 3, y * 0.16 + 1); return n > 0.6 ? DARK : n > 0.52 ? MID : MERLE; };
  const dcol = (x, y) => {
    if (inE(x, y, 37, 80, 11, 13) || inE(x, y, 28.5, 69.5, 6.6, 4.6) || (inE(x, y, 32.5, 60, 2.6, 9) && y > 54)) return WHITE;
    if (inE(x, y, 25.5, 63.5, 2.6, 2.2) || inE(x, y, 39, 64.5, 3, 2.4) || inE(x, y, 27.5, 57.6, 1.6, 1) || inE(x, y, 37, 57.6, 1.6, 1)) return TAN;
    return merle(x, y);
  };
  const light = (x, y) => 0.9 + 0.006 * (x - 30) + 0.004 * (70 - y);
  // le corps couché, la cuisse arrière, les pattes avant allongées
  const body = () => { ctx.beginPath(); ctx.moveTo(30, 86); ctx.bezierCurveTo(30, 74, 46, 70, 62, 71); ctx.bezierCurveTo(80, 71, 93, 77, 92, 89); ctx.bezierCurveTo(92, 97, 82, 100, 66, 100); ctx.lineTo(40, 100); ctx.bezierCurveTo(32, 99, 29, 93, 30, 86); ctx.closePath(); };
  furFill(ctx, body, [28, 68, 94, 102], dcol, (x, y) => 0.15 + (y - 80) * 0.03, 3000, 3.2, 1, light);
  const thigh = () => { ctx.beginPath(); ctx.ellipse(79, 90, 12, 9.5, -0.15, 0, Math.PI * 2); };
  furFill(ctx, thigh, [66, 79, 92, 101], (x, y) => y > 96 && x < 76 ? TAN : merle(x, y), (x, y) => Math.atan2(y - 90, x - 79) + 1.6, 700, 3.8, 1, light);
  ctx.strokeStyle = 'rgba(20,22,28,0.35)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.ellipse(79, 90, 12, 9.5, -0.15, 2.2, 3.9); ctx.stroke();
  ell(ctx, 69, 100.5, 5.5, 2.4, rgb(TAN, 0.95)); ell(ctx, 66.5, 101, 3.2, 1.9, rgb(WHITE, 0.95));
  for (const [x0, y0, x1, y1] of [[38, 92, 21, 103], [44, 95, 28, 106]]) {
    const leg = () => { ctx.beginPath(); const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a) * 3.4, ny = Math.cos(a) * 3.4; ctx.moveTo(x0 + nx, y0 + ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.lineTo(x1 - nx, y1 - ny); ctx.lineTo(x0 - nx, y0 - ny); ctx.closePath(); };
    furFill(ctx, leg, [Math.min(x0, x1) - 4, Math.min(y0, y1) - 4, Math.max(x0, x1) + 4, Math.max(y0, y1) + 4], (x, y) => x < x1 + 7 ? WHITE : x < x1 + 11 ? TAN : merle(x, y), () => Math.atan2(y1 - y0, x1 - x0), 380, 3, 0.9, light);
    ell(ctx, x1 - 1, y1 + 0.4, 4, 2.6, '#f4f0e8');
  }
  // la collerette blanche, bien fournie
  const ruff = () => { ctx.beginPath(); ctx.ellipse(36.5, 80, 10, 12.5, 0.15, 0, Math.PI * 2); };
  furFill(ctx, ruff, [25, 66, 49, 94], dcol, (x, y) => Math.PI / 2 + (x - 37) * 0.05, 1100, 3.2, 0.9, light);
  shade(ctx, ruff, 32, 74, 1, 37, 80, 13, [[0, 'rgba(255,240,210,0.1)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(40,40,60,0.3)']]);
  // la tête : les oreilles à demi dressées (la pointe retombe), le crâne, le museau blanc
  for (const [bx, by, tx, ty, s] of [[25, 56.5, 21.5, 49, -1], [40, 55.5, 43.5, 48.5, 1]]) {   // dressées à la base, la pointe repliée vers l'avant
    const ear = () => { ctx.beginPath(); ctx.moveTo(bx - 5, by + 2); ctx.quadraticCurveTo(bx - 3 + s * 1.2, ty + 3, tx, ty); ctx.quadraticCurveTo(bx + 3 + s * 1.2, ty + 3, bx + 5, by + 1.5); ctx.closePath(); };
    furFill(ctx, ear, [Math.min(bx, tx) - 5, ty - 2, Math.max(bx, tx) + 5, by + 3], (x, y) => fbm(x * 0.3, y * 0.3) > 0.45 ? DARK : MID, () => -Math.PI / 2 + s * 0.3, 160, 1.6, 0.6, light);
    ctx.fillStyle = rgb(DARK, 0.8); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + s * 3, ty + 0.6, tx + s * 3.6, ty + 3.6); ctx.quadraticCurveTo(tx + s * 1.6, ty + 3.4, tx - s * 1.2, ty + 3.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,190,0.3)'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + s * 3, ty + 0.6, tx + s * 3.6, ty + 3.6); ctx.stroke();
  }
  const head = () => { ctx.beginPath(); ctx.ellipse(32.5, 61, 11, 10.4, 0, 0, Math.PI * 2); ctx.moveTo(35, 70); ctx.ellipse(28.5, 69, 7, 5, -0.1, 0, Math.PI * 2); };
  ctx.save(); ctx.globalAlpha = 0.3; ell(ctx, 34, 72, 10, 3.4, '#1c1e26'); ctx.restore();
  furFill(ctx, head, [21, 50, 44, 75], dcol, (x, y) => Math.atan2(y - 66, x - 31) * 0.5 + 0.9, 1300, 2.6, 0.8, light);
  shade(ctx, head, 38, 56, 1, 33, 62, 16, [[0, 'rgba(255,220,160,0.22)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(10,10,20,0.25)']]);
  shade(ctx, body, 84, 74, 2, 60, 86, 40, [[0, 'rgba(255,214,150,0.35)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(20,20,40,0.35)']]);
  // un œil bleu, un œil marron (les deux sont fréquents chez le berger australien), la truffe, le sourire, la langue
  for (const [ex, c0, c1] of [[28.4, '#cfe8f7', '#5d9fd0'], [36.6, '#c79a62', '#6b4020']]) {
    ell(ctx, ex, 61, 2.3, 1.9, '#16120f');
    const ig = ctx.createRadialGradient(ex - 0.4, 60.6, 0.1, ex, 61, 1.8); ig.addColorStop(0, c0); ig.addColorStop(1, c1);
    ctx.fillStyle = ig; ctx.beginPath(); ctx.ellipse(ex, 61, 1.8, 1.5, 0, 0, Math.PI * 2); ctx.fill();
    ell(ctx, ex, 61.1, 0.75, 0.75, '#0b0907'); ell(ctx, ex - 0.6, 60.4, 0.45, 0.4, 'rgba(255,255,255,0.95)');
  }
  ell(ctx, 25.4, 67.4, 2.6, 1.9, '#1b1a1e'); ell(ctx, 24.7, 66.8, 0.9, 0.5, 'rgba(160,160,170,0.8)');
  ctx.strokeStyle = '#3a3034'; ctx.lineWidth = 0.55; ctx.beginPath(); ctx.moveTo(25.4, 69.2); ctx.lineTo(25.6, 70.6); ctx.moveTo(22.5, 70.6); ctx.quadraticCurveTo(26.5, 73.6, 32, 70.8); ctx.stroke();
  ctx.fillStyle = '#e07a86'; ctx.beginPath(); ctx.moveTo(25, 71.4); ctx.quadraticCurveTo(26.4, 76.5, 28.6, 75.6); ctx.quadraticCurveTo(30, 74.5, 29.4, 71.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(150,40,60,0.6)'; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(27.2, 72); ctx.lineTo(27.6, 74.6); ctx.stroke();
  // le chat roulé en boule sur le dos du chien, endormi
  const BLACK = hex('#241b16'), RED = hex('#c8702c'), CW = hex('#f1ebe0');
  const ccol = (x, y) => { if (inE(x, y, 56.5, 70.3, 2.6, 1.6)) return CW; const n = fbm(x * 0.3 + 4, y * 0.3 + 8); return n > 0.55 ? RED : n > 0.5 ? hex('#e3a05a') : BLACK; };
  const cat = () => { ctx.beginPath(); ctx.ellipse(66, 66.5, 11.5, 6.2, -0.04, 0, Math.PI * 2); ctx.moveTo(62, 66); ctx.ellipse(57.5, 67.5, 5, 4.2, 0, 0, Math.PI * 2); };
  ctx.save(); ctx.globalAlpha = 0.35; ell(ctx, 66, 72.4, 12.5, 2.4, '#1c1e26'); ctx.restore();   // son ombre sur le dos du chien
  for (const s of [-1, 1]) poly(ctx, [[57.5 + s * 1.3 - 1.8, 64.2], [57.5 + s * 1.3 + 1.8, 64.4], [57.5 + s * 2.6, 60.6]], s < 0 ? rgb(RED) : rgb(BLACK));
  furFill(ctx, cat, [52, 59, 79, 74], ccol, (x, y) => Math.atan2(y - 66.5, x - 66) + Math.PI / 2, 900, 2.2, 0.7, (x, y) => 1 + 0.008 * (x - 60) - 0.01 * (y - 64));
  ctx.strokeStyle = 'rgba(15,10,8,0.55)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.ellipse(66, 66.5, 11.5, 6.2, -0.04, 2.6, 3.4); ctx.stroke();
  for (const x of [55.9, 59.1]) { ctx.strokeStyle = '#1a120e'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.arc(x, 67.2, 0.9, 0.3, Math.PI - 0.3); ctx.stroke(); }   // les yeux fermés
  ell(ctx, 57.5, 69, 0.45, 0.32, '#d98585');
  for (let i = 0; i < 18; i++) { const t = i / 17, a = 0.2 + t * 2.4; ell(ctx, 66 + Math.cos(a) * 10.5, 68.6 + Math.sin(a) * 3.6, 1.7 - 0.5 * t, 1.4 - 0.4 * t, rgb(t > 0.8 ? BLACK : ccol(70 - t * 10, 66))); }   // la queue autour du nez
  ell(ctx, 59.6, 71.2, 1.6, 1.1, rgb(CW));                                            // une patte blanche qui dépasse
  // le papillon bleu
  ctx.save(); ctx.translate(15, 55); ctx.rotate(-0.4);
  for (const s of [-1, 1]) { ell(ctx, s * 1.6, -0.6, 1.8, 1.3, '#4f8fe0', s * 0.5); ell(ctx, s * 1.2, 0.9, 1.1, 0.8, '#2f66b8', -s * 0.4); ell(ctx, s * 1.6, -0.8, 0.6, 0.45, 'rgba(255,255,255,0.7)'); }
  ell(ctx, 0, 0, 0.35, 1.6, '#1a1a22'); ctx.restore();
  ctx.restore();
  strokes(ctx, w, h, 900, 0.035, 0.018);
  vignette(ctx, w, h, 0.4);
}
function paintBouquet(ctx, w, h) {           // bouquet de pivoines et de marguerites dans un vase bleu
  ctx.fillStyle = grad(ctx, 0, 0, w, h, [[0, '#dfe3d6'], [1, '#aab3a0']]); ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7b5232'; ctx.fillRect(0, h * 0.82, w, h * 0.18);
  ctx.strokeStyle = '#3f6b33'; ctx.lineWidth = 3;
  const flowers = [];
  for (let i = 0; i < 11; i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.8, l = h * (0.3 + 0.18 * rnd()); flowers.push([w / 2 + Math.cos(a) * l * 0.8, h * 0.6 + Math.sin(a) * l, i]); }
  for (const [x, y] of flowers) { ctx.beginPath(); ctx.moveTo(w / 2, h * 0.62); ctx.quadraticCurveTo((x + w / 2) / 2, (y + h * 0.6) / 2 + 10, x, y); ctx.stroke(); }
  for (let i = 0; i < 9; i++) ell(ctx, w / 2 + (rnd() - 0.5) * w * 0.55, h * (0.35 + 0.25 * rnd()), w * 0.06, w * 0.025, '#4f7f3e', rnd() * 3);
  for (const [x, y, i] of flowers) {
    if (i % 3) { for (let k = 0; k < 7; k++) ell(ctx, x + (rnd() - 0.5) * w * 0.07, y + (rnd() - 0.5) * w * 0.06, w * 0.05, w * 0.045, ['#e88aa0', '#f2aabb', '#d0607f'][k % 3]); }
    else { for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; ell(ctx, x + Math.cos(a) * w * 0.035, y + Math.sin(a) * w * 0.035, w * 0.03, w * 0.012, '#fbf6ea', a); } ell(ctx, x, y, w * 0.02, w * 0.02, '#e8b83a'); }
  }
  ctx.fillStyle = grad(ctx, w * 0.35, 0, w * 0.65, 0, [[0, '#2c4f86'], [0.45, '#5f8ccc'], [1, '#22406e']]);
  ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.6); ctx.quadraticCurveTo(w * 0.3, h * 0.75, w * 0.38, h * 0.85); ctx.lineTo(w * 0.62, h * 0.85); ctx.quadraticCurveTo(w * 0.7, h * 0.75, w * 0.58, h * 0.6); ctx.closePath(); ctx.fill();
  strokes(ctx, w, h, 1200, 0.05);
  vignette(ctx, w, h, 0.35);
}
function paintSea(ctx, w, h) {               // une marine : voilier, phare, vagues
  ctx.fillStyle = grad(ctx, 0, 0, 0, h * 0.55, [[0, '#6fa3d0'], [1, '#d9e8ef']]); ctx.fillRect(0, 0, w, h * 0.55);
  for (let i = 0; i < 5; i++) { const x = rnd() * w, y = h * (0.1 + 0.25 * rnd()); for (let k = 0; k < 4; k++) ell(ctx, x + k * w * 0.04, y + (rnd() - 0.5) * 8, w * 0.06, h * 0.035, 'rgba(255,255,255,0.75)'); }
  ctx.fillStyle = grad(ctx, 0, h * 0.55, 0, h, [[0, '#2f6e93'], [1, '#173b56']]); ctx.fillRect(0, h * 0.55, w, h * 0.45);
  ctx.strokeStyle = 'rgba(230,245,255,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 70; i++) { const x = rnd() * w, y = h * (0.57 + 0.43 * rnd()), l = w * 0.03 * (0.5 + (y / h)); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 3, x + l, y); ctx.stroke(); }
  poly(ctx, [[w * 0.82, h * 0.55], [w * 0.95, h * 0.55], [w * 0.92, h * 0.45], [w * 0.86, h * 0.47]], '#6b6152');   // le rocher
  ctx.fillStyle = '#f3efe6'; ctx.fillRect(w * 0.875, h * 0.25, w * 0.03, h * 0.21); ctx.fillStyle = '#c9423a'; for (let k = 0; k < 3; k++) ctx.fillRect(w * 0.875, h * (0.28 + 0.06 * k), w * 0.03, h * 0.025);
  ell(ctx, w * 0.89, h * 0.24, w * 0.02, h * 0.02, '#ffe7a0');
  const bx = w * 0.38, by = h * 0.68;                                                 // le voilier
  poly(ctx, [[bx - w * 0.12, by], [bx + w * 0.12, by], [bx + w * 0.09, by + h * 0.06], [bx - w * 0.09, by + h * 0.06]], '#a4362e');
  ctx.fillStyle = '#4a3420'; ctx.fillRect(bx - 1.5, by - h * 0.42, 3, h * 0.42);
  poly(ctx, [[bx + 3, by - h * 0.4], [bx + 3, by - h * 0.03], [bx + w * 0.11, by - h * 0.03]], '#f6f2e8');
  poly(ctx, [[bx - 3, by - h * 0.33], [bx - 3, by - h * 0.03], [bx - w * 0.1, by - h * 0.03]], '#ebe3d2');
  strokes(ctx, w, h, 1500, 0.05);
  vignette(ctx, w, h, 0.3);
}
function paintLavender(ctx, w, h) {          // champs de lavande, un arbre, un mas
  ctx.fillStyle = grad(ctx, 0, 0, 0, h * 0.45, [[0, '#8fc0e6'], [1, '#f6e9c4']]); ctx.fillRect(0, 0, w, h * 0.45);
  ell(ctx, w * 0.8, h * 0.15, w * 0.05, w * 0.05, '#fff6d0');
  poly(ctx, [[0, h * 0.45], [w * 0.3, h * 0.36], [w * 0.65, h * 0.42], [w, h * 0.35], [w, h * 0.5], [0, h * 0.5]], '#8c9a7a');
  ctx.fillStyle = '#c2a86a'; ctx.fillRect(0, h * 0.44, w, h * 0.56);
  const vx = w * 0.55, vy = h * 0.44;
  for (let i = -14; i <= 14; i++) {                                                   // rangées qui filent vers l'horizon
    ctx.fillStyle = i % 2 ? '#7a5ba8' : '#8e6cbf';
    poly(ctx, [[vx + i * 3, vy], [vx + i * 3 + 2.2, vy], [vx + i * w * 0.12 + w * 0.05, h], [vx + i * w * 0.12 - w * 0.02, h]], ctx.fillStyle);
  }
  for (let i = 0; i < 300; i++) { const y = lerp(h * 0.46, h, Math.sqrt(rnd())); ell(ctx, rnd() * w, y, 1 + (y - vy) / h * 4, 1 + (y - vy) / h * 2, rnd() < 0.5 ? '#a888d8' : '#5d4590'); }
  ctx.fillStyle = '#4b3423'; ctx.fillRect(w * 0.2, h * 0.28, 4, h * 0.16);                // l'arbre
  ell(ctx, w * 0.205, h * 0.25, w * 0.08, h * 0.08, '#3f6a33'); ell(ctx, w * 0.24, h * 0.22, w * 0.06, h * 0.06, '#4d7c3c');
  ctx.fillStyle = '#e8d6b0'; ctx.fillRect(w * 0.68, h * 0.36, w * 0.1, h * 0.07);         // le mas
  poly(ctx, [[w * 0.67, h * 0.36], [w * 0.73, h * 0.31], [w * 0.79, h * 0.36]], '#b4553a');
  strokes(ctx, w, h, 1400, 0.05);
  vignette(ctx, w, h, 0.3);
}
function paintNight(ctx, w, h) {             // une nuit d'été : lune, étoiles, tourbillons, cyprès, village
  ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, '#10204f'], [0.6, '#2c4a8a'], [1, '#1b2a4a']]); ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = rnd() * w, y = rnd() * h * 0.55, r = w * (0.05 + 0.12 * rnd());
    ctx.strokeStyle = `rgba(${150 + 60 * rnd()},${190 + 40 * rnd()},255,0.45)`; ctx.lineWidth = 3 + 3 * rnd();
    ctx.beginPath(); ctx.arc(x, y, r, rnd() * 6, rnd() * 6 + 3.5); ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const x = rnd() * w, y = rnd() * h * 0.55, r = 3 + 6 * rnd();
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.5); g.addColorStop(0, 'rgba(255,240,170,0.9)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8); ell(ctx, x, y, r * 0.6, r * 0.6, '#fff4c0');
  }
  ell(ctx, w * 0.8, h * 0.14, w * 0.07, w * 0.07, '#ffe07a'); ell(ctx, w * 0.83, h * 0.12, w * 0.06, w * 0.06, '#1a2c5e');   // le croissant
  poly(ctx, [[0, h * 0.75], [w * 0.3, h * 0.66], [w * 0.6, h * 0.72], [w, h * 0.64], [w, h], [0, h]], '#24355a');
  for (let i = 0; i < 10; i++) {
    const x = w * (0.35 + 0.06 * i), y = h * (0.76 + 0.03 * rnd());
    ctx.fillStyle = '#3e3a4e'; ctx.fillRect(x, y, w * 0.05, h * 0.06); poly(ctx, [[x - 2, y], [x + w * 0.025, y - h * 0.03], [x + w * 0.05 + 2, y]], '#2a2638');
    if (rnd() < 0.7) { ctx.fillStyle = '#ffd56a'; ctx.fillRect(x + w * 0.015, y + h * 0.02, w * 0.012, h * 0.015); }
  }
  ctx.fillStyle = '#0f1a12';                                                          // le cyprès
  ctx.beginPath(); ctx.moveTo(w * 0.18, h); ctx.bezierCurveTo(w * 0.05, h * 0.6, w * 0.2, h * 0.35, w * 0.17, h * 0.12); ctx.bezierCurveTo(w * 0.27, h * 0.4, w * 0.33, h * 0.7, w * 0.28, h); ctx.closePath(); ctx.fill();
  strokes(ctx, w, h, 1500, 0.06);
  vignette(ctx, w, h, 0.35);
}
function paintAbstract(ctx, w, h) {          // une composition : cercles, arcs et traits de couleur sur fond crème
  ctx.fillStyle = '#efe7d6'; ctx.fillRect(0, 0, w, h);
  const cols = ['#d1495b', '#edae49', '#00798c', '#30638e', '#003d5b', '#6a994e'];
  ell(ctx, w * 0.62, h * 0.32, w * 0.24, w * 0.24, '#003d5b'); ell(ctx, w * 0.62, h * 0.32, w * 0.16, w * 0.16, '#edae49'); ell(ctx, w * 0.66, h * 0.3, w * 0.07, w * 0.07, '#d1495b');
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) { ctx.strokeStyle = cols[i % cols.length]; ctx.lineWidth = 2 + 6 * rnd(); ctx.beginPath(); ctx.moveTo(rnd() * w, rnd() * h); ctx.lineTo(rnd() * w, rnd() * h); ctx.stroke(); }
  for (let i = 0; i < 6; i++) ell(ctx, rnd() * w, h * (0.5 + 0.45 * rnd()), w * (0.03 + 0.07 * rnd()), w * (0.03 + 0.07 * rnd()), cols[(i + 2) % cols.length]);
  poly(ctx, [[w * 0.1, h * 0.85], [w * 0.4, h * 0.55], [w * 0.45, h * 0.9]], 'rgba(48,99,142,0.85)');
  ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w * 0.3, h * 0.35, w * 0.18, 3.6, 5.8); ctx.stroke();
  strokes(ctx, w, h, 700, 0.04);
}

/* ---------- Le tapis persan ---------- */
// champ rouge garance semé de petites rosaces, médaillon central bleu nuit à seize lobes, écoinçons, bordure à rosaces et rinceaux
function paintRug(ctx, w, h) {
  const RED = '#8c1c27', NAVY = '#1d2647', CREAM = '#efe1c0', GOLD = '#d8a64a', ROSE = '#c4545a', TEAL = '#2f6b6b';
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, w, h);
  const B = w * 0.12;                                                              // largeur de la bordure
  // bordure principale : rinceau doré et rosaces alternées
  ctx.fillStyle = '#26315a'; ctx.fillRect(w * 0.02, w * 0.02, w * 0.96, h - w * 0.04);
  const rosette = (x, y, r, c1, c2, c3) => { for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ell(ctx, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.42, r * 0.2, c1, a); } ell(ctx, x, y, r * 0.38, r * 0.38, c2); ell(ctx, x, y, r * 0.16, r * 0.16, c3); };
  const along = (x0, y0, x1, y1, n, f) => { for (let i = 0; i <= n; i++) f(lerp(x0, x1, i / n), lerp(y0, y1, i / n), i); };
  ctx.strokeStyle = GOLD; ctx.lineWidth = w * 0.006;
  const vine = (x0, y0, x1, y1, n) => { ctx.beginPath(); for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8), x = lerp(x0, x1, t), y = lerp(y0, y1, t), s = Math.sin(t * n * Math.PI * 2) * B * 0.22; const nx = y1 - y0, ny = x0 - x1, l = Math.hypot(nx, ny); i ? ctx.lineTo(x + nx / l * s, y + ny / l * s) : ctx.moveTo(x + nx / l * s, y + ny / l * s); } ctx.stroke(); };
  const bm = w * 0.02 + B / 2;
  vine(bm, bm, w - bm, bm, 6); vine(bm, h - bm, w - bm, h - bm, 6); vine(bm, bm, bm, h - bm, 8); vine(w - bm, bm, w - bm, h - bm, 8);
  along(bm, bm, w - bm, bm, 6, (x, y, i) => rosette(x, y, B * 0.3, i % 2 ? ROSE : CREAM, NAVY, GOLD));
  along(bm, h - bm, w - bm, h - bm, 6, (x, y, i) => rosette(x, y, B * 0.3, i % 2 ? ROSE : CREAM, NAVY, GOLD));
  along(bm, bm, bm, h - bm, 8, (x, y, i) => rosette(x, y, B * 0.3, i % 2 ? CREAM : ROSE, NAVY, GOLD));
  along(w - bm, bm, w - bm, h - bm, 8, (x, y, i) => rosette(x, y, B * 0.3, i % 2 ? CREAM : ROSE, NAVY, GOLD));
  // galons : crème, rouge
  const band = (m, t, c) => { ctx.strokeStyle = c; ctx.lineWidth = t; ctx.strokeRect(m, m, w - 2 * m, h - 2 * m); };
  band(w * 0.02, w * 0.012, CREAM); band(w * 0.02 + B, w * 0.014, CREAM); band(w * 0.02 + B + w * 0.022, w * 0.02, ROSE);
  // le champ
  const f0 = w * 0.02 + B + w * 0.04;
  ctx.fillStyle = RED; ctx.fillRect(f0, f0, w - 2 * f0, h - 2 * f0);
  ctx.save(); ctx.beginPath(); ctx.rect(f0, f0, w - 2 * f0, h - 2 * f0); ctx.clip();
  ctx.strokeStyle = 'rgba(30,20,40,0.35)'; ctx.lineWidth = 2;                         // treillis en losanges
  const st = w * 0.085;
  for (let k = -20; k < 30; k++) { ctx.beginPath(); ctx.moveTo(f0 + k * st, f0); ctx.lineTo(f0 + k * st + h, f0 + h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(f0 + k * st, f0); ctx.lineTo(f0 + k * st - h, f0 + h); ctx.stroke(); }
  for (let i = 0; i < 14; i++) for (let j = 0; j < 18; j++) {
    const x = f0 + (i + (j % 2) * 0.5) * st, y = f0 + j * st * 0.5 + st * 0.25;
    ell(ctx, x, y, st * 0.13, st * 0.13, j % 3 ? CREAM : GOLD); ell(ctx, x, y, st * 0.06, st * 0.06, NAVY);
  }
  // écoinçons : quarts de médaillon bleu nuit dans les coins du champ
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x = sx ? w - f0 : f0, y = sy ? h - f0 : f0;
    ell(ctx, x, y, w * 0.26, w * 0.24, NAVY); ell(ctx, x, y, w * 0.2, w * 0.18, TEAL); ell(ctx, x, y, w * 0.15, w * 0.13, NAVY);
    for (let k = 0; k < 7; k++) { const a = (k + 0.5) / 7 * Math.PI / 2, dx = sx ? -1 : 1, dy = sy ? -1 : 1; rosette(x + dx * Math.cos(a) * w * 0.175, y + dy * Math.sin(a) * w * 0.155, w * 0.025, CREAM, ROSE, GOLD); }
  }
  ctx.restore();
  // le médaillon central à seize lobes, avec ses deux pendentifs
  const cx = w / 2, cy = h / 2;
  for (const [s, c] of [[1.0, CREAM], [0.92, NAVY], [0.62, TEAL], [0.5, RED], [0.3, NAVY]]) {
    ctx.fillStyle = c; ctx.beginPath();
    for (let i = 0; i <= 160; i++) { const a = i / 160 * Math.PI * 2, r = w * 0.27 * s * (1 + 0.09 * Math.cos(a * 16)) * (1 + 0.25 * Math.abs(Math.sin(a))); const x = cx + Math.cos(a) * r * 0.85, y = cy + Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath(); ctx.fill();
  }
  for (const s of [-1, 1]) { poly(ctx, [[cx - w * 0.06, cy + s * h * 0.29], [cx, cy + s * h * 0.38], [cx + w * 0.06, cy + s * h * 0.29]], NAVY); rosette(cx, cy + s * h * 0.33, w * 0.03, CREAM, ROSE, GOLD); }
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; rosette(cx + Math.cos(a) * w * 0.14, cy + Math.sin(a) * w * 0.17, w * 0.028, k % 2 ? CREAM : GOLD, ROSE, NAVY); }
  rosette(cx, cy, w * 0.08, GOLD, CREAM, RED);
  // laine un peu usée : grain, fils plus clairs et plus sombres
  for (let i = 0; i < 9000; i++) { ctx.globalAlpha = 0.08; ctx.fillStyle = rnd() < 0.5 ? '#fff' : '#000'; ctx.fillRect(rnd() * w, rnd() * h, 2, 1 + 3 * rnd()); }
  ctx.globalAlpha = 1;
}

/* ---------- La grande toile ---------- */
// rangement en étagères : le tapis à gauche, les tableaux autour ; chaque morceau garde une marge (le filtrage ne bave pas)
function layout() {
  const px = 10, out = {}, rects = [];
  const rugW = 1000, rugH = Math.round(rugW * (RUG.z1 - RUG.z0) / (RUG.x1 - RUG.x0));
  out.rug = { x: 4, y: 4, w: rugW, h: rugH };
  let x = rugW + 16, y = 4, row = 0;
  const place = (id, w, h) => {
    if (x + w > ATLAS - 4) { x = rugW + 16; y += row + 12; row = 0; }
    if (y + h > ATLAS - 4 && x >= rugW) { x = 4; y = rugH + 16; row = 0; }      // puis sous le tapis
    out[id] = { x, y, w, h }; x += w + 12; row = Math.max(row, h);
  };
  for (const P of PAINTINGS) place(P.id, Math.round(P.w * px), Math.round(P.h * px));
  return out;
}
const LAYOUT = layout();

function buildArtCanvas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, ATLAS, ATLAS);
  const draw = (r, f) => { seed = 1 + r.x * 7 + r.y * 13; ctx.save(); ctx.translate(r.x, r.y); ctx.beginPath(); ctx.rect(0, 0, r.w, r.h); ctx.clip(); f(ctx, r.w, r.h); ctx.restore(); };
  draw(LAYOUT.rug, paintRug);
  for (const P of PAINTINGS) draw(LAYOUT[P.id], P.paint);
  return cv;
}

/* ---------- Placement sur les murs ---------- */
// repère d'un tableau (local) : centre de la toile, droite (u) et haut (v) vus de face, normale vers la pièce
function frameOf(P) {
  const R = ROOM;
  if (P.wall === 'L') return { c: [R.x1, P.y, P.c], u: [0, 0, 1], n: [-1, 0, 0] };
  if (P.wall === 'R') return { c: [R.x0, P.y, P.c], u: [0, 0, -1], n: [1, 0, 0] };
  return { c: [P.c, P.y, R.z1], u: [-1, 0, 0], n: [0, 0, -1] };
}
// équations (repère monde) qui donnent la coordonnée dans la grande toile : s = U·p + U0, t = V·p + V0
function artPlanes(cL, uL, vL, w, h, r) {
  const C = toW(...cL), U = dirW(...uL), V = dirW(...vL);
  const su = r.w / ATLAS / w, sv = r.h / ATLAS / h, dU = U[0] * C[0] + U[1] * C[1] + U[2] * C[2], dV = V[0] * C[0] + V[1] * C[1] + V[2] * C[2];
  return {
    U: [U[0] * su, U[1] * su, U[2] * su, (r.x + r.w / 2) / ATLAS - dU * su],
    V: [-V[0] * sv, -V[1] * sv, -V[2] * sv, (r.y + r.h / 2) / ATLAS + dV * sv],
  };
}
// les cadres (formes implicites) et les toiles (boîtes) ; add et sdf : ceux de buildCorner (salon.js)
function buildPaintings(add, sdf, PAL) {
  for (const P of PAINTINGS) {
    const F = frameOf(P), fr = FRAME[P.frame], hw = P.w / 2, hh = P.h / 2, b = fr.b, d = fr.d;
    // boîte englobante locale du tableau, collée au mur
    const nx = F.n[0], nz = F.n[2], wallC = nx !== 0 ? F.c[0] : F.c[2];
    const box = (wd, ht, d0, d1) => {                                               // [x0,x1,y0,y1,z0,z1] en local
      const a0 = wallC + (nx || nz) * d0, a1 = wallC + (nx || nz) * d1;
      const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      return nx !== 0 ? [lo, hi, P.y - ht, P.y + ht, P.c - wd, P.c + wd] : [P.c - wd, P.c + wd, P.y - ht, P.y + ht, lo, hi];
    };
    const outer = box(hw + b, hh + b, 0, d), inner = box(hw, hh, -1, d + 1), lip = box(hw + b * 0.45, hh + b * 0.45, 0, d + 0.6);
    const frameSdf = (x, y, z) => {
      let o = rbox(x, y, z, ...outer, P.frame === 'black' ? 0.2 : 0.7);
      if (P.frame === 'gilt') o = Math.min(o, rbox(x, y, z, ...lip, 0.5));          // la baguette intérieure, en relief
      return Math.max(o, -rbox(x, y, z, ...inner, 0.15));
    };
    const ob = box(hw + b + 0.6, hh + b + 0.6, -0.2, d + 1.2);
    const col = P.frame === 'gilt' ? PAL.gold : P.frame === 'wood' ? [0.30, 0.19, 0.11] : [0.06, 0.06, 0.065];
    add('cadre_' + P.id, sdf(frameSdf, [ob[0], ob[2], ob[4]], [ob[1], ob[3], ob[5]], P.frame === 'black' ? 0.2 : 0.28), col, { gloss: P.frame === 'gilt' ? 0.65 : 0.3, pattern: P.frame === 'wood' ? 4 : 0 });
    // la toile, un peu en retrait dans le cadre
    const cv = box(hw + 0.3, hh + 0.3, 0.05, d * 0.45);
    const ar = artPlanes([F.c[0] + nx * d * 0.45, P.y, F.c[2] + nz * d * 0.45], F.u, [0, 1, 0], P.w, P.h, LAYOUT[P.id]);
    add('toile_' + P.id, boxes([cv]), [1, 1, 1], { pattern: 12, art: ar });
  }
}
function rugArt() { return artPlanes([(RUG.x0 + RUG.x1) / 2, 0.5, (RUG.z0 + RUG.z1) / 2], [1, 0, 0], [0, 0, 1], RUG.x1 - RUG.x0, RUG.z1 - RUG.z0, LAYOUT.rug); }

export { PAINTINGS, RUG, buildArtCanvas, buildPaintings, rugArt, LAYOUT };
