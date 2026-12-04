// Construction du maillage à partir de la surface implicite (algorithme « surface nets »).
import { nextFrame, clamp, vnorm, vcross } from '../utils/math.js?v=bcd1dee125';
import * as CAT from './shape.js?v=bcd1dee125';
import { NB, HEAD, NECK, NECK2, JAW, THORAX, LUMBAR, PELVIS, ROOT, CAT_RIG } from './rig.js?v=bcd1dee125';

/* ---------- Maillage (surface nets) ---------- */
const CELL = 0.18;
// sp : la forme (sdf, grad), la peinture du pelage (shade), les poids de peau (skin) et la boîte qui contient l'animal ;
// en option, cell : taille de la grille (un grand animal peut prendre une grille un peu plus large) et smooth : passes de lissage des poids.
const CAT_BOX = [-22.9, -0.71, -8.93, 41, 25.2, 17.9];
// shadeVertex : la peinture du pelage (coat.js pour le tricolore, coat-red.js pour le roux)
const buildKitten = (report, shadeVertex) => buildCreature(report, { sdf: CAT.sdf, grad: CAT.grad, shade: shadeVertex, skin: CAT_RIG.skinWeights, box: CAT_BOX });
async function buildCreature(report, sp) {
  const { sdf, grad, skin } = sp, shadeVertex = sp.shade;
  const h = sp.cell || CELL, [x0, y0, z0, sxB, syB, szB] = sp.box;
  const nx = Math.ceil(sxB / h) + 1, ny = Math.ceil(syB / h) + 1, nz = Math.ceil(szB / h) + 1;
  const vals = new Float32Array(nx * ny * nz);
  const B = 4, margin = (1.5 * 1.7321 * h + 2 * h) * 1.5;
  const nbx = Math.ceil(nx / B), nby = Math.ceil(ny / B), nbz = Math.ceil(nz / B);
  let tick = performance.now();
  // 4.1 on n'évalue finement que les blocs proches de la surface
  for (let bk = 0; bk < nbz; bk++) {
    for (let bj = 0; bj < nby; bj++) for (let bi = 0; bi < nbx; bi++) {
      const d = sdf(x0 + (bi * B + 1.5) * h, y0 + (bj * B + 1.5) * h, z0 + (bk * B + 1.5) * h);
      const i0 = bi * B, j0 = bj * B, k0 = bk * B, i1 = Math.min(nx, i0 + B), j1 = Math.min(ny, j0 + B), k1 = Math.min(nz, k0 + B);
      if (Math.abs(d) > margin) {
        const f = d > 0 ? 1e3 : -1e3;
        for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) { const o = nx * (j + ny * k); for (let i = i0; i < i1; i++) vals[o + i] = f; }
      } else {
        for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) { const o = nx * (j + ny * k), y = y0 + j * h, z = z0 + k * h; for (let i = i0; i < i1; i++) vals[o + i] = sdf(x0 + i * h, y, z); }
      }
    }
    if (performance.now() - tick > 50) { report(0.04 + 0.40 * bk / nbz); await nextFrame(); tick = performance.now(); }
  }
  // 4.2 un sommet par cellule traversée, un quadrilatère par arête traversée
  const cnx = nx - 1, cny = ny - 1, cnz = nz - 1, sy = nx, sz = nx * ny, csy = cnx, csz = cnx * cny;
  const cell = new Int32Array(cnx * cny * cnz).fill(-1);
  let P = new Float32Array(1 << 18), nv = 0, I = new Uint32Array(1 << 20), ni = 0;
  const quad = (a, b, c, d, flip) => {
    if (ni + 6 > I.length) { const t = new Uint32Array(I.length * 2); t.set(I); I = t; }
    if (flip) { I[ni++] = a; I[ni++] = c; I[ni++] = b; I[ni++] = a; I[ni++] = d; I[ni++] = c; }
    else { I[ni++] = a; I[ni++] = b; I[ni++] = c; I[ni++] = a; I[ni++] = c; I[ni++] = d; }
  };
  for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) {
    let o = nx * (j + ny * k), c = cnx * (j + cny * k);
    for (let i = 0; i < cnx; i++, o++, c++) {
      const g0 = vals[o], g1 = vals[o + 1], g2 = vals[o + sy], g3 = vals[o + sy + 1], g4 = vals[o + sz], g5 = vals[o + sz + 1], g6 = vals[o + sz + sy], g7 = vals[o + sz + sy + 1];
      const b0 = g0 < 0, b1 = g1 < 0, b2 = g2 < 0, b3 = g3 < 0, b4 = g4 < 0, b5 = g5 < 0, b6 = g6 < 0, b7 = g7 < 0;
      if (b0 === b1 && b0 === b2 && b0 === b3 && b0 === b4 && b0 === b5 && b0 === b6 && b0 === b7) continue;
      let ax = 0, ay = 0, az = 0, n = 0;
      if (b0 !== b1) { ax += g0 / (g0 - g1); n++; }
      if (b2 !== b3) { ax += g2 / (g2 - g3); ay += 1; n++; }
      if (b4 !== b5) { ax += g4 / (g4 - g5); az += 1; n++; }
      if (b6 !== b7) { ax += g6 / (g6 - g7); ay += 1; az += 1; n++; }
      if (b0 !== b2) { ay += g0 / (g0 - g2); n++; }
      if (b1 !== b3) { ay += g1 / (g1 - g3); ax += 1; n++; }
      if (b4 !== b6) { ay += g4 / (g4 - g6); az += 1; n++; }
      if (b5 !== b7) { ay += g5 / (g5 - g7); ax += 1; az += 1; n++; }
      if (b0 !== b4) { az += g0 / (g0 - g4); n++; }
      if (b1 !== b5) { az += g1 / (g1 - g5); ax += 1; n++; }
      if (b2 !== b6) { az += g2 / (g2 - g6); ay += 1; n++; }
      if (b3 !== b7) { az += g3 / (g3 - g7); ax += 1; ay += 1; n++; }
      if (nv * 3 + 3 > P.length) { const t = new Float32Array(P.length * 2); t.set(P); P = t; }
      P[nv * 3] = x0 + (i + ax / n) * h; P[nv * 3 + 1] = y0 + (j + ay / n) * h; P[nv * 3 + 2] = z0 + (k + az / n) * h;
      cell[c] = nv;
      if (b0 !== b1 && j > 0 && k > 0) quad(nv, cell[c - csy], cell[c - csy - csz], cell[c - csz], !b0);
      if (b0 !== b2 && i > 0 && k > 0) quad(nv, cell[c - csz], cell[c - csz - 1], cell[c - 1], !b0);
      if (b0 !== b4 && i > 0 && j > 0) quad(nv, cell[c - 1], cell[c - 1 - csy], cell[c - csy], !b0);
      nv++;
    }
  }
  report(0.48); await nextFrame();
  // 4.3 on recale chaque sommet sur la surface, on calcule sa normale, puis on le peint
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), fur = new Float32Array(nv * 4), col = new Uint8Array(nv * 4), wts = new Uint8Array(nv * 4), bIdx = new Uint8Array(nv * 4), bW = new Uint8Array(nv * 4);
  const o = {}, e = 0.03;
  tick = performance.now();
  for (let v = 0; v < nv; v++) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const d = sdf(x, y, z); let g = grad(x, y, z, e); const gl2 = (g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) / (16 * e * e) || 1, s = d / gl2 / (4 * e);
    x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
    g = vnorm(grad(x, y, z, e));
    shadeVertex(x, y, z, g[0], g[1], g[2], o);
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nrm[v * 3] = g[0]; nrm[v * 3 + 1] = g[1]; nrm[v * 3 + 2] = g[2];
    fur[v * 4] = o.tip[0]; fur[v * 4 + 1] = o.tip[1]; fur[v * 4 + 2] = o.tip[2]; fur[v * 4 + 3] = o.len;
    col[v * 4] = clamp(o.col[0], 0, 1) * 255; col[v * 4 + 1] = clamp(o.col[1], 0, 1) * 255; col[v * 4 + 2] = clamp(o.col[2], 0, 1) * 255; col[v * 4 + 3] = o.ao * 255;
    wts[v * 4] = o.headW * 255; wts[v * 4 + 1] = clamp(o.tailT, 0, 1) * 255; wts[v * 4 + 2] = o.breath * 255; wts[v * 4 + 3] = clamp(o.skin, 0, 1) * 255;
    sdf(x, y, z); skin(x, y, z, bIdx, bW, v * 4);
    if ((v & 1023) === 0 && performance.now() - tick > 50) { report(0.48 + 0.46 * v / nv); await nextFrame(); tick = performance.now(); }
  }
  // 4.4 sens des triangles : on vérifie sur un échantillon et on retourne tout si besoin
  let acc = 0;
  for (let t = 0; t < Math.min(ni, 9000); t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const fn = vcross([pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]);
    acc += fn[0] * nrm[a] + fn[1] * nrm[a + 1] + fn[2] * nrm[a + 2];
  }
  const idx = I.slice(0, ni);
  if (acc < 0) for (let t = 0; t < ni; t += 3) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  // 4.5 lissage des poids de peau sur le maillage : chaque sommet se rapproche de la moyenne de ses voisins.
  // Les transitions entre os s'étalent sur plusieurs sommets, ce qui évite les plis et les déchirures aux articulations.
  smoothWeights(idx, nv, bIdx, bW, sp.smooth || 4, sp.nb || NB);
  // quelques points du tronc et de la tête, qui serviront à garder le corps au-dessus du sol
  const BODY = new Set(sp.body || [ROOT, PELVIS, LUMBAR, THORAX, NECK, NECK2, HEAD, JAW]), cl = [];
  for (let v = 0; v < nv; v += 37) {
    let w = 0; for (let k = 0; k < 4; k++) if (BODY.has(bIdx[v * 4 + k])) w += bW[v * 4 + k];
    if (w === 255) cl.push(v);
  }
  const cN = cl.length, cPos = new Float32Array(cN * 3), cIdx = new Uint8Array(cN * 4), cW = new Float32Array(cN * 4);
  cl.forEach((v, s) => { for (let k = 0; k < 3; k++) cPos[s * 3 + k] = pos[v * 3 + k]; for (let k = 0; k < 4; k++) { cIdx[s * 4 + k] = bIdx[v * 4 + k]; cW[s * 4 + k] = bW[v * 4 + k] / 255; } });
  return { pos, nrm, fur, col, wts, bIdx, bW, idx, nv, nt: ni / 3, cPos, cIdx, cW, cN };
}

// nb : nombre d'os du squelette (38 pour les animaux, davantage pour l'humain et ses doigts)
function smoothWeights(idx, nv, bIdx, bW, iters, NB) {
  let W = new Float32Array(nv * NB), T = new Float32Array(nv * NB);
  for (let v = 0; v < nv; v++) for (let k = 0; k < 4; k++) W[v * NB + bIdx[v * 4 + k]] += bW[v * 4 + k] / 255;
  const deg = new Float32Array(nv);
  for (let t = 0; t < idx.length; t++) deg[idx[t]] += 2;
  for (let it = 0; it < iters; it++) {
    T.fill(0);
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = idx[t + e] * NB, b = idx[t + (e + 1) % 3] * NB;
      for (let j = 0; j < NB; j++) { const wa = W[a + j], wb = W[b + j]; if (wa) T[b + j] += wa; if (wb) T[a + j] += wb; }
    }
    for (let v = 0; v < nv; v++) { const o = v * NB, d = deg[v] || 1; for (let j = 0; j < NB; j++) T[o + j] = 0.5 * W[o + j] + 0.5 * T[o + j] / d; }
    const sw = W; W = T; T = sw;
  }
  // on garde les 4 os les plus influents
  for (let v = 0; v < nv; v++) {
    const o = v * NB, top = [0, 0, 0, 0], tw = [0, 0, 0, 0];
    for (let j = 0; j < NB; j++) { const w = W[o + j]; if (w > tw[3]) { let k = 3; while (k > 0 && w > tw[k - 1]) { tw[k] = tw[k - 1]; top[k] = top[k - 1]; k--; } tw[k] = w; top[k] = j; } }
    const sum = tw[0] + tw[1] + tw[2] + tw[3] || 1;
    let left = 255;
    for (let k = 0; k < 4; k++) { const b = k < 3 ? Math.floor(tw[k] / sum * 255) : left; bIdx[v * 4 + k] = top[k]; bW[v * 4 + k] = b; left -= b; }
  }
}

// Une autre robe sur le même maillage (le chat roux) : rien à remodeler, on repeint seulement chaque sommet.
function reshade(m, sdf, grad, shadeVertex) {
  const { pos, nv } = m, fur = new Float32Array(nv * 4), col = new Uint8Array(nv * 4), wts = new Uint8Array(nv * 4), o = {};
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], g = vnorm(grad(x, y, z, 0.03));
    shadeVertex(x, y, z, g[0], g[1], g[2], o);
    fur[v * 4] = o.tip[0]; fur[v * 4 + 1] = o.tip[1]; fur[v * 4 + 2] = o.tip[2]; fur[v * 4 + 3] = o.len;
    col[v * 4] = clamp(o.col[0], 0, 1) * 255; col[v * 4 + 1] = clamp(o.col[1], 0, 1) * 255; col[v * 4 + 2] = clamp(o.col[2], 0, 1) * 255; col[v * 4 + 3] = o.ao * 255;
    wts[v * 4] = o.headW * 255; wts[v * 4 + 1] = clamp(o.tailT, 0, 1) * 255; wts[v * 4 + 2] = o.breath * 255; wts[v * 4 + 3] = clamp(o.skin, 0, 1) * 255;
  }
  return { ...m, fur, col, wts };
}

export { CELL, buildKitten, buildCreature, reshade };
