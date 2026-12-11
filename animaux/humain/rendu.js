// Affichage de l'humain : une peau unie, mate et légèrement satinée (aucune texture), déformée par le squelette,
// qui reçoit et projette des ombres, plus une ombre de contact douce sous chaque pied.
// Le maillage attendu : pos, nrm (Float32 ×3), col (octets ×4, l'alpha porte l'occlusion des creux),
// bIdx (4 os par sommet) et bW (leurs poids, octets normalisés), idx (Uint32). Un modèle importé fournira les mêmes tableaux.
import { packBones } from '../../moteur/maths.js?v=3a843b11ee';

const SKIN_VS = nb => `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aBone; layout(location=4) in vec4 aBoneW;
uniform mat4 uVP, uM, uLightVP; uniform mat3x4 uBones[${nb}];
out vec3 vW, vN, vCol; out vec4 vLP; out float vAO;
void main(){
  // chaque os : les trois lignes utiles de sa matrice (mat3x4), pour tenir dans les registres des téléphones avec les doigts
  mat3x4 S = uBones[int(aBone.x)]*aBoneW.x + uBones[int(aBone.y)]*aBoneW.y + uBones[int(aBone.z)]*aBoneW.z + uBones[int(aBone.w)]*aBoneW.w;
  vec4 w = uM*vec4(vec4(aPos,1.0)*S, 1.0);
  vW = w.xyz; vN = mat3(uM)*(vec4(aNrm,0.0)*S); vAO = aCol.a; vCol = pow(aCol.rgb, vec3(2.2));   // couleur peinte sur chaque sommet (sRGB)
  vLP = uLightVP*vec4(vW + normalize(vN)*0.3, 1.0);
  gl_Position = uVP*w;
}`;
const SKIN_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vN, vCol; in vec4 vLP; in float vAO;
uniform sampler2DShadow uShadow;
uniform vec3 uColor, uCam, uLightDir, uLightCol, uSky, uGround;
out vec4 o;
float shadow(vec4 lp, float r){
  vec3 q=lp.xyz/lp.w*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z>1.0) return 1.0;
  float px=r/2048.0, s=0.0;
  s+=texture(uShadow,vec3(q.xy+vec2(-px,-px),q.z)); s+=texture(uShadow,vec3(q.xy+vec2(px,-px),q.z));
  s+=texture(uShadow,vec3(q.xy+vec2(-px,px),q.z));  s+=texture(uShadow,vec3(q.xy+vec2(px,px),q.z));
  s+=texture(uShadow,vec3(q.xy,q.z));
  return s*0.2;
}
void main(){
  vec3 N=normalize(vN), V=normalize(uCam-vW), L=uLightDir, Hh=normalize(L+V);
  float sh=shadow(vLP,1.4);
  float wrap=clamp((dot(N,L)+0.25)/1.25,0.0,1.0);               // lumière un peu enveloppante, comme sur un plâtre mat
  vec3 hemi=mix(uGround,uSky,0.5+0.5*N.y);
  vec3 alb=uColor*vCol;
  vec3 col=alb*(hemi*mix(0.42,1.0,vAO)+uLightCol*wrap*mix(0.22,1.0,sh)*mix(0.65,1.0,vAO));
  // style film d'animation : la lumière traverse un peu la peau (bords chauds) et un liseré doux détache la silhouette
  float sss=pow(1.0-max(dot(N,V),0.0),2.0)*wrap;
  col+=alb*vec3(0.30,0.10,0.05)*sss*uLightCol;
  col+=uLightCol*pow(max(dot(N,Hh),0.0),24.0)*0.10*sh;           // reflet satiné
  float rim=pow(1.0-max(dot(N,V),0.0),3.0);
  col+=(uSky*0.16+uLightCol*0.10)*rim*vAO;                                        // liseré de ciel sur les contours
  col=mix(col,0.6+0.4*tanh((col-0.6)/0.4),step(0.6,col));
  o=vec4(pow(col,vec3(1.0/2.2)),1.0);
}`;
const DEPTH_FS = `#version 300 es
precision mediump float; void main(){}`;
// ombre de contact : un disque sombre et flou posé au sol, multiplié avec ce qui est déjà dessiné
const DECAL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aUV;
uniform mat4 uVP; uniform vec3 uC; uniform vec4 uAx;          // uAx : demi-axes (x, z) du premier et du second axe
out vec2 vUV;
void main(){ vUV=aUV; vec3 p=uC+vec3(uAx.x*aUV.x+uAx.z*aUV.y, 0.0, uAx.y*aUV.x+uAx.w*aUV.y); gl_Position=uVP*vec4(p,1.0); }`;
const DECAL_FS = `#version 300 es
precision highp float;
in vec2 vUV; uniform float uK; out vec4 o;
void main(){ float r=length(vUV); float a=(1.0-smoothstep(0.15,1.0,r))*uK; o=vec4(vec3(1.0-a),1.0); }`;

function createRenderer(gl, mesh, nb) {
  const packed = new Float32Array(nb * 12);
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = (vs, fs) => {
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const pSkin = program(SKIN_VS(nb), SKIN_FS), pDepth = program(SKIN_VS(nb), DEPTH_FS), pDecal = program(DECAL_VS, DECAL_FS);
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  [[mesh.pos, 3, gl.FLOAT, false], [mesh.nrm, 3, gl.FLOAT, false], [mesh.col, 4, gl.UNSIGNED_BYTE, true], [mesh.bIdx, 4, gl.UNSIGNED_BYTE, false], [mesh.bW, 4, gl.UNSIGNED_BYTE, true]].forEach(([d, size, type, norm], loc) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, 0, 0);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const n = mesh.idx.length;
  const quad = gl.createVertexArray(); gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const setSkin = (P, VP, M, bones) => {
    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, VP); gl.uniformMatrix4fv(P.u.uM, false, M);
    gl.uniformMatrix3x4fv(P.u['uBones[0]'], false, packBones(bones, nb, packed));
  };
  return {
    // passe d'ombre : la carte de profondeur vue du soleil (lightVP : repère du monde)
    drawShadow(lightVP, M, bones) {
      setSkin(pDepth, lightVP, M, bones);
      gl.bindVertexArray(v); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
    },
    // e : { VP, lightVP, cam, light, lightCol, sky, ground, color }
    draw(e, M, bones, decals) {
      setSkin(pSkin, e.VP, M, bones);
      gl.uniformMatrix4fv(pSkin.u.uLightVP, false, e.lightVP);
      gl.uniform3fv(pSkin.u.uCam, e.cam); gl.uniform3fv(pSkin.u.uLightDir, e.light); gl.uniform3fv(pSkin.u.uLightCol, e.lightCol);
      gl.uniform3fv(pSkin.u.uSky, e.sky); gl.uniform3fv(pSkin.u.uGround, e.ground); gl.uniform3fv(pSkin.u.uColor, e.color);
      gl.uniform1i(pSkin.u.uShadow, 1);
      gl.bindVertexArray(v); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0);
      if (decals && decals.length) {
        gl.useProgram(pDecal.p); gl.uniformMatrix4fv(pDecal.u.uVP, false, e.VP);
        gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -8); gl.disable(gl.CULL_FACE);
        gl.bindVertexArray(quad);
        for (const d of decals) {
          if (d.k < 0.01) continue;
          gl.uniform3fv(pDecal.u.uC, d.c); gl.uniform4fv(pDecal.u.uAx, d.ax); gl.uniform1f(pDecal.u.uK, d.k);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        gl.enable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);
    },
  };
}

export { createRenderer };
