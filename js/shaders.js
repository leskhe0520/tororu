// 재질과 하늘에 쓰는 셰이더 조각
import * as THREE from 'three';

export const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.1;a*=.5;}return s;}`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';

// 표준 재질에 월드 좌표 기준의 미세한 색 얼룩과 요철을 더합니다.
export function rich(mat, { scale = 0.6, amt = 0.35, bump = 0.25, strata = 0, rim = null } = {}) {
  mat.customProgramCacheKey = () => ['rich', scale, amt, bump, strata, rim].join();
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rn=fbm(vW*${scale.toFixed(3)});float rf=vnoise(vW*${(scale * 9).toFixed(3)});
        diffuseColor.rgb*=1.+${amt.toFixed(3)}*((rn-.47)*2.6+(rf-.5)*.5);
        ${strata ? `float sb=fbm(vec3(vW.xz*.03,vW.y*${strata.toFixed(2)}));diffuseColor.rgb*=mix(vec3(.62,.46,.42),vec3(1.22,1.12,.98),smoothstep(.32,.62,sb));` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {float bh=(rn*1.6+rf*.22)*${bump.toFixed(3)}*smoothstep(90.,15.,length(vViewPosition));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(bh)*r1+dFdy(bh)*r2);normal=normalize(abs(dt)*normal-gr);}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (rim ? `\n{float fr=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);totalEmissiveRadiance+=vec3(${rim})*fr;}` : ''));
  };
  return mat;
}

// 유리구슬: 시선을 굴절시켜 구 안쪽의 무늬를 몇 걸음 훑어 봅니다.
export function glass() {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, ior: 1.5 });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vE;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {mat4 im=modelMatrix;
        #ifdef USE_INSTANCING
        im=modelMatrix*instanceMatrix;
        #endif
        vec3 wp=(im*vec4(position,1.)).xyz;vO=position;vE=transpose(mat3(im))*(cameraPosition-wp);}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vE;' + NOISE)
      .replace('#include <color_fragment>', `
        vec3 ro=normalize(vO),rd=refract(-normalize(vE),ro,.7);float far=-2.*dot(ro,rd);
        float kind=floor(fract(dot(vColor,vec3(7.31,3.17,5.73)))*3.);vec3 acc=vec3(0.);float al=0.;
        for(int i=0;i<12;i++){vec3 p=ro+rd*far*(float(i)+.5)/12.;float r=length(p.xz),l=length(p),d;vec3 cc;
          if(kind<1.){float a=atan(p.z,p.x)+p.y*2.4;d=smoothstep(.34,.05,abs(sin(a*1.5))*r)*smoothstep(.9,.66,l);cc=mix(vColor,vec3(1.,.97,.9),step(.68,fract(a/4.18879)));}
          else if(kind<2.){float a=atan(p.z,p.x)+p.y*3.2+sin(p.y*5.)*.3;d=smoothstep(.22,.0,abs(r-.62-.1*sin(a*2.)))*smoothstep(-.1,.5,sin(a*3.))+smoothstep(.2,.08,r);cc=r<.2?vec3(1.,.96,.86):vColor;}
          else{float n=fbm(p*3.2+vColor*9.);d=smoothstep(.48,.66,n)*smoothstep(.97,.7,l);cc=mix(vColor*1.1,vec3(1.,.97,.92),smoothstep(.68,.8,n));}
          d=clamp(d,0.,1.)*.5;acc+=(1.-al)*d*cc;al+=(1.-al)*d;}
        float facing=max(dot(ro,normalize(vE)),0.);vec3 body=mix(vColor*.3,vColor*.85,pow(facing,1.4));
        diffuseColor.rgb=acc+body*(1.-al);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(.04+.22*pow(1.-facing,2.));');
  };
  return mat;
}

export function skyMat(th, sun) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(th.top) }, b: { value: new THREE.Color(th.mid) }, d: { value: new THREE.Color(th.low) }, s: { value: sun }, sc: { value: new THREE.Color(th.sun) }, st: { value: th.stars || 0 }, cl: { value: th.cirrus || 0 }, nb: { value: th.nebula || 0 }, time: { value: 0 } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b,d,s,sc;uniform float st,cl,nb,time;varying vec3 p;${NOISE}
      void main(){vec3 n=normalize(p);float y=n.y;vec3 c=mix(d,b,smoothstep(-.06,.2,y));c=mix(c,a,smoothstep(.1,.7,y));
      float k=max(dot(n,s),0.);c+=sc*(smoothstep(.9993,.9997,k)*9.+pow(k,350.)*1.6+pow(k,18.)*.3+pow(k,4.)*.07);
      if(cl>0.&&y>.0){vec3 q=vec3(n.xz/(y+.16)*1.1+time*.006,1.);q.x*=.45;float f=fbm(q+fbm(q*2.2)*1.1);float w=smoothstep(.46,.82,f)*smoothstep(.0,.25,y)*cl;c=mix(c,mix(c,sc*1.15,.7)+pow(k,8.)*sc*.4,w);}
      if(nb>0.){float f=fbm(n*2.3+4.),g=fbm(n*4.6+f*2.2);float w=smoothstep(.42,.78,f);c+=nb*w*mix(vec3(.10,.16,.52),vec3(.62,.13,.42),smoothstep(.35,.7,g))*(.3+1.5*g*g);c+=nb*vec3(.9,.6,.5)*pow(w*g,5.)*2.5;}
      if(st>0.){for(int i=0;i<2;i++){vec3 q=n*(i==0?110.:210.);vec3 f=floor(q);float r=h31(f+3.);float e=length(fract(q)-.5);c+=st*step(.988,r)*smoothstep(.32,.0,e)*smoothstep(-.3,.3,y+st*.2)*mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h31(f))*(.4+1.6*h31(f+9.));}}
      gl_FragColor=vec4(c,1.);${OUT}}`,
  });
}

export function lavaMat(fog, far) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, fc: { value: new THREE.Color(fog) }, ff: { value: far } },
    vertexShader: 'varying vec3 w;varying float z;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 v=viewMatrix*q;z=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `uniform float time,ff;uniform vec3 fc;varying vec3 w;varying float z;${NOISE}
      void main(){vec3 q=vec3(w.xz*.055,time*.05);vec3 r=vec3(fbm(q+vec3(0.,time*.03,0.)),fbm(q+7.3),0.);float f=fbm(q*1.6+r*2.6);float e=fbm(vec3(w.xz*.3,time*.04)+r*2.);
      float crack=1.-smoothstep(.0,.1,abs(f-.47));float hot=smoothstep(.5,.72,f)*.8+crack*(.55+e*.7);
      vec3 c=mix(vec3(.018,.009,.009)*(1.+e*2.),vec3(1.35,.17,.015),smoothstep(.12,.6,hot));c=mix(c,vec3(2.6,1.05,.18),smoothstep(.6,1.15,hot));
      c=mix(c,fc,smoothstep(50.,ff,z));gl_FragColor=vec4(c,1.);${OUT}}`,
  });
}

// 부드러운 구름, 안개, 연기: 카메라를 바라보는 반투명 조각들
let puffTex;
export function softCloud(spots, top, low, fog, far, alpha = 0.85) {
  if (!puffTex) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256);
    const R = Array.from({ length: 4096 }, Math.random), v = (a, b) => { const i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, s = t => t * t * (3 - 2 * t), r = (p, q) => R[((q & 63) * 64 + (p & 63))], u = s(f), w = s(g); return (r(i, j) * (1 - u) + r(i + 1, j) * u) * (1 - w) + (r(i, j + 1) * (1 - u) + r(i + 1, j + 1) * u) * w; };
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const X = i / 128 - 1, Y = j / 128 - 1, n = v(i / 34, j / 34) * 0.55 + v(i / 15, j / 15) * 0.28 + v(i / 7, j / 7) * 0.17, d = Math.hypot(X, Y);
      const al = Math.max(0, Math.min(1, (1 - d - (1 - n) * 0.62) * 2.6)) * Math.max(0, Math.min(1, (1 - d) * 4)), k = 150 + n * 105; im.data.set([k, k, k, al * 255], (j * 256 + i) * 4);
    }
    x.putImageData(im, 0, 0); puffTex = new THREE.CanvasTexture(c);
  }
  const n = spots.length, g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(2, 2); g.index = pl.index; g.attributes.position = pl.attributes.position; g.attributes.uv = pl.attributes.uv;
  const A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('ip', A); g.setAttribute('ir', B); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: puffTex }, a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) }, fc: { value: new THREE.Color(fog) }, ff: { value: far }, al: { value: alpha } },
    vertexShader: 'attribute vec4 ip;attribute vec2 ir;varying vec2 v;varying float z,h;void main(){v=uv;vec4 q=viewMatrix*vec4(ip.xyz,1.);z=-q.z;h=ir.y;float c=cos(ir.x),s=sin(ir.x);q.xy+=mat2(c,s,-s,c)*position.xy*ip.w*vec2(1.2,1.);h+=(mat2(c,s,-s,c)*position.xy).y*.3;gl_Position=projectionMatrix*q;}',
    fragmentShader: `uniform sampler2D map;uniform vec3 a,b,fc;uniform float ff,al;varying vec2 v;varying float z,h;void main(){vec4 t=texture2D(map,v);vec3 c=mix(b,a,clamp(h,0.,1.))*(.75+.3*t.r);c=mix(c,fc,smoothstep(60.,ff,z)*.85);gl_FragColor=vec4(c,t.a*al*smoothstep(5.,24.,z));${OUT}}`,
  }));
  m.frustumCulled = false; m.renderOrder = 5; let k = 0; const o = spots.map(s => ({ s, d: 0 }));
  m.onBeforeRender = (r, s, cam) => {
    if (k++ % 12) return; const p = cam.position;
    for (const q of o) q.d = (q.s[0] - p.x) ** 2 + (q.s[1] - p.y) ** 2 + (q.s[2] - p.z) ** 2;
    o.sort((x, y) => y.d - x.d); o.forEach((q, i) => { A.setXYZW(i, q.s[0], q.s[1], q.s[2], q.s[3]); B.setXY(i, q.s[4], q.s[5]); }); A.needsUpdate = B.needsUpdate = true;
  };
  return m;
}

// 마지막 색 보정: 가장자리 어둡게, 은은한 입자, 약한 대비
export const Grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vig: { value: 0.24 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float time,vig;varying vec2 v;void main(){vec2 q=v-.5;float r=dot(q,q);vec2 o=q*r*.006;
    vec3 c=vec3(texture2D(tDiffuse,v+o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-o).b);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.07);c=mix(c,c*c*(3.-2.*c),.22);
    c*=1.-vig*smoothstep(.12,.62,r*1.35);c+=(fract(sin(dot(v+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;gl_FragColor=vec4(c,1.);}`,
};
