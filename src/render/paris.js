// La vue par la fenêtre du salon : Paris au coucher du soleil, avec la tour Eiffel.
// Rien n'est modelé : un rectangle est posé derrière la fenêtre et, pour chaque pixel, le shader prend la direction
// du regard (de la caméra vers ce pixel) et peint ce qu'on verrait au loin dans cette direction.
// La vue est lointaine : quand la caméra bouge dans la pièce, le paysage glisse derrière la fenêtre comme un vrai
// paysage. Ce glissement est un peu atténué (le regard est mêlé à celui d'un spectateur fixe, au milieu de la pièce,
// face à la fenêtre) pour que la tour Eiffel reste dans l'encadrement d'à peu près partout dans le salon.
// Repère du salon : x vers la gauche (vu de l'intérieur, face à la fenêtre), y vers le haut, z vers dehors.
// Angles : az (azimut, 0 = droit devant, positif vers la gauche), el (hauteur au-dessus de l'horizon), en radians.

const VIEW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
out vec3 vW;
void main(){ vW=aPos; gl_Position=uVP*vec4(aPos,1.0); }`;

const VIEW_FS = `#version 300 es
precision highp float;
in vec3 vW;
uniform vec3 uCam, uEye0; uniform mat3 uToL; uniform vec3 uSunV; uniform float uTime, uMixK, uElOff;
out vec4 o;
float h1(float n){ return fract(sin(n*91.345+7.13)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(h1(i),h1(i+1.0),f); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1.0,0.0)),f.x),mix(h2(i+vec2(0.0,1.0)),h2(i+vec2(1.0,1.0)),f.x),f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
// bord adouci d'une forme : 1 dedans, 0 dehors, transition d'un pixel environ
float inside(float d, float fw){ return 1.0-smoothstep(-fw,fw,d); }

// Ciel du soir : orange à l'horizon, rose, mauve puis bleu nuit au zénith ; halo et disque du soleil
vec3 sky(vec3 d, float el, float az){
  float e=max(el,-0.02);
  vec3 c=mix(vec3(1.00,0.58,0.28),vec3(1.00,0.46,0.36),smoothstep(0.0,0.09,e));
  c=mix(c,vec3(0.82,0.40,0.50),smoothstep(0.07,0.24,e));
  c=mix(c,vec3(0.45,0.31,0.56),smoothstep(0.20,0.52,e));
  c=mix(c,vec3(0.17,0.17,0.38),smoothstep(0.50,1.25,e));
  float cs=max(dot(d,uSunV),0.0);
  float band=exp(-max(el,0.0)*9.0)*pow(max(cos(az-atan(uSunV.x,uSunV.z)),0.0),3.0);   // l'horizon s'embrase du côté du soleil
  c+=vec3(1.00,0.36,0.12)*(0.20*band+0.20*pow(cs,7.0))+vec3(1.0,0.60,0.30)*0.45*pow(cs,60.0);
  // nuages étirés (stratus), éclairés par en dessous près du soleil
  if(el>0.004){
    vec2 q=vec2(az*2.6,0.9/(el+0.05));
    float n=fbm(q*vec2(1.6,0.75)+vec2(uTime*0.003,0.0));
    float cl=smoothstep(0.50,0.78,n)*smoothstep(0.012,0.06,el)*(1.0-smoothstep(0.30,0.55,el));
    vec3 cc=mix(vec3(0.58,0.33,0.47),vec3(1.0,0.66,0.48),0.25+0.75*pow(cs,2.5));
    cc=mix(cc,vec3(1.0,0.82,0.62),0.5*pow(cs,30.0));
    c=mix(c,cc,cl*0.85);
  }
  c=mix(c,vec3(1.0,0.95,0.80),smoothstep(0.99978,0.99988,cs));     // disque du soleil
  return c;
}

// La tour Eiffel, en silhouette : profil exponentiel des quatre piliers, grande arche, ouverture entre le 1er et le 2e étage,
// plateformes, sommet et antenne. Renvoie sa couverture ; lat : treillis ajouré des piliers.
const float TAZ=0.0, TEL=-0.03, TH=0.21;
float tower(float az, float el, out float lit, out vec2 tp){
  float u=(az-TAZ)/TH, t=(el-TEL)/TH, au=abs(u);
  tp=vec2(u,t); lit=0.0;
  if(t<-0.02||t>1.02||au>0.22) return 0.0;
  float fw=max(fwidth(u),1e-4)*1.2;
  float w=0.185*exp(-3.5*t)+0.008;
  float m;
  if(t<0.875) m=inside(au-w,fw);
  else if(t<0.935) m=inside(au-0.0105,fw);
  else m=inside(au-(0.0032*(1.0-(t-0.935)/0.065)+0.0010),fw)*step(t,1.0);
  // grande arche sous le premier étage
  float ea=length(vec2(au/0.113,t/0.152));
  if(t<0.17) m*=smoothstep(1.0-fw*6.0,1.0+fw*6.0,ea);
  // jour entre le 1er et le 2e étage
  if(t>0.196&&t<0.338){ float iw=(w-0.031)*(1.0-0.85*smoothstep(0.29,0.338,t)); m*=1.0-inside(au-iw,fw)*smoothstep(0.196,0.205,t); }
  // treillis : croisillons des piliers, visibles tant qu'ils ne sont pas plus fins qu'un pixel
  float k=62.0, g1=fract((t+au*0.7)*k), g2=fract((t-au*0.7)*k), gf=fwidth(t*k);
  float holes=(1.0-smoothstep(0.18,0.30,min(min(g1,1.0-g1),min(g2,1.0-g2))));
  float lat=mix(mix(0.50,1.0,holes),0.80,smoothstep(0.25,0.55,gf));
  if(t<0.875) m*=lat;
  // plateformes (elles débordent un peu)
  m=max(m,inside(abs(t-0.178)-0.011,fwidth(t)*1.2)*inside(au-w-0.013,fw));
  m=max(m,inside(abs(t-0.356)-0.0065,fwidth(t)*1.2)*inside(au-w-0.008,fw));
  m=max(m,inside(abs(t-0.905)-0.012,fwidth(t)*1.2)*inside(au-0.017,fw));
  lit=smoothstep(0.95,0.0,t)*0.7+0.3;          // illumination dorée, plus forte vers le bas
  return clamp(m,0.0,1.0);
}

// Toits de Paris : une rangée lointaine dans la brume, une rangée intermédiaire avec ses cheminées et ses fenêtres allumées,
// puis l'immeuble d'en face, son toit de zinc, ses lucarnes et sa façade.
float roofFar(float az){
  float id=floor(az*95.0), f=fract(az*95.0);
  float top=-0.027+h1(id)*0.011+0.004*n1(az*9.0);
  if(h1(id+31.0)>0.55&&abs(f-0.35)<0.09) top+=0.005;
  if(h1(id+77.0)>0.9&&abs(f-0.6)<0.05) top+=0.014;                    // un clocher, au loin
  return top;
}
float roofMid(float az, out float bid, out float fx){
  bid=floor(az*30.0+3.7); fx=fract(az*30.0+3.7);
  float base=-0.050+h1(bid)*0.006, top=base;
  float edge=min(fx,1.0-fx); top-=0.006*smoothstep(0.06,0.0,edge);  // les toits s'arrondissent aux bords (mansardes)
  for(int k=0;k<3;k++){
    float cx=0.12+0.76*h1(bid*3.1+float(k)), cw=0.025+0.02*h1(bid*5.7+float(k));
    if(abs(fx-cx)<cw&&h1(bid+float(k)*13.0)>0.3) top=max(top,base+0.004+0.003*h1(bid+float(k)*7.0)+0.002*step(abs(fract((fx-cx)/cw*2.0+0.5)-0.5),0.22));
  }
  return top;
}
float roofNear(float az, out float bid, out float fx){
  bid=floor(az*13.0+1.3); fx=fract(az*13.0+1.3);
  float ridge=-0.135+0.008*h1(bid);
  float top=ridge;
  float cx=fx<0.5?0.0:1.0, e=abs(fx-cx), side=fx<0.5?bid:bid+1.0;
  if(h1(side*1.7)>0.35&&e<0.045){                                    // souches de cheminée sur les murs mitoyens, avec leurs pots
    top=ridge+0.022+0.008*h1(side+3.0);
    float p=fract(fx*60.0);
    if(e<0.04) top+=0.006*step(0.35,p)*step(p,0.75);
  }
  return top;
}

void main(){
  vec3 d=normalize(uToL*normalize(mix(normalize(vW-uCam),normalize(vW-uEye0),uMixK)));
  d=normalize(vec3(d.x,d.y+uElOff*d.z,d.z));                         // on domine un peu les toits : ils montent dans la fenêtre
  float elA=asin(clamp(d.y,-1.0,1.0)), azA=atan(d.x,d.z);
  vec3 col=sky(d,elA,azA);
  vec3 hz=sky(normalize(vec3(d.x,0.0,d.z)),0.0,azA);                 // couleur de l'horizon dans cette direction (brume)
  // toits et tour sont peints sur un plan face à la fenêtre : leurs lignes horizontales restent droites
  float dz=max(d.z,0.05), az=d.x/dz, el=d.y/dz;
  float fwE=max(fwidth(el),1e-5);

  // la tour, dans la brume du soir, illuminée en doré ; le phare tourne, et de temps en temps elle scintille
  float lit; vec2 tp;
  float tm=tower(az,el,lit,tp);
  if(tm>0.0){
    vec3 tc=mix(vec3(0.20,0.11,0.15),vec3(0.95,0.60,0.28),0.42*lit);
    float sp=step(mod(uTime,38.0),6.0)*step(0.962,h2(vec2(floor(tp.x*95.0)+floor(uTime*9.0)*7.0,floor(tp.y*160.0))));
    tc+=vec3(1.0,0.97,0.85)*sp*0.9*step(tp.y,0.93);
    tc=mix(tc,hz,0.22);
    col=mix(col,tc,tm);
  }
  float bd=length(vec2(az-TAZ,el-(TEL+TH)));
  float beam=pow(0.5+0.5*cos(uTime*1.3),10.0);
  col+=vec3(1.0,0.85,0.55)*(0.9*exp(-bd*bd/0.000004)+0.25*beam*exp(-bd*bd/0.00008));

  // toits lointains
  float tF=roofFar(az);
  float mF=inside(el-tF,fwE);
  if(mF>0.0){
    vec3 fc=mix(hz,vec3(0.50,0.33,0.45),0.55);
    float win=step(0.93,h2(floor(vec2(az*900.0,el*700.0))))*step(el,tF-0.004);
    fc+=vec3(1.0,0.72,0.40)*win*0.35;
    col=mix(col,fc,mF);
  }
  // toits intermédiaires
  float bM, fM; float tM=roofMid(az,bM,fM);
  float mM=inside(el-tM,fwE);
  if(mM>0.0){
    vec3 mc=mix(vec3(0.34,0.24,0.34),hz,0.28);
    mc*=0.92+0.16*h1(bM);
    float roof=smoothstep(tM-0.016,tM-0.004,el);                     // zinc du toit, un peu plus clair que la façade
    mc=mix(mc,mix(vec3(0.42,0.36,0.48),hz,0.3),roof*0.6);
    vec2 g=vec2(az*30.0*9.0,(el-tM)*300.0);
    vec2 cell=floor(g), fr=fract(g);
    float w=step(0.3,fr.x)*step(fr.x,0.7)*step(0.25,fr.y)*step(fr.y,0.75)*step(el,tM-0.018);
    float on=step(0.86,h2(cell+bM*3.0));
    mc=mix(mc,vec3(1.0,0.70,0.36),w*on*0.85);
    col=mix(col,mc,mM);
  }
  // l'immeuble d'en face
  float bN, fN; float tN=roofNear(az,bN,fN);
  float mN=inside(el-tN,fwE);
  if(mN>0.0){
    float ridge=-0.135+0.008*h1(bN), gutter=ridge-0.075;
    vec3 nc;
    if(el>ridge+0.001){                                               // souche de cheminée en plâtre et pots en terre cuite
      nc=vec3(0.50,0.36,0.40);
      if(el>ridge+0.022+0.008*h1((fN<0.5?bN:bN+1.0)+3.0)) nc=vec3(0.62,0.32,0.24);
      nc*=0.85+0.25*smoothstep(0.0,0.045,min(fN,1.0-fN));
    } else if(el>gutter){                                             // toit en zinc : bandes verticales, reflet du ciel
      float s=fract(az*13.0*36.0);
      nc=mix(vec3(0.30,0.31,0.42),vec3(0.46,0.43,0.55),0.4*smoothstep(gutter,ridge,el));
      nc*=0.94+0.08*step(0.5,s);
      nc=mix(nc,hz*0.8,0.18*smoothstep(ridge-0.02,ridge,el));
      // lucarnes : trois par immeuble, fenêtre sous un petit fronton
      float lx=fract(fN*2.0), lid=floor(fN*2.0);
      float ly=(el-gutter)/(ridge-gutter);
      float dorm=step(abs(lx-0.5),0.14)*step(0.10,ly)*step(ly,0.72);
      float ped=step(abs(lx-0.5),0.17-0.24*max(0.0,ly-0.72))*step(0.72,ly)*step(ly,0.86);
      vec3 dc=vec3(0.58,0.50,0.52);
      float glass=step(abs(lx-0.5),0.09)*step(0.16,ly)*step(ly,0.64);
      float on=step(0.45,h2(vec2(bN,lid)));
      dc=mix(dc,mix(vec3(0.13,0.12,0.18),vec3(1.0,0.72,0.38),on),glass);
      nc=mix(nc,dc,max(dorm,ped));
    } else {                                                          // façade en pierre, à contre-jour : balcon filant et hautes fenêtres
      nc=vec3(0.47,0.40,0.46)*(0.92+0.1*h1(bN+5.0));
      float fy=(gutter-el)/0.08, row=floor(fy), ry=fract(fy);
      float wx=fract(fN*4.0), wid=floor(fN*4.0);
      float win=step(abs(wx-0.5),0.2)*step(0.18,ry)*step(ry,0.86);
      float on=step(0.62,h2(vec2(bN*7.0+wid,row)));
      vec3 wc=mix(vec3(0.24,0.21,0.28),vec3(1.0,0.74,0.42),on*0.8);
      nc=mix(nc,wc,win);
      float bal=step(abs(ry-0.86),0.03)*step(row,1.5);
      nc=mix(nc,vec3(0.10,0.09,0.12),bal);
      nc=mix(nc,vec3(0.40,0.34,0.40),step(abs(fy-0.06),0.04));      // corniche
      nc*=mix(1.0,0.55,smoothstep(0.0,0.35,-el-0.12));               // la rue, en bas, est déjà dans l'ombre
    }
    col=mix(col,nc,mN);
  }
  o=vec4(col,1.0);
}`;

export { VIEW_VS, VIEW_FS };
