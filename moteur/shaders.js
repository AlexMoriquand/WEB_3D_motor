// Shaders GLSL (WebGL 2).

/* ---------- Shaders ---------- */
const SKIN = `
// Squelette : chaque sommet suit jusqu'à 4 os (indices dans aBone, poids dans aBoneW).
// Chaque os est une matrice mat3x4 : les trois lignes utiles de sa matrice 4x4 (voir packBones dans utils/math.js).
uniform mat3x4 uBones[40]; uniform float uBreath;
void skin(inout vec3 p, inout vec3 n, inout vec3 f, vec4 bi, vec4 bw, vec4 w){
  mat3x4 S = uBones[int(bi.x)]*bw.x + uBones[int(bi.y)]*bw.y + uBones[int(bi.z)]*bw.z + uBones[int(bi.w)]*bw.w;
  p = vec4(p,1.0)*S; n = normalize(vec4(n,0.0)*S); f = normalize(vec4(f,0.0)*S);
  p += n*(uBreath*0.12*w.z);                             // respiration : le flanc et le thorax se gonflent
}`;
const FUR_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aFur; layout(location=4) in vec4 aWts; layout(location=5) in vec4 aBone; layout(location=6) in vec4 aBoneW;
uniform mat4 uVP, uLightVP, uSunVP; uniform float uShells, uFixedH, uFurLen, uDroop;
${SKIN}
out vec3 vRest, vN, vT, vCol, vWorld; out vec4 vLP, vSP; out float vH, vAO, vLen, vSkin;
vec3 shell(vec3 p, vec3 f, float len, float h){ vec3 d=f*(len*h); d.y-=len*h*h*uDroop; return p+d; }
void main(){
  // chaque « couche » est le même maillage, poussé un peu plus loin le long du poil
  float h = uFixedH>=0.0 ? uFixedH : 1.0-float(gl_InstanceID)/uShells;
  vec3 p=aPos, n=aNrm, f=aFur.xyz;
  skin(p,n,f,aBone,aBoneW,aWts);
  float len=aFur.w*uFurLen;
  vec3 wp=shell(p,f,len,h);
  vLP=uLightVP*vec4(shell(p,f,len,max(h,0.7))+n*0.15,1.0);
  vSP=uSunVP*vec4(shell(p,f,len,max(h,0.7))+n*0.25,1.0);
  vRest=aPos; vN=n; vT=normalize(f-vec3(0.0,2.0*h*uDroop,0.0));
  vCol=pow(aCol.rgb,vec3(2.2)); vAO=aCol.a; vH=h; vLen=len; vSkin=aWts.w; vWorld=wp;
  gl_Position=uVP*vec4(wp,1.0);
}`;
const SHADOW_FN = `
float shadow(vec4 lp, float r){
  vec3 q=lp.xyz/lp.w*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z>1.0) return 1.0;
  float px=r/2048.0, s=0.0;
  s+=texture(uShadow,vec3(q.xy+vec2(-px,-px),q.z)); s+=texture(uShadow,vec3(q.xy+vec2(px,-px),q.z));
  s+=texture(uShadow,vec3(q.xy+vec2(-px,px),q.z));  s+=texture(uShadow,vec3(q.xy+vec2(px,px),q.z));
  s+=texture(uShadow,vec3(q.xy,q.z));
  return s*0.2;
}
// carte d'ombres du soleil couchant (salon) : plus large, pénombre plus douce
float shadow2(vec4 lp, float r){
  vec3 q=lp.xyz/lp.w*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z>1.0) return 1.0;
  float px=r/2048.0, s=0.0;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uShadow2,vec3(q.xy+vec2(float(i),float(j))*px,q.z));
  return s/9.0;
}`;
const FUR_FS = `#version 300 es
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
in vec3 vRest, vN, vT, vCol, vWorld; in vec4 vLP, vSP; in float vH, vAO, vLen, vSkin;
uniform sampler3D uStrand; uniform sampler2DShadow uShadow, uShadow2;
uniform vec3 uCam, uLightDir, uLightCol, uSky, uGround, uSun2Dir, uSun2Col; uniform float uDensity, uClay, uRoan;
out vec4 o;
${SHADOW_FN}
vec4 strandAt(vec3 q, float k){
  vec3 p=q*exp2(-k); if(mod(k,2.0)>0.5) p=p.zxy;
  return texture(uStrand,p*0.0625+fract(k*vec3(0.37,0.61,0.13)));
}
void main(){
  bool base = vH<0.0001;
  // un poil = une petite colonne autour d'un point tiré au hasard ; elle s'affine vers la pointe
  // Sa largeur à l'écran reste de quelques pixels : on passe d'un niveau de finesse au suivant selon le zoom.
  vec3 q=vRest*uDensity;
  float fw=max(max(length(dFdx(q)),length(dFdy(q))),1e-4);            // cellules par pixel au niveau le plus fin
  float lod=clamp(log2(fw/0.62),0.0,6.0), l0=floor(lod), f=lod-l0;
  float clump=texture(uStrand,vRest*0.035).r, lenK=0.8+0.4*clump;
  vec4 sa=strandAt(q,l0), sb=strandAt(q,l0+1.0);
  float ta=vH/((0.55+0.45*sa.g)*lenK), tb=vH/((0.55+0.45*sb.g)*lenK);
  float ra=0.80*sqrt(1.0-f)*(1.0-0.92*ta), rb=0.80*sqrt(f)*(1.0-0.92*tb);   // sous-poil dense à la racine, brins séparés vers la pointe
  float wa=fw*exp2(-l0)*0.75, wb=wa*0.5;
  float a1=clamp((ra-sa.r*0.75)/wa+0.5,0.0,1.0)*step(ta,1.0), a2=clamp((rb-sb.r*0.75)/wb+0.5,0.0,1.0)*step(tb,1.0);
  float a=max(a1,a2), rnd=a1>a2?sa.g:sb.g;
  if(base){ a=1.0; rnd=0.5; }
  else if(vLen<0.025||a<0.06) discard;

  vec3 N=normalize(vN), T=normalize(vT), V=normalize(uCam-vWorld), L=uLightDir, Hh=normalize(L+V);
  float sh=shadow(vLP,1.3);
  float wrap=clamp((dot(N,L)+0.5)/1.5,0.0,1.0);
  float depth=mix(0.55,1.0,pow(vH,0.7));                 // les racines restent dans l'ombre des pointes
  vec3 hemi=mix(uGround,uSky,0.5+0.5*N.y);
  vec3 alb=vCol;
  if(base) alb*=mix(mix(0.72,1.0,vSkin),1.0,uClay);
  else alb*=(0.80+0.34*vH)*(0.78+0.44*rnd);
  if(!base&&uRoan>0.0){
    // robe merle : dans le gris, des poils noirs et des poils argentés mêlés (« poivre et sel »), pas dans le blanc ni le feu
    vec3 cs=pow(vCol,vec3(1.0/2.2)); float lum=dot(cs,vec3(0.3,0.59,0.11)), sat=max(cs.r,max(cs.g,cs.b))-min(cs.r,min(cs.g,cs.b));
    float grey=smoothstep(0.84,0.64,lum)*smoothstep(0.14,0.30,lum)*smoothstep(0.16,0.07,sat);
    float r2=fract(rnd*7.31+0.17);
    alb*=mix(1.0,r2<0.26?0.30:(r2>0.84?1.22:1.0),grey*uRoan);
  }
  if(base&&uClay>0.5){ depth=1.0; }
  float shf=mix(0.32,1.0,sh);                               // la fourrure diffuse la lumière : ombres douces
  float fill=0.20*max(dot(N,V),0.0);                        // lumière d'appoint près de l'objectif, comme en studio
  // soleil couchant du salon (uSun2Col vaut zéro dehors) : lumière dorée par la fenêtre, avec sa propre ombre
  float sh2=uSun2Col.r>0.001?shadow2(vSP,1.2):0.0;
  float wrap2=clamp((dot(N,uSun2Dir)+0.45)/1.45,0.0,1.0);
  vec3 col=alb*((hemi*mix(0.66,1.0,vAO)+fill)*mix(0.70,1.0,max(vH,uClay))+uLightCol*wrap*shf*depth+uSun2Col*wrap2*sh2*depth);
  float th=dot(T,Hh);
  col+=uLightCol*pow(max(1.0-th*th,0.0),40.0)*0.10*sh*vH;                      // reflet le long du poil
  float rim=pow(1.0-max(dot(N,V),0.0),2.6);
  col+=alb*(uSky*0.9+uLightCol*0.5*shf)*rim*0.50*vH;                            // duvet à contre-jour
  col+=alb*uSun2Col*rim*0.75*vH*sh2*(0.35+0.65*clamp(-dot(V,uSun2Dir)+0.4,0.0,1.0));   // liseré doré du couchant
  float th2=dot(T,normalize(uSun2Dir+V));
  col+=uSun2Col*pow(max(1.0-th2*th2,0.0),40.0)*0.08*sh2*vH;
  if(base) col+=uLightCol*pow(max(dot(N,Hh),0.0),70.0)*0.45*max(vSkin,uClay*0.25)*sh;  // truffe humide
  col=mix(col,0.6+0.4*tanh((col-0.6)/0.4),step(0.6,col));  // épaule douce : pas de blanc brûlé
  o=vec4(pow(col,vec3(1.0/2.2)),a);
}`;
const VOID_FS = `#version 300 es
precision mediump float; void main(){}`;
const GROUND_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aAO;   // aAO : creux plus sombres (1 si absent)
uniform mat4 uVP, uLightVP, uM, uSunVP, uGardenVP;        // uM : place d'un objet mobile (identité pour le décor fixe)
out vec3 vW, vN; out vec4 vLP, vSP, vGP; out float vAOv;
void main(){ vec4 w=uM*vec4(aPos,1.0); vW=w.xyz; vN=mat3(uM)*aNrm; vAOv=aAO; vec3 n=normalize(vN); vLP=uLightVP*vec4(vW+n*0.05,1.0); vSP=uSunVP*vec4(vW+n*0.12,1.0); vGP=uGardenVP*vec4(vW+n*0.9,1.0); gl_Position=uVP*w; }`;
const GROUND_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vN; in vec4 vLP, vSP, vGP; in float vAOv;
uniform sampler2DShadow uShadow, uShadow2, uShadow3; uniform sampler2D uAO, uAO2;
uniform vec3 uColor, uLightDir, uLightCol, uSky, uGround, uCam, uFog, uEmit; uniform vec4 uAORect, uAORect2; uniform float uGrass, uFabric, uGloss, uPattern, uIndoor; uniform vec3 uLampPos, uLampCol, uWinPos, uWinCol; uniform mat4 uKInv, uKInv2;
// salon au coucher du soleil : soleil bas par la fenêtre (avec sa carte d'ombres), lumière ambiante du soir, bougies
uniform vec3 uSun2Dir, uSun2Col, uAmbLo, uAmbHi, uCandle0, uCandle1; uniform float uDayIn, uCandleK, uAlpha, uVelvet, uMirror;
// les tableaux et le tapis persan : une grande toile peinte (world/tableaux.js) ; uArtU, uArtV donnent la place dans la toile
uniform sampler2D uArt; uniform vec4 uArtU, uArtV;
// les arbres ne cachent pas le personnage : devant lui, dans un rond autour de sa place à l'écran (uCut : centre en pixels,
// rayon en pixels, distance caméra-personnage), ils s'effacent en pointillé fin ; tout près de l'objectif aussi (uNearCut)
uniform vec4 uCut; uniform float uNearCut;
out vec4 o;
${SHADOW_FN}
// carte d'ombres fixe du jardin : les arbres et le salon, sur toute l'étendue du chemin (pénombre large et douce)
float shadow3(vec4 lp){
  vec3 q=lp.xyz/lp.w*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z>1.0) return 1.0;
  float px=1.4/2048.0, s=0.0;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uShadow3,vec3(q.xy+vec2(float(i),float(j))*px,q.z));
  return s/9.0;
}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y); }
// la pelouse : plages plus claires ou plus sombres, et un grain d'herbe de près (aussi au bord du chemin de terre)
vec3 grassAlb(vec3 base, vec2 p, float dist){
  float n=0.5*noise(p*0.06)+0.3*noise(p*0.37+7.0)+0.2*noise(p*1.9+3.0);
  float blades=noise(p*vec2(11.0,7.0))*noise(p.yx*vec2(9.0,13.0)+5.0);
  vec3 a=base*(0.70+0.60*n+0.55*(blades-0.25)*(1.0-smoothstep(40.0,160.0,dist)));
  return mix(a,a*vec3(1.25,1.12,0.55),0.35*noise(p*0.021+11.0));    // touches plus jaunes
}
void main(){
  if(uCut.z>0.0||uNearCut>0.0){
    float dc=length(uCam-vW), a=0.0;
    if(uCut.z>0.0&&dc<uCut.w-4.0){ float r=length(gl_FragCoord.xy-uCut.xy)/uCut.z; a=(1.0-smoothstep(0.55,1.0,r))*smoothstep(uCut.w-4.0,uCut.w-34.0,dc); }
    if(uNearCut>0.0) a=max(a,1.0-smoothstep(uNearCut*0.45,uNearCut,dc));
    float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));   // bruit entrelacé : un pointillé régulier, sans motif
    if(ign<a*0.9) discard;
  }
  vec3 N=normalize(vN);
  float aov=vAOv;
  float sh=shadow(vLP,2.2), ao=1.0;
  if(uIndoor<0.5) sh=min(sh,shadow3(vGP));                // dehors : l'ombre des arbres et du salon
  vec3 lp=(uKInv*vec4(vW,1.0)).xyz;                      // position dans le repère de l'animal : l'ombre de contact le suit
  vec2 uv=(lp.xz-uAORect.xy)/uAORect.zw;
  if(N.y>0.5&&abs(lp.y)<0.5&&uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0) ao=texture(uAO,uv).r;
  lp=(uKInv2*vec4(vW,1.0)).xyz;                          // le second animal
  uv=(lp.xz-uAORect2.xy)/uAORect2.zw;
  if(N.y>0.5&&abs(lp.y)<0.5&&uv.x>0.0&&uv.x<1.0&&uv.y>0.0&&uv.y<1.0) ao*=texture(uAO2,uv).r;
  vec3 hemi=mix(uGround,uSky,0.5+0.5*N.y);
  vec3 V=uCam-vW; float dist=length(V); V/=dist;
  vec3 alb=uColor;
  if(uGrass>0.5) alb=grassAlb(alb,vW.xz,dist);
  if(uFabric>0.5){                                        // tissu : léger grain tissé, lumière enveloppante, pas de reflet brillant
    float w=noise(vW.xy*vec2(3.1,2.3)+vW.z*1.7)*noise(vW.zy*vec2(2.7,3.3)+vW.x*1.3);
    alb*=0.90+0.22*w;
  }
  if(uPattern>0.5&&uPattern<1.5&&N.y>0.5){               // parquet en point de Hongrie : lames coupées à 45°, rangées en chevrons
    float W=13.0, cq=vW.z/W, col_=floor(cq), fx=fract(cq), sg=mod(col_,2.0)<1.0?1.0:-1.0;
    float sd=vW.x+sg*(fx-0.5)*W, pw=5.2, id=floor(sd/pw), fs=fract(sd/pw);
    float tone=hash(vec2(col_,id));
    alb*=0.80+0.30*tone;
    float along=(vW.z*0.7071-sg*vW.x*0.7071);
    alb*=0.91+0.15*noise(vec2(along*0.22+id*7.3,sd*2.6));
    alb*=0.96+0.06*noise(vec2(along*2.1,sd*0.9+col_*3.0));
    float seam=min(min(fx,1.0-fx)*W,min(fs,1.0-fs)*pw*0.7071);
    alb*=mix(0.70,1.0,smoothstep(0.03,0.17,seam));
  }
  if(uPattern>1.5&&uPattern<2.5){                         // enduit des murs : un grain à peine visible
    alb*=0.975+0.035*noise(vW.xy*0.35+vW.zy*0.35)+0.02*noise(vW.zy*2.7+vW.xy*2.7);
  }
  if(uPattern>2.5&&uPattern<3.5){                         // tapis en laine : maille fine et bordure plus sombre
    float k=noise(vW.xz*2.4)*noise(vW.zx*3.1+2.0);
    alb*=0.88+0.24*k;
  }
  if(uPattern>3.5&&uPattern<4.5){ alb*=0.9+0.16*noise(vec2(vW.x*0.25,vW.z*2.6)); }   // bois des meubles
  if(uPattern>4.5&&uPattern<5.5){                         // sisal : spires de corde serrées, fibres
    float r=fract(vW.y*1.3+0.15*noise(vW.xz*0.8));
    alb*=0.72+0.34*smoothstep(0.0,0.45,r)*smoothstep(1.0,0.55,r);
    alb*=0.88+0.22*noise(vec2(vW.x*4.0+vW.z*4.0,vW.y*11.0));
  }
  if(uPattern>5.5&&uPattern<6.5){                         // pelote de laine : brins enroulés dans tous les sens
    float k=sin(dot(vW,vec3(5.3,7.1,-3.7))*1.7)*sin(dot(vW,vec3(-4.1,3.3,6.9))*1.9);
    alb*=0.80+0.28*abs(k);
  }
  if(uPattern>6.5&&uPattern<7.5){                         // marbre blanc veiné de gris
    float n=noise(vec2(vW.z*0.09+vW.x*0.05,vW.y*0.11))*2.0+noise(vec2(vW.y*0.4,vW.z*0.33))*0.6;
    float v=1.0-smoothstep(0.0,0.10,abs(sin((vW.z*0.05+vW.y*0.035+n)*5.0)));
    alb=mix(alb,alb*vec3(0.62,0.61,0.64),v*0.55);
    alb*=0.97+0.05*noise(vW.zy*1.7);
  }
  if(uPattern>7.5&&uPattern<8.5){                         // chemin de terre battue : il se perd dans l'herbe sur un bord irrégulier
    float edge=aov; aov=1.0;
    float ragged=edge+0.30*(noise(vW.xz*0.09)-0.5)+0.16*(noise(vW.xz*0.45+3.0)-0.5);
    float m=smoothstep(0.30,0.62,ragged);
    vec2 p=vW.xz;
    float n=0.55*noise(p*0.05)+0.3*noise(p*0.23+4.0)+0.15*noise(p*1.1);
    vec3 dirt=alb*(0.78+0.42*n);
    dirt=mix(dirt,dirt*vec3(0.72,0.66,0.60),smoothstep(0.55,0.8,noise(p*0.03+9.0))*0.7);      // plaques plus sombres, encore humides
    dirt=mix(dirt,dirt*vec3(1.22,1.16,1.06),smoothstep(0.6,1.0,edge)*0.35*noise(p*0.08+2.0));  // terre tassée et plus claire au milieu
    // gravillons : de petits cailloux clairs et ronds, posés au hasard dans une grille
    vec2 g=p*0.42, gi=floor(g), gf=fract(g)-0.5; float hs=hash(gi);
    vec2 o2=vec2(hash(gi+3.1),hash(gi+7.7))-0.5;
    float peb=(1.0-smoothstep(0.08,0.15+0.07*hs,length(gf-o2*0.5)))*step(0.80,hs)*(1.0-smoothstep(120.0,300.0,dist));
    dirt=mix(dirt,(dirt*1.5+vec3(0.05,0.045,0.04))*(0.85+0.3*hs),peb*0.55);
    dirt*=0.93+0.10*noise(p*3.7);                                                         // grain fin
    // l'herbe reprend sur le bord : même herbe que la pelouse, un peu foulée
    vec3 grass=grassAlb(vec3(0.1056,0.3497,0.0432),p,dist)*mix(0.86,1.0,1.0-smoothstep(0.2,0.6,ragged));
    alb=mix(grass,dirt,m);
    N=normalize(N+vec3(noise(p*0.8)-0.5,0.0,noise(p*0.8+5.0)-0.5)*0.12*m);                  // petites bosses de la terre
  }
  if(uPattern>8.5&&uPattern<9.5){                         // écorce : sillons verticaux irréguliers, mousse claire au pied
    float a=atan(vN.z,vN.x);
    float f=noise(vec2(a*9.0,vW.y*0.06))*0.6+noise(vec2(a*23.0,vW.y*0.2))*0.4;
    alb*=0.70+0.50*f;
    alb=mix(alb,vec3(0.24,0.30,0.14),0.45*(1.0-smoothstep(4.0,22.0,vW.y))*noise(vW.xz*0.4));
  }
  if(uPattern>9.5&&uPattern<10.5){                        // feuillage : touffes plus claires au soleil, creux plus sombres et bleutés
    float k=noise(vW.xz*0.21+vW.y*0.13)*noise(vW.zy*0.33+vW.x*0.07);
    alb*=0.78+0.55*k;
    // petites touffes de feuilles : la normale bouge par plaques, et un grain de feuilles plus claires et plus sombres
    vec3 q=vW*0.42, pn=vec3(noise(q.xy+3.1),noise(q.yz+7.7),noise(q.zx+1.3))-0.5;
    N=normalize(N+pn*0.85*(1.0-smoothstep(250.0,700.0,dist)));
    float leaf=noise(vW.xz*1.4+vW.y*0.9)*noise(vW.zy*1.2+vW.x*0.8);
    alb*=mix(1.0,0.72+0.62*leaf,1.0-smoothstep(150.0,500.0,dist));
    alb=mix(alb,alb*vec3(1.18,1.10,0.70),0.4*noise(vW.xy*0.05+vW.z*0.02));
    alb*=mix(0.55,1.0,aov);
  }
  if(uPattern>10.5&&uPattern<11.5){                       // litière : grains fins, quelques grains plus clairs ou plus sombres
    vec2 g=vW.xz*2.3, gi=floor(g); float hs=hash(gi);
    alb*=0.86+0.22*noise(vW.xz*1.7)+0.10*(hs-0.5);
    alb*=0.93+0.12*noise(vW.xz*6.0+vW.y);
    N=normalize(N+vec3(noise(g)-0.5,0.0,noise(g+3.7)-0.5)*0.35);
  }
  if(uPattern>12.5&&uPattern<13.5){                       // béton lissé du skatepark : nuages de teinte, grain fin, petits gravillons, traces de roues
    vec2 p=vW.xz+vW.y*vec2(0.7,0.3)+vec2(vW.y*0.4,0.0)*(1.0-abs(N.y));
    alb*=0.88+0.20*(0.55*noise(p*0.045)+0.30*noise(p*0.23+2.0)+0.15*noise(p*1.6));
    alb*=0.95+0.07*noise(p*6.1+vW.y*3.0);
    float g=noise(p*3.7+11.0); alb*=1.0-0.10*smoothstep(0.78,0.92,g)+0.06*smoothstep(0.80,0.95,noise(p*4.3-5.0));
    if(N.y>0.5){ float tr=noise(vec2(vW.x*0.035,vW.z*0.9)); alb*=1.0-0.07*smoothstep(0.62,0.8,tr); }   // traces de gomme dans le sens de la piste
  }
  if(uPattern>11.5&&uPattern<12.5){                       // tableau ou tapis peint : la couleur vient de la grande toile
    vec2 t=vec2(dot(uArtU,vec4(vW,1.0)),dot(uArtV,vec4(vW,1.0)));
    alb*=pow(texture(uArt,t).rgb,vec3(2.2));
  }
  float ndl=uFabric>0.5?clamp((dot(N,uLightDir)+0.25)/1.25,0.0,1.0):max(dot(N,uLightDir),0.0);
  vec3 col=alb*(hemi*mix(0.5,1.0,ao)*aov+uLightCol*ndl*sh*mix(0.55,1.0,aov));
  if(uIndoor>0.5){
    // Salon au coucher du soleil : le soleil bas entre par la porte-fenêtre (carte d'ombres à part : barreaux du
    // garde-corps, petits bois, rideaux, meubles et animaux), la lumière du soir baigne la pièce de rose et de mauve,
    // la lampe et les bougies réchauffent les coins. Il reste un peu du jour de dehors (uDayIn).
    float sun=clamp((dot(N,uLightDir)+0.5)/1.5,0.0,1.0)*mix(0.42,1.0,sh);
    float occl=mix(0.30,1.0,aov)*mix(0.55,1.0,ao);
    vec3 amb=mix(uAmbLo,uAmbHi,0.5+0.5*N.y)*occl;
    float s2=shadow2(vSP,1.6);
    float n2=uFabric>0.5?clamp((dot(N,uSun2Dir)+0.2)/1.2,0.0,1.0):max(dot(N,uSun2Dir),0.0);
    vec3 sunset=uSun2Col*n2*s2;
    vec3 Lw=uWinPos-vW; float dw=length(Lw); Lw/=dw;
    vec3 win=uWinCol*clamp((dot(N,Lw)+0.35)/1.35,0.0,1.0)*(1.0/(1.0+dw*dw/5000.0))*occl;
    vec3 Lp=uLampPos-vW; float dl=length(Lp); Lp/=dl;
    vec3 lamp=uLampCol*clamp((dot(N,Lp)+0.3)/1.3,0.0,1.0)*(1.0/(1.0+dl*dl/1400.0))*mix(0.5,1.0,aov);
    vec3 cand=vec3(0.0);
    for(int i=0;i<2;i++){ vec3 Lc=(i==0?uCandle0:uCandle1)-vW; float dc=length(Lc); cand+=vec3(1.0,0.58,0.24)*uCandleK*clamp((dot(N,Lc/dc)+0.3)/1.3,0.0,1.0)/(1.0+dc*dc/90.0); }
    col=alb*(amb+uLightCol*uDayIn*sun*mix(0.6,1.0,aov)+sunset+win+lamp+cand);
    // reflet du couchant sur le vernis du parquet, le marbre, le laiton
    float shin=uPattern>0.5&&uPattern<1.5?0.16:0.03+0.35*uGloss;
    col+=uSun2Col*pow(max(dot(N,normalize(uSun2Dir+V)),0.0),uPattern>0.5&&uPattern<1.5?22.0:60.0)*s2*shin;
    col+=uLightCol*uDayIn*pow(max(dot(N,normalize(uLightDir+V)),0.0),40.0)*0.05*sh*(0.3+uGloss);
    if(uVelvet>0.5){ float rim=pow(1.0-max(dot(N,V),0.0),2.5); col+=alb*(amb*1.4+sunset*0.8+lamp*0.6)*rim*0.9; }   // velours : il s'éclaire sur la tranche
    if(uMirror>0.5){                                       // miroir ancien : il renvoie la lumière tiède de la pièce, un peu piqué
      vec3 R=reflect(-V,N);
      vec3 env=mix(uAmbLo*1.3,uAmbHi*1.5,0.5+0.5*R.y)+uSun2Col*0.22*smoothstep(-0.2,0.8,R.y*0.3+0.5)+uLampCol*0.12;
      float spot=noise(vW.zy*0.9)*noise(vW.zy*3.1);
      col=mix(alb*0.25,env*0.75,0.85)*(0.92-0.25*spot);
    }
  }
  else if(uGrass<0.5&&uFabric<0.5) col+=uLightCol*pow(max(dot(N,normalize(uLightDir+V)),0.0),120.0)*0.2*sh;
  if(uGloss>0.0&&uIndoor<0.5||uGloss>0.5){                                         // matière vernie (lettres, vitre) : reflet net et liseré de ciel sur les bords
    col+=uLightCol*pow(max(dot(N,normalize(uLightDir+V)),0.0),60.0)*0.9*uGloss*mix(0.4,1.0,sh);
    col+=uSky*pow(1.0-max(dot(N,V),0.0),3.0)*0.6*uGloss;
  }
  col+=uEmit;                                             // lumière propre (diodes, écran)
  col=mix(col,uFog,smoothstep(260.0,1500.0,dist)*mix(1.0,0.75,smoothstep(20.0,200.0,vW.y)));   // au loin, le sol se fond dans le ciel (les cimes un peu moins)
  o=vec4(pow(col,vec3(1.0/2.2)),uAlpha);
}`;
const EYE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aDir;
uniform mat4 uVP; uniform vec3 uCenter; uniform float uRadius;
out vec3 vDir, vW;
void main(){ vDir=aDir; vW=uCenter+aDir*uRadius; gl_Position=uVP*vec4(vW,1.0); }`;
const EYE_FS = `#version 300 es
precision highp float;
in vec3 vDir, vW;
uniform vec3 uGaze, uGR, uGU, uLidU, uLidU0, uLidL, uCam, uLightDir, uLightCol, uSky, uGround, uLidCol, uRimCol, uBoxDir, uBoxX, uBoxY, uIris1, uIris2, uIris3, uSplit; uniform float uLid; uniform vec2 uPupil;
out vec4 o;
void main(){
  vec3 N=normalize(vDir), V=normalize(uCam-vW);
  float su=dot(N,uLidU), sl=dot(N,uLidL), ndl=max(dot(N,uLightDir),0.0);
  vec3 hemi=mix(uGround,uSky,0.5+0.5*N.y);
  if(uLid>0.5){                                          // coque des paupières : bord net, liseré sombre
    float su0=dot(N,uLidU0), e, al=1.0;                   // su0 : paupière au repos, su : paupière en mouvement
    if(su0<0.0&&sl<0.0){ if(su<0.0) discard; e=su; }      // la paupière qui descend pendant un clignement
    else { e=max(su0,sl); if(e>0.19) discard; al=1.0-smoothstep(0.11,0.19,e); }   // au repos, seul le bord est lisse, le reste est poilu
    float wrap=clamp((dot(N,uLightDir)+0.5)/1.5,0.0,1.0);
    float grain=fract(sin(dot(floor(N.xy*140.0)+floor(N.z*140.0),vec2(12.9898,78.233)))*43758.5453);
    vec3 c=mix(uRimCol,uLidCol*(0.90+0.16*grain),smoothstep(0.02,0.12,e))*(hemi*0.85+uLightCol*wrap*0.85);
    o=vec4(pow(c,vec3(1.0/2.2)),al); return;
  }
  if(su>0.0||sl>0.0){ o=vec4(0.05,0.035,0.03,1.0); return; }   // sous la paupière
  vec2 uv=vec2(dot(N,uGR),dot(N,uGU));
  float r=length(uv)/0.86, ang=atan(uv.y,uv.x);
  float fib=0.5+0.5*sin(ang*41.0+3.0*sin(ang*13.0+r*4.0));
  vec3 iris=mix(uIris1,uIris2,smoothstep(0.45,0.98,r));     // vert doré pour le chat ; chez le berger, un œil bleu et un œil noisette
  // œil « fendu » : un secteur d'une autre couleur (uSplit : angle du milieu, demi-largeur, intensité ; uIris3 : sa couleur)
  float sd=abs(atan(sin(ang-uSplit.x),cos(ang-uSplit.x)))+0.10*sin(r*19.0+ang*7.0);
  iris=mix(iris,mix(uIris3,uIris3*0.45,smoothstep(0.55,1.0,r)),uSplit.z*(1.0-smoothstep(uSplit.y*0.6,uSplit.y,sd))*smoothstep(0.2,0.42,r));
  iris*=0.80+0.40*fib*smoothstep(0.35,0.7,r);
  iris*=mix(1.0,0.25,smoothstep(0.84,1.0,r));
  vec3 sclera=vec3(0.22,0.17,0.15);
  vec3 col=mix(iris,sclera,smoothstep(0.98,1.06,r));
  if(dot(N,uGaze)<0.0) col=sclera;
  float pr=length(uv/uPupil);
  col+=uIris1*0.3*(1.0-smoothstep(1.0,1.5,pr));
  col=mix(vec3(0.003),col,smoothstep(0.94,1.04,pr));       // pupille : ovale chez le chat, ronde chez le chien
  float occ=1.0-0.60*smoothstep(-0.50,0.0,su)-0.22*smoothstep(-0.30,0.0,sl);
  col*=(hemi*1.1+uLightCol*(0.3+0.9*ndl))*occ;
  vec3 R=reflect(-V,N);                                    // reflets sur la cornée : une boîte à lumière près de l'objectif
  float a=dot(R,uBoxDir), box=0.0;
  if(a>0.0){ vec2 p=vec2(dot(R,uBoxX),dot(R,uBoxY))/a; box=(1.0-smoothstep(0.13,0.17,abs(p.x)))*(1.0-smoothstep(0.19,0.24,abs(p.y))); }
  float key=pow(max(dot(R,uLightDir),0.0),500.0);
  float fres=0.03+0.97*pow(1.0-max(dot(N,V),0.0),5.0);
  vec3 env=mix(uGround*0.5,uSky*1.4,smoothstep(-0.3,0.5,R.y));
  col+=(env*fres+vec3(box*0.95+key*1.5))*mix(0.35,1.0,occ);
  o=vec4(pow(col,vec3(1.0/2.2)),1.0);
}`;
const WHISK_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aTan; layout(location=2) in vec2 aSU;
uniform mat4 uVP, uHead; uniform vec3 uCam; uniform float uWidth;
out vec2 vSU;
void main(){
  vec3 p=(uHead*vec4(aPos,1.0)).xyz, t=mat3(uHead)*aTan;
  p+=normalize(cross(t,normalize(uCam-p)))*aSU.x*uWidth*mix(1.0,0.2,aSU.y);
  vSU=aSU; gl_Position=uVP*vec4(p,1.0);
}`;
const WHISK_FS = `#version 300 es
precision highp float;
in vec2 vSU; out vec4 o;
void main(){ float a=(1.0-vSU.x*vSU.x)*0.82*(1.0-smoothstep(0.9,1.0,vSU.y)); o=vec4(vec3(0.99,0.98,0.96)*a,a); }`;

export { SKIN, FUR_VS, SHADOW_FN, FUR_FS, VOID_FS, GROUND_VS, GROUND_FS, EYE_VS, EYE_FS, WHISK_VS, WHISK_FS };
