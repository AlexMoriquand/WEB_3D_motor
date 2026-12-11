// Détails : yeux, texture 3D des brins de poil, ombre de contact au sol (déduite de la forme de l'animal, vue d'en haut).
import { clamp, vnorm, vsub, vscale, m3v } from './maths.js?v=3a843b11ee';

/* ---------- Yeux, moustaches, textures ---------- */
function eyeData(s, S) { // s = +1 ou -1 selon le côté ; S : la forme de l'animal (EYE, RH, h2w)
  const m = v => m3v(S.RH, v[0], v[1], v[2] * s), E = S.EYE;
  return { c: S.h2w(E.c[0], E.c[1], E.c[2] * s), f: m(E.f), u: m(E.u) };
}
function strandTexture() { // texture 3D répétable : distance au poil le plus proche + identifiant du poil
  const S = 96, Cn = 16, vox = S / Cn, pts = new Float32Array(Cn * Cn * Cn * 4), data = new Uint8Array(S * S * S * 2);
  let seed = 1234567; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  let q = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x + 0.5) / vox, fy = (y + 0.5) / vox, fz = (z + 0.5) / vox, cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
    let best = 1e9, id = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const o = (((cx + dx + Cn) % Cn) + Cn * (((cy + dy + Cn) % Cn) + Cn * ((cz + dz + Cn) % Cn))) * 4;
      const ex = cx + dx + pts[o] - fx, ey = cy + dy + pts[o + 1] - fy, ez = cz + dz + pts[o + 2] - fz, d2 = ex * ex + ey * ey + ez * ez;
      if (d2 < best) { best = d2; id = pts[o + 3]; }
    }
    data[q++] = Math.min(255, Math.sqrt(best) / 0.75 * 255); data[q++] = id * 255;
  }
  return { S, data };
}
function groundAO(sdf, R) { // ombre de contact au sol, déduite de la forme de l'animal
  const W = 128, H = 64, data = new Uint8Array(W * H), hs = [0.4, 1.0, 2.0, 3.0], wk = [0.45, 0.3, 0.17, 0.08];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = R[0] + (i + 0.5) / W * R[2], z = R[1] + (j + 0.5) / H * R[3];
    let occ = 0; for (let k = 0; k < 4; k++) occ += wk[k] * clamp(1 - sdf(x, hs[k], z) / hs[k], 0, 1);
    data[i + W * j] = 255 * (1 - clamp(occ * 1.2, 0, 1));
  }
  return { W, H, data };
}

export { eyeData, strandTexture, groundAO };
