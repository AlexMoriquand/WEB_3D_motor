// L'humain : assemble le corps (body.js, provisoire), le squelette (skeleton.js), les animations (motion.js)
// et l'affichage (render.js). main.js le traite comme un personnage de plus : même physique que les animaux
// (marche, course, saut, collisions, F pour s'accroupir), mêmes commandes quand on le dirige.
//
// Pour le remplacer par un modèle 3D : il suffira de fournir à createHuman un maillage déjà rattaché à ces 22 os
// (pos, nrm, col, bIdx, bW, idx) et les positions de ses articulations au repos (voir makeSkeleton).
import { rotY, vnorm, vcross, vsub, clamp } from '../../moteur/maths.js?v=3a843b11ee';
import { buildCreature } from '../../moteur/creature.js?v=3a843b11ee';
import * as BODY from './corps.js?v=3a843b11ee';
import { makeSkeleton, NB, DIGIT_NAMES } from './squelette.js?v=3a843b11ee';
import { createMotion } from './mouvement.js?v=3a843b11ee';
import { createRenderer } from './rendu.js?v=3a843b11ee';

// réglages du personnage, dans la même forme que ceux des animaux (main.js : SPECIES)
// target : point visé par la caméra, camDist / camMax : distance de la caméra quand on le dirige
const HUMAN_SPEC = { walk: 62, run: 170, jump: 76, bodyR: 8, target: [0, 60], gait: { scale: 4.6 }, discs: [3.5, -2.5, 11], camDist: 200, camMax: 700 };
const SKIN_COL = [1, 1, 1];   // la couleur est peinte sur chaque sommet (corps.js : peau, cheveux, t-shirt, jean, baskets)

// Construit le maillage du mannequin provisoire (surface implicite → triangles, poids de peau lissés).
const buildHumanMesh = report => buildCreature(report || (() => {}), { sdf: BODY.sdf, grad: BODY.grad, shade: BODY.shadeVertex, skin: BODY.skinWeights, box: BODY.BOX, cell: 0.3, smooth: 3, nb: NB, body: [] });

/* ---------- vue « squelette seul » : mêmes conventions que render/skeleton.js ---------- */
function place(p, q, r) {
  const ax = vsub(q, p), d = vnorm(ax), ref = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e2 = vnorm(vcross(ref, d)), e1 = vcross(d, e2);
  return new Float32Array([ax[0], ax[1], ax[2], 0, e1[0] * r, e1[1] * r, e1[2] * r, 0, e2[0] * r, e2[1] * r, e2[2] * r, 0, p[0], p[1], p[2], 1]);
}
const ball = (c, r) => new Float32Array([r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, c[0], c[1], c[2], 1]);
function skeletonView(sk) {
  const { B, H, ends } = sk, seg = [], jnt = [];
  const S = (b, p, q, r) => seg.push({ b, P: place(p, q, r) });
  const Jn = (b, c, r, kind = 'joint') => jnt.push({ b, P: ball(c, r), kind });
  // colonne et crâne
  S(B.Hips, H[B.Hips], H[B.Spine], 0.75); S(B.Spine, H[B.Spine], H[B.Spine1], 0.75); S(B.Spine1, H[B.Spine1], H[B.Spine2], 0.75);
  S(B.Spine2, H[B.Spine2], H[B.Neck], 0.7); S(B.Neck, H[B.Neck], H[B.Head], 0.6);
  Jn(B.Head, [0.0, 91.2, 0], 4.6, 'bone'); S(B.Head, [-0.2, 86.6, 0], [4.0, 84.6, 0], 0.9);                 // crâne, mâchoire
  for (const b of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) Jn(B[b], H[B[b]], 1.0);
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right', b = n => B[side + n], z = v => [v[0], v[1], v[2] * s];
    // bassin : aile iliaque, pubis, sacrum
    S(B.Hips, H[B.Hips], z([-1.6, 55.4, 7.0]), 0.6); S(B.Hips, z([-1.6, 55.4, 7.0]), H[b('UpLeg')], 0.6); S(B.Hips, z([3.2, 46.8, 1.4]), H[b('UpLeg')], 0.5);
    S(B.Hips, H[B.Hips], [-4.2, 46.5, 0], 0.55);
    // côtes : des arcs du dos vers le sternum
    for (let i = 0; i < 6; i++) {
      const y = 75 - i * 2.5, rz = 5.6 + 2.6 * Math.sin(Math.PI * (i + 1.5) / 8), bone = i < 3 ? B.Spine2 : B.Spine1;
      let prev = null;
      for (let j = 0; j <= 4; j++) {
        const a = Math.PI * (0.08 + 0.82 * j / 4), pt = [-4.8 * Math.cos(a) - 0.4, y - 1.1 * (1 - Math.cos(a)), s * rz * Math.sin(a)];
        if (prev) S(bone, prev, pt, 0.28);
        prev = pt;
      }
    }
    // épaule : clavicule et omoplate ; bras, avant-bras, main
    S(b('Shoulder'), H[b('Shoulder')], H[b('Arm')], 0.45); S(b('Shoulder'), z([-3.4, 77.0, 6.2]), z([-4.4, 68.5, 4.6]), 0.5);
    S(b('Arm'), H[b('Arm')], H[b('ForeArm')], 0.75); S(b('ForeArm'), H[b('ForeArm')], H[b('Hand')], 0.55);
    // main : les métacarpes jusqu'à la base de chaque doigt, puis les trois phalanges
    for (const d of DIGIT_NAMES) {
      const n = k => b('Hand' + d + k);
      if (n(1) === undefined) continue;
      S(b('Hand'), H[b('Hand')], H[n(1)], d === 'Thumb' ? 0.3 : 0.22);
      S(n(1), H[n(1)], H[n(2)], 0.2); S(n(2), H[n(2)], H[n(3)], 0.17); S(n(3), H[n(3)], ends[side + 'Hand' + d + 'End'] || H[n(3)], 0.15);
      Jn(n(1), H[n(1)], 0.28); Jn(n(2), H[n(2)], 0.24); Jn(n(3), H[n(3)], 0.2);
    }
    // jambe, pied, orteils, talon
    S(b('UpLeg'), H[b('UpLeg')], H[b('Leg')], 0.95); S(b('Leg'), H[b('Leg')], H[b('Foot')], 0.8);
    S(b('Foot'), H[b('Foot')], H[b('ToeBase')], 0.6); S(b('ToeBase'), H[b('ToeBase')], ends[side + 'ToeEnd'], 0.45); S(b('Foot'), H[b('Foot')], [ends[side + 'Heel'][0], 1.2, ends[side + 'Heel'][2]], 0.6);
    for (const n of ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']) Jn(b(n), H[b(n)], n === 'UpLeg' ? 1.5 : n === 'Leg' ? 1.4 : 1.05);
  }
  return { seg, jnt };
}

async function createHuman(gl, opt = {}) {
  const mesh = opt.mesh || await buildHumanMesh(opt.report);
  const skel = makeSkeleton(opt.joints, opt.ends);
  const motion = createMotion(skel, HUMAN_SPEC);
  const R = createRenderer(gl, mesh, skel.NB);
  const yaw = opt.yaw || 0;
  const kit = { x: opt.x || 0, y: 0, z: opt.z || 0, yaw, dx: Math.cos(yaw), dz: -Math.sin(yaw), speed: 0, vy: 0, ground: true, on: -1, phase: 0, air: 0, crouch: 0, crouchV: 0, prep: 0, lean: 0, sit: 0 };
  let groundY = 0;
  const H = {
    kind: 'human', sp: HUMAN_SPEC, kit, mesh, skeleton: skel, B: skel.B, sitTarget: 0, jumpBuf: 0,
    animator: motion, rig: { bones: motion.out.bones }, M: new Float32Array(16), skel: skeletonView(skel), decals: [],
    // une image : squelette animé, place dans le monde, ombres de contact. look : points du monde qu'il peut regarder ;
    // extra : options de motion.js venues des scènes (seat : s'asseoir dans un fauteuil, handR : main droite, lookAt imposé)
    update(dt, look = [], extra = {}) {
      // il regarde le plus proche de ceux qui sont devant lui
      let lookAt = null, best = 1e9;
      const cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw);
      for (const p of look) {
        const dx = p[0] - kit.x, dz = p[2] - kit.z, d = Math.hypot(dx, dz), fwd = (dx * cy - dz * sy) / (d || 1);
        if (d < 320 && fwd > -0.1 && d < best) { best = d; lookAt = p; }
      }
      const r = motion.update(kit, dt, { lookAt, ...extra, lookAt: extra.lookAt || lookAt });
      const Ry = rotY(kit.yaw);
      H.M.set([Ry[0], Ry[3], Ry[6], 0, Ry[1], Ry[4], Ry[7], 0, Ry[2], Ry[5], Ry[8], 0, kit.x, kit.y, kit.z, 1]);
      if (kit.ground) groundY = kit.y;
      const up = clamp(1 - (kit.y - groundY) / 25, 0, 1);
      H.decals = r.feet.map(F => {
        const fd = F.S.footDir, c = Math.cos(F.curYaw), s = Math.sin(F.curYaw);
        const wx = c * fd[0] + s * fd[2], wz = -s * fd[0] + c * fd[2];
        const p = F.cur, k = 0.5 * clamp(1 - F.h / 7, 0, 1) * (F.mode === 'air' ? 0.5 : 1) * up;
        return { c: [p[0] + wx * 3.6, groundY + 0.05, p[1] + wz * 3.6], ax: [wx * 8.5, wz * 8.5, -wz * 4.6, wx * 4.6], k };
      });
      const hp = r.P[skel.B.Hips], hx = kit.x + cy * hp[0] + sy * hp[2], hz = kit.z - sy * hp[0] + cy * hp[2];
      H.decals.push({ c: [hx, groundY + 0.05, hz], ax: [cy * 15, -sy * 15, sy * 12, cy * 12], k: 0.22 * up });
    },
    drawShadow(lightVP) { R.drawShadow(lightVP, H.M, H.rig.bones); },
    // e : { VP, lightVP, cam, light, lightCol, sky, ground }
    draw(e) { R.draw({ ...e, color: SKIN_COL }, H.M, H.rig.bones, H.decals); },
  };
  return H;
}

export { createHuman, buildHumanMesh, HUMAN_SPEC };
