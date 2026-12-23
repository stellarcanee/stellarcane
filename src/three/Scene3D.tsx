import React, { useEffect, useMemo, useState } from "react";
import { Easing, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { resolveBody, type BodyDef } from "./bodies";
import type { Scene3D } from "../types";

const FOV = 40;
const ease = Easing.bezier(0.65, 0, 0.35, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// ---------------- shaders ----------------
const NOISE = /* glsl */ `
vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return -1.0+2.0*fract(sin(p)*43758.5453);}
float n3(vec3 p){vec3 i=floor(p);vec3 f=fract(p);vec3 u=f*f*(3.0-2.0*f);
return mix(mix(mix(dot(h3(i),f),dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);}
float fbm(vec3 p){float v=0.0;float a=0.5;for(int i=0;i<5;i++){v+=a*n3(p);p*=2.03;a*=0.5;}return v;}`;

const VERT = `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main(){ vP=normalize(position); vUv=uv; vN=normalize(normalMatrix*normal);
vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;

/** Star types look different: giants boil in a few huge cells, red dwarfs are spotted, hot stars are smooth and white. */
const lookOf = (radius: number, color: string) => {
  const c = new THREE.Color(color);
  if (radius > 1000) return { cells: 2.6, spots: 0, contrast: 1.35 };
  if (c.b > c.r * 0.8) return { cells: 16, spots: 0, contrast: 0.35 };
  if (radius < 60) return { cells: 11, spots: 0.95, contrast: 1.1 };
  return { cells: 13, spots: 0.55, contrast: 0.9 };
};

const starMaterial = (color: string, radius: number) => {
  const k = lookOf(radius, color);
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uCells: { value: k.cells }, uSpots: { value: k.spots }, uCon: { value: k.contrast } },
    vertexShader: VERT,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uCells; uniform float uSpots; uniform float uCon;
      varying vec3 vP; varying vec3 vN; varying vec3 vV; ${NOISE}
      void main(){
        vec3 q=vP*uCells; vec3 w=vec3(fbm(q*0.5+uTime*0.03),fbm(q*0.5+7.1),fbm(q*0.5-uTime*0.02+3.3));
        float g=fbm(q+w*2.2+vec3(0.0,0.0,uTime*0.06)); float fine=n3(vP*uCells*7.0+vec3(uTime*0.25));
        float fil=1.0-abs(fbm(q*1.4+w*1.6+11.0))*3.2;
        float v=0.5+uCon*(1.05*g+0.16*fine);
        vec3 dark=uColor*vec3(0.55,0.2,0.08); vec3 hot=mix(uColor,vec3(1.0,0.95,0.8),0.7);
        vec3 col=mix(dark,uColor,smoothstep(0.05,0.6,v)); col=mix(col,hot,0.75*smoothstep(0.66,1.15,v)+0.10*uCon*smoothstep(0.7,1.0,fil));
        float sp=n3(vP*3.1+vec3(4.0,1.0,2.0)); float lat=1.0-smoothstep(0.35,0.75,abs(vP.y));
        col*=1.0-0.78*uSpots*lat*smoothstep(0.33,0.47,sp+0.10*g);
        float mu=max(dot(vN,vV),0.0);
        col*=0.45+0.72*pow(mu,0.5); col+=uColor*0.22*pow(1.0-mu,4.0);
        gl_FragColor=vec4(col,1.0);
        #include <colorspace_fragment>
      }`,
  });
};

/** `ratio` = halo radius / body radius. Brightest at the body's edge, fading to nothing at the halo's edge. */
const haloMaterial = (color: string, ratio: number, power: number, strength: number) =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uGlow: { value: 1 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: VERT,
    fragmentShader: `uniform vec3 uColor; uniform float uGlow; varying vec3 vN; varying vec3 vV;
      void main(){ float i=pow(clamp(abs(dot(vN,vV))/${Math.sqrt(1 - 1 / (ratio * ratio)).toFixed(4)},0.0,1.0),${power.toFixed(1)}); gl_FragColor=vec4(uColor*i*uGlow*${strength.toFixed(2)},1.0); }`,
  });

/** Transparent sphere whose edge glows: used for "this outline is the size of ..." */
const shellMaterial = (color: string) =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: VERT,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
      void main(){ float f=1.0-abs(dot(vN,vV)); float a=0.07+0.95*pow(f,5.0); gl_FragColor=vec4(uColor,a*uOpacity);
      #include <colorspace_fragment>
      }`,
  });

const ringMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vL; uniform float uIn; uniform float uOut;
      float hh(float x){return fract(sin(x*91.7)*43758.5);}
      void main(){ float r=(length(vL.xy)-uIn)/(uOut-uIn);
        float band=0.55+0.45*sin(r*90.0)*sin(r*23.0)+0.2*hh(floor(r*140.0));
        float gap=smoothstep(0.55,0.57,r)*(1.0-smoothstep(0.6,0.62,r));
        float a=clamp(band,0.0,1.0)*(1.0-gap*0.9)*smoothstep(0.0,0.04,r)*(1.0-smoothstep(0.96,1.0,r));
        gl_FragColor=vec4(vec3(0.86,0.78,0.62)*(0.7+0.3*band),a*0.85); }`,
    uniforms: { uIn: { value: 1 }, uOut: { value: 2 } },
  });

// ---------------- textures ----------------
function useTextures(files: string[]) {
  const key = files.join("|");
  const [tex, setTex] = useState<Record<string, THREE.Texture> | null>(null);
  const [handle] = useState(() => delayRender("3d-textures"));
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    Promise.all(files.map((f) => loader.loadAsync(staticFile(`textures/${f}`)))).then((list) => {
      const out: Record<string, THREE.Texture> = {};
      list.forEach((t, i) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        out[files[i]] = t;
      });
      setTex(out);
      continueRender(handle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, handle]);
  return tex;
}

// ---------------- building blocks ----------------
const Stars: React.FC = () => {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const n = 3000;
    const pos = new Float32Array(n * 3);
    let s = 11;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1;
      const t = r() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      pos.set([q * Math.cos(t) * 9000, u * 9000, q * Math.sin(t) * 9000], i * 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  return (
    <points
      geometry={geo}
      frustumCulled={false}
      position={camera.position.toArray()}
      scale={camera.far / 10000}
    >
      <pointsMaterial size={1.6} sizeAttenuation={false} color="#cfd8ff" />
    </points>
  );
};

const Body: React.FC<{ body: BodyDef; tex: Record<string, THREE.Texture>; position?: [number, number, number]; spin: number; glow?: number }> = ({
  body,
  tex,
  position = [0, 0, 0],
  spin,
  glow = 1,
}) => {
  const frame = useCurrentFrame();
  const r = body.radius;
  const star = useMemo(() => (body.star ? starMaterial(body.color ?? "#ffb347", body.radius) : null), [body.star, body.color, body.radius]);
  const halo = useMemo(
    () => (body.star ? haloMaterial(body.color ?? "#ffb347", 1.5, 2.4, 0.75) : body.name === "Earth" ? haloMaterial("#5b9bff", 1.07, 1.8, 0.45) : null),
    [body.star, body.color, body.name],
  );
  const ring = useMemo(() => (body.ring ? ringMaterial() : null), [body.ring]);
  if (ring) {
    ring.uniforms.uIn.value = r * 1.24;
    ring.uniforms.uOut.value = r * 2.27;
  }
  if (star) star.uniforms.uTime.value = frame / 30;
  if (halo) halo.uniforms.uGlow.value = glow;
  const tilt = ((body.tilt ?? 0) * Math.PI) / 180;

  return (
    <group position={position}>
      <group rotation={[0, 0, tilt]}>
        {star ? (
          <mesh material={star}>
            <sphereGeometry args={[r, 128, 128]} />
          </mesh>
        ) : (
          <mesh rotation={[0, frame * spin, 0]}>
            <sphereGeometry args={[r, 96, 96]} />
            <meshStandardMaterial map={body.texture ? tex[body.texture] : undefined} color={body.texture ? "white" : body.color} roughness={0.95} />
          </mesh>
        )}
        {ring ? (
          <mesh material={ring} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[r * 1.24, r * 2.27, 160]} />
          </mesh>
        ) : null}
      </group>
      {halo && glow > 0 ? (
        <mesh material={halo}>
          <sphereGeometry args={[r * (body.star ? 1.5 : 1.07), 64, 64]} />
        </mesh>
      ) : null}
    </group>
  );
};

/** Places the camera every frame (deterministic: driven by useCurrentFrame, never useFrame). */
const Cam: React.FC<{ pos: THREE.Vector3; target: THREE.Vector3 }> = ({ pos, target }) => {
  const { camera } = useThree();
  camera.position.copy(pos);
  camera.lookAt(target);
  (camera as THREE.PerspectiveCamera).near = Math.max(0.01, pos.distanceTo(target) * 0.01);
  (camera as THREE.PerspectiveCamera).far = pos.distanceTo(target) * 200;
  camera.updateProjectionMatrix();
  return null;
};

/** Camera distance that makes a body of radius r fill `fill` of the shorter screen side. */
const frameDist = (r: number, aspect: number, fill = 0.6) =>
  (2 * r) / fill / (2 * Math.tan((FOV / 2) * (Math.PI / 180)) * Math.min(aspect, 1));

const Marker: React.FC<{ at: THREE.Vector3; camDist: number; opacity: number }> = ({ at, camDist, opacity }) =>
  opacity > 0 ? (
    <mesh position={[at.x, at.y, at.z + 0.01]}>
      <ringGeometry args={[camDist * 0.022, camDist * 0.025, 96]} />
      <meshBasicMaterial color="#ff3b3b" transparent opacity={opacity} depthTest={false} />
    </mesh>
  ) : null;

// ---------------- shots ----------------
type ShotProps = { scene: Scene3D; dur: number; tex: Record<string, THREE.Texture>; aspect: number };

/** ladder: small → big. Camera pulls back from each body to the next; the first body gets a red marker at the end. */
const Ladder: React.FC<ShotProps> = ({ scene, dur, tex, aspect }) => {
  const frame = useCurrentFrame();
  const bodies = (scene.bodies ?? ["earth", "sun"]).map(resolveBody);
  const horizontal = aspect > 1;
  // stack along the long screen side; each body sits next to the previous one with a small gap
  const centers: number[] = [];
  bodies.forEach((b, i) => {
    if (i === 0) centers.push(0);
    else {
      const prev = bodies[i - 1].radius;
      centers.push(centers[i - 1] + prev + Math.min(2.6 * prev, 0.9 * b.radius) + b.radius);
    }
  });
  const vec = (c: number) => (horizontal ? new THREE.Vector3(c, 0, 0) : new THREE.Vector3(0, c, 0));
  const n = bodies.length;
  const t = interpolate(frame, [0, dur * 0.85], [0, n - 1], clamp); // arrive early, then hold
  const j = Math.min(n - 2, Math.floor(t));
  const e = n > 1 ? ease(Math.min(1, Math.max(0, (t - j - 0.15) / 0.7))) : 0;
  const dA = frameDist(bodies[j].radius, aspect);
  const dB = frameDist(bodies[Math.min(n - 1, j + 1)].radius, aspect);
  const d0 = Math.exp(Math.log(dA) + (Math.log(dB) - Math.log(dA)) * e);
  const d = d0 * (1 + 0.04 * (frame / dur));
  // sideways travel is tied to the pull-back, so the camera never flies through the next (much bigger) body
  const travel = Math.abs(dB - dA) > 1e-6 ? (d0 - dA) / (dB - dA) : e;
  const c = centers[j] + (centers[Math.min(n - 1, j + 1)] - centers[j]) * travel;
  const target = vec(c);
  const pos = target.clone().add(new THREE.Vector3(horizontal ? 0 : 0, horizontal ? d * 0.06 : -d * 0.06, d));
  const star = bodies.find((b) => b.star);
  const starPos = star ? vec(centers[bodies.indexOf(star)]) : null;
  const marker = n > 2 ? interpolate(t, [n - 1.2, n - 1.02], [0, 1], clamp) : 0;

  return (
    <>
      <Cam pos={pos} target={target} />
      <ambientLight intensity={0.22} />
      <directionalLight position={starPos ? [starPos.x + 3, starPos.y + 10, 6] : [3, 4, 6]} intensity={2.6} />
      <Stars />
      {bodies.map((b, i) => (
        <Body key={i} body={b} tex={tex} position={vec(centers[i]).toArray() as [number, number, number]} spin={0.006 / Math.max(1, b.radius / 3)} glow={i === j ? 1 - e : i === j + 1 ? e * e : 0} />
      ))}
      <Marker at={vec(0)} camDist={d} opacity={marker} />
    </>
  );
};

/** Loops and wisps of gas at the edge of a star: many faint, uneven strands instead of one solid arch. */
const Arcs: React.FC<{ r: number; color: string }> = ({ r, color }) => {
  const frame = useCurrentFrame();
  const mat = useMemo(() => {
    const c = new THREE.Color(color).lerp(new THREE.Color("#ff5a20"), 0.45);
    return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false });
  }, [color]);
  const strands = useMemo(() => {
    let seed = 4242;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return [-0.52, -0.2, 0.13, 0.44].flatMap((a, g) =>
      Array.from({ length: 9 }, () => ({
        a: a + (rnd() - 0.5) * 0.05,
        size: r * (0.022 + rnd() * [0.045, 0.02, 0.06, 0.03][g]),
        wide: 0.55 + rnd() * 0.9,
        tall: 0.7 + rnd() * 1.1,
        yaw: (rnd() - 0.5) * 1.5,
        lean: (rnd() - 0.5) * 0.5,
        ph: rnd() * 6,
      })),
    );
  }, [r]);
  return (
    <>
      {strands.map((t, i) => (
        <mesh
          key={i}
          material={mat}
          position={[Math.sin(t.a) * r * 0.992, Math.cos(t.a) * r * 0.992, 0]}
          rotation={[0, t.yaw, -t.a + t.lean]}
          scale={[t.wide, t.tall * (1 + 0.1 * Math.sin(frame / 20 + t.ph)), 1]}
        >
          <torusGeometry args={[t.size, r * 0.0016, 6, 40, Math.PI]} />
        </mesh>
      ))}
    </>
  );
};

/**
 * closeup: one body. `view` changes the camera completely:
 * front (whole disc) · limb (glowing horizon) · side (cut off by the frame edge) · surface (gliding low over it) · approach (from a point of light)
 */
const Closeup: React.FC<ShotProps> = ({ scene, dur, tex, aspect }) => {
  const frame = useCurrentFrame();
  const b = resolveBody(scene.body ?? "earth");
  const r = b.radius;
  const p = frame / dur;
  const view = scene.view ?? "front";
  const wide = aspect > 1;
  const sgn = scene.flip ? -1 : 1;
  let pos: THREE.Vector3;
  let target = new THREE.Vector3(0, 0, 0);
  let glow = 1;
  if (view === "limb") {
    const h = r * interpolate(p, [0, 1], [1.12, 1.2]);
    const x = r * sgn * interpolate(p, [0, 1], [-0.22, 0.22]);
    pos = new THREE.Vector3(x, h, r * (wide ? 1.75 : 2.5));
    target = new THREE.Vector3(x * 0.4, h * 0.97, 0);
    glow = 0.55;
  } else if (view === "side") {
    const d = r * interpolate(p, [0, 1], [3.0, 2.6]);
    pos = wide ? new THREE.Vector3(sgn * r * 1.15, r * 0.15, d) : new THREE.Vector3(sgn * r * 0.2, r * 0.95, d * 1.25);
    target = wide ? new THREE.Vector3(sgn * r * 1.0, 0, 0) : new THREE.Vector3(0, r * 0.75, 0);
  } else if (view === "surface") {
    const a = interpolate(p, [0, 1], [-0.25, 0.25]) * sgn;
    pos = new THREE.Vector3(Math.sin(a) * r * 1.38, r * 0.25, Math.cos(a) * r * 1.38);
    target = new THREE.Vector3(Math.sin(a + 0.75 * sgn) * r, r * 0.42, Math.cos(a + 0.75 * sgn) * r);
    glow = 0;
  } else if (view === "approach") {
    const d = Math.exp(interpolate(p, [0, 0.85], [Math.log(r * 150), Math.log(r * 7)], { ...clamp, easing: Easing.out(Easing.cubic) }));
    pos = new THREE.Vector3(d * 0.1, d * 0.06, d);
  } else {
    const d = frameDist(r, aspect, 0.75) * interpolate(p, [0, 1], [1.15, 0.95]);
    const a = interpolate(p, [0, 1], [-0.25, 0.25]) * sgn;
    pos = new THREE.Vector3(Math.sin(a) * d, d * 0.12, Math.cos(a) * d);
  }
  return (
    <>
      <Cam pos={pos} target={target} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[-6, 3, 4]} intensity={2.8} />
      <Stars />
      <Body body={b} tex={tex} spin={0.004} glow={glow} />
      {b.star && (view === "limb" || view === "side") ? <Arcs r={r} color={b.color ?? "#ffb347"} /> : null}
    </>
  );
};

const AU = 23481; // Earth radii
const PLANETS: [string, number, string][] = [["MERCURY", 0.387, "#b9a48c"], ["VENUS", 0.723, "#f0d9a0"], ["EARTH", 1, "#6fb1ff"], ["MARS", 1.524, "#ff7d4f"]];

/** Text that lives in the 3D scene and always faces the camera. */
const Label3D: React.FC<{ text: string; at: [number, number, number]; h: number; opacity?: number }> = ({ text, at, h, opacity = 1 }) => {
  const { map, ratio } = useMemo(() => {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    const font = "800 64px Inter, Arial, sans-serif";
    ctx.font = font;
    c.width = Math.ceil(ctx.measureText(text).width) + 40;
    c.height = 90;
    ctx.font = font;
    ctx.fillStyle = "white";
    ctx.shadowColor = "black";
    ctx.shadowBlur = 10;
    ctx.fillText(text, 20, 66);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, ratio: c.width / c.height };
  }, [text]);
  return (
    <sprite position={at} scale={[h * ratio, h, 1]} renderOrder={10}>
      <spriteMaterial map={map} transparent opacity={opacity} depthTest={false} />
    </sprite>
  );
};

/** engulf: a star swells across the real orbits of the inner planets (orbits and star to scale, planets enlarged). */
const Engulf: React.FC<ShotProps> = ({ scene, dur, tex, aspect }) => {
  const frame = useCurrentFrame();
  const b = resolveBody(scene.body ?? "sun");
  const from = scene.from ?? 109 * 6;
  const rad = Math.exp(interpolate(frame, [dur * 0.12, dur * 0.72], [Math.log(from), Math.log(b.radius)], { ...clamp, easing: ease }));
  const view = Math.max(b.radius * 1.15, AU * 1.65);
  const d = (view / (Math.tan((FOV / 2) * (Math.PI / 180)) * Math.min(aspect, 1.25))) * interpolate(frame, [0, dur], [1.04, 0.96]);
  const turn = interpolate(frame, [0, dur], [-0.12, 0.12]);
  const pos = new THREE.Vector3(Math.sin(turn) * d * 0.7, d * 0.62, Math.cos(turn) * d * 0.7);
  const lines = useMemo(
    () => PLANETS.map(([, au]) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: 257 }, (_, i) => new THREE.Vector3(Math.cos((i / 256) * Math.PI * 2) * au * AU, 0, Math.sin((i / 256) * Math.PI * 2) * au * AU)))),
    [],
  );
  return (
    <>
      <Cam pos={pos} target={new THREE.Vector3(0, 0, 0)} />
      <ambientLight intensity={0.5} />
      <Stars />
      <Body body={{ ...b, radius: rad }} tex={tex} spin={0} />
      {PLANETS.map(([name, au, color], i) => {
        const ang = 0.5 + i * 1.15 + (frame / 30) * (0.35 / Math.pow(au, 1.5)) * 0.5;
        const gone = rad > au * AU * 0.97;
        const x = Math.cos(ang) * au * AU;
        const z = Math.sin(ang) * au * AU;
        return (
          <React.Fragment key={name}>
            <lineLoop geometry={lines[i]}>
              <lineBasicMaterial color={gone ? "#ffd0a0" : color} transparent opacity={gone ? 0.25 : 0.85} depthTest={!gone} />
            </lineLoop>
            {gone ? null : (
              <>
                <mesh position={[x, 0, z]}>
                  <sphereGeometry args={[view * 0.02, 24, 24]} />
                  <meshBasicMaterial color={color} />
                </mesh>
                <Label3D text={name} at={[x, view * 0.075, z]} h={view * 0.062} />
              </>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};

/** fill: a transparent star is filled with many small ones. */
const Fill: React.FC<ShotProps> = ({ scene, dur, aspect }) => {
  const frame = useCurrentFrame();
  const n = scene.count ?? 343;
  const size = scene.dot ?? 0.06;
  const mesh = React.useRef<THREE.InstancedMesh>(null);
  const pts = useMemo(() => {
    // evenly jittered positions inside the unit sphere, sorted bottom → top so the sphere fills up
    const out: THREE.Vector3[] = [];
    const g = Math.cbrt((4 / 3) * Math.PI * Math.pow(1 - size, 3) / n);
    let seed = 77;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let x = -1; x <= 1; x += g) for (let y = -1; y <= 1; y += g) for (let z = -1; z <= 1; z += g) {
      const v = new THREE.Vector3(x + (rnd() - 0.5) * g * 0.5, y + (rnd() - 0.5) * g * 0.5, z + (rnd() - 0.5) * g * 0.5);
      if (v.length() < 1 - size) out.push(v);
    }
    return out.sort((a, b) => a.y - b.y).slice(0, n);
  }, [n, size]);
  const shell = useMemo(() => shellMaterial(scene.body ? (resolveBody(scene.body).color ?? "#ffb347") : "#ffb347"), [scene.body]);
  const a = (frame / 30) * 0.22;
  const d = frameDist(1, aspect, 0.8);
  const set = (m: THREE.InstancedMesh | null) => {
    if (!m) return;
    const o = new THREE.Object3D();
    const shown = interpolate(frame, [6, dur * 0.72], [0, pts.length], clamp);
    pts.forEach((p, i) => {
      const k = Math.min(1, Math.max(0, (shown - i) / (pts.length * 0.05)));
      o.position.set(p.x, p.y + (1 - k) * 1.6, p.z);
      o.scale.setScalar(k > 0 ? size * Math.min(1, k * 3) : 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  set(mesh.current);
  return (
    <>
      <Cam pos={new THREE.Vector3(Math.sin(a) * d, d * 0.14, Math.cos(a) * d)} target={new THREE.Vector3(0, 0, 0)} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[-4, 6, 5]} intensity={2.4} />
      <Stars />
      <instancedMesh ref={(m) => { mesh.current = m; set(m); }} args={[undefined, undefined, pts.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 18, 18]} />
        <meshStandardMaterial color={scene.dotColor ?? "#ff5a36"} emissive={scene.dotColor ?? "#ff5a36"} emissiveIntensity={0.45} roughness={0.6} />
      </instancedMesh>
      <mesh material={shell}>
        <sphereGeometry args={[1.02, 96, 64]} />
      </mesh>
    </>
  );
};

/** orbit: orbiter circles the centre body along a visible path. Not to scale in distance unless `distance` is real. */
const Orbit: React.FC<ShotProps> = ({ scene, dur, tex, aspect }) => {
  const frame = useCurrentFrame();
  const center = resolveBody(scene.body ?? "earth");
  const orbRaw = resolveBody(scene.orbiter ?? "moon");
  // distances are compressed in this shot, so the orbiter is enlarged to stay visible (tag: NOT TO SCALE)
  const orb = { ...orbRaw, radius: Math.max(orbRaw.radius, center.radius * 0.45) };
  const R = center.radius * (scene.distance ?? 6);
  const d = frameDist(R * 1.15, aspect, 0.95);
  const ang = interpolate(frame, [0, dur], [0.3, 0.3 + (scene.turns ?? 0.35) * Math.PI * 2]);
  const pos = new THREE.Vector3(Math.sin(frame / dur) * d * 0.1, d * 0.42, d * 0.92);
  const path = useMemo(() => {
    const pts = Array.from({ length: 257 }, (_, i) => {
      const q = (i / 256) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(q) * R, 0, Math.sin(q) * R);
    });
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [R]);
  return (
    <>
      <Cam pos={pos} target={new THREE.Vector3(0, 0, 0)} />
      <ambientLight intensity={0.15} />
      <directionalLight position={[-8, 3, 5]} intensity={2.6} />
      <Stars />
      <Body body={center} tex={tex} spin={0.004} />
      <lineLoop geometry={path}>
        <lineBasicMaterial color="#ffd36b" transparent opacity={0.9} />
      </lineLoop>
      <Body body={orb} tex={tex} spin={0.004} position={[Math.cos(ang) * R, 0, -Math.sin(ang) * R]} />
    </>
  );
};

/** rings: a body (optionally with rings) and an optional red limit sphere, e.g. the Roche limit. */
const Rings: React.FC<ShotProps> = ({ scene, dur, tex, aspect }) => {
  const frame = useCurrentFrame();
  const b = { ...resolveBody(scene.body ?? "saturn") };
  if (scene.showRing) b.ring = true;
  const limit = scene.limit ? b.radius * scene.limit : 0;
  const d = frameDist(Math.max(b.radius * 2.3, limit) * 1.05, aspect, 0.9);
  const a = interpolate(frame, [0, dur], [-0.35, 0.35]);
  const pos = new THREE.Vector3(Math.sin(a) * d, d * 0.3, Math.cos(a) * d);
  const shell = useMemo(() => shellMaterial("#ff3b3b"), []);
  shell.uniforms.uOpacity.value = interpolate(frame, [dur * 0.08, dur * 0.3], [0, 1], clamp);
  return (
    <>
      <Cam pos={pos} target={new THREE.Vector3(0, 0, 0)} />
      <ambientLight intensity={0.15} />
      <directionalLight position={[-6, 4, 5]} intensity={2.8} />
      <Stars />
      <Body body={b} tex={tex} spin={0.004} />
      {limit ? (
        <mesh material={shell}>
          <sphereGeometry args={[limit, 96, 64]} />
        </mesh>
      ) : null}
    </>
  );
};

/** lineup: all bodies side by side at true scale, small stars popping in one after another. */
const Lineup: React.FC<ShotProps> = ({ scene, dur, tex, aspect }) => {
  const frame = useCurrentFrame();
  const bodies = (scene.bodies ?? ["earth", "sun"]).map(resolveBody);
  const n = bodies.length;
  const wide = aspect > 1;
  const long = n > 5 ? Math.ceil(n / 2) : n;
  const lanes = Math.ceil(n / long);
  // along the long screen side every body gets room for its own size; lanes are as thick as the largest body
  const thick = Math.max(...bodies.map((b) => b.radius)) * 2.35;
  const rows = Array.from({ length: lanes }, (_, l) => bodies.slice(l * long, (l + 1) * long));
  const gap = thick * 0.16;
  const len = (row: BodyDef[]) => row.reduce((a, b) => a + b.radius * 2 + gap, -gap);
  const L = Math.max(...rows.map(len));
  const tan = Math.tan((FOV / 2) * (Math.PI / 180));
  const halfV = wide ? (thick * lanes) / 2 : L / 2;
  const halfH = wide ? L / 2 : (thick * lanes) / 2;
  const d = (Math.max(halfV / (wide ? 0.62 : 0.5), halfH / (0.86 * aspect)) / tan) * interpolate(frame, [0, dur], [1.06, 1]);
  return (
    <>
      <Cam pos={new THREE.Vector3(0, 0, d)} target={new THREE.Vector3(0, 0, 0)} />
      <ambientLight intensity={0.22} />
      <directionalLight position={[-6, 4, 6]} intensity={2.6} />
      <Stars />
      {rows.flatMap((row, l) => {
        let at = -len(row) / 2;
        return row.map((b, i) => {
          const c = at + b.radius;
          at += b.radius * 2 + gap;
          const across = ((lanes - 1) / 2 - l) * thick;
          const k = l * long + i;
          const pop = interpolate(frame, [4 + (k * dur * 0.45) / n, 14 + (k * dur * 0.45) / n], [0.001, 1], { ...clamp, easing: Easing.out(Easing.back(1.4)) });
          return (
            <group key={k} position={wide ? [c, across, 0] : [across, -c, 0]} scale={pop}>
              <Body body={b} tex={tex} spin={0.006} glow={0.8} />
            </group>
          );
        });
      })}
    </>
  );
};

/** crowd: every counted star as one dot in a sphere around the Sun. `highlight` lights up some groups and dims the rest. */
const Crowd: React.FC<ShotProps> = ({ scene, dur, aspect }) => {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  const ratio = useThree((st) => st.gl.getPixelRatio());
  const groups = scene.groups ?? [];
  const key = JSON.stringify(groups);
  const { geo, mat } = useMemo(() => {
    const total = groups.reduce((a, g) => a + g.count, 0);
    const pos = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    const size = new Float32Array(total);
    const grp = new Float32Array(total);
    const ord = new Float32Array(total);
    let seed = 20210330 % 2147483647;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let i = 0;
    groups.forEach((g, gi) => {
      const c = new THREE.Color(g.color);
      for (let k = 0; k < g.count; k++, i++) {
        const u = r() * 2 - 1;
        const t = r() * Math.PI * 2;
        const q = Math.sqrt(1 - u * u);
        const rad = 0.12 + 0.88 * Math.cbrt(r());
        pos.set([q * Math.cos(t) * rad, u * rad, q * Math.sin(t) * rad], i * 3);
        col.set([c.r, c.g, c.b], i * 3);
        size[i] = g.size ?? 1;
        grp[i] = gi;
        ord[i] = r();
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aOn", new THREE.BufferAttribute(grp.map((g) => (!scene.highlight || scene.highlight.includes(g) ? 1 : 0)), 1));
    geo.setAttribute("aOrd", new THREE.BufferAttribute(ord, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 }, uFocus: { value: 0 }, uShow: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aOn; attribute float aOrd;
        uniform float uPx; uniform float uFocus; uniform float uShow; varying vec3 vC; varying float vA;
        void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); float on=mix(1.0,aOn,uFocus);
          vC=mix(aColor*0.35,aColor,on); vA=mix(0.22,1.0,on)*smoothstep(aOrd,aOrd+0.04,uShow*1.05);
          gl_PointSize=uPx*aSize*mix(1.0,mix(0.75,1.35,aOn),uFocus)/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0;
          float core=1.0-smoothstep(0.34,0.44,d); float halo=pow(max(0.0,1.0-d),2.0)*0.55;
          gl_FragColor=vec4(mix(vC,vec3(1.0),core*0.06),clamp(core+halo,0.0,1.0)*vA);
          #include <colorspace_fragment>
        }`,
    });
    return { geo, mat };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, JSON.stringify(scene.highlight)]);
  const shell = useMemo(() => shellMaterial("#6f8cff"), []);
  shell.uniforms.uOpacity.value = 0.55;
  mat.uniforms.uPx.value = height * ratio * 0.085 * (aspect > 1 ? 1 : 0.8);
  mat.uniforms.uFocus.value = scene.highlight ? interpolate(frame, [dur * 0.1, dur * 0.3], [0, 1], clamp) : 0;
  mat.uniforms.uShow.value = scene.reveal ? interpolate(frame, [6, dur * 0.7], [0, 1], clamp) : 1;
  const d = frameDist(1, aspect, aspect > 1 ? 0.84 : 0.92) * interpolate(frame, [0, dur], [1.04, 0.96]);
  // the angle continues from scene to scene (seeded by `turns`), so repeated crowd shots are not the same picture
  const a = (scene.turns ?? 0) * Math.PI * 2 + (frame / 30) * 0.16;
  return (
    <>
      <Cam pos={new THREE.Vector3(Math.sin(a) * d, d * 0.22, Math.cos(a) * d)} target={new THREE.Vector3(0, 0, 0)} />
      <Stars />
      <mesh material={shell}>
        <sphereGeometry args={[1.03, 96, 64]} />
      </mesh>
      <Body body={{ name: "Sun", radius: 0.045, star: true, color: "#ffc45e" }} tex={{}} spin={0} />
      <points geometry={geo} material={mat} frustumCulled={false} />
    </>
  );
};

const SHOTS = { engulf: Engulf, fill: Fill, lineup: Lineup, crowd: Crowd,  ladder: Ladder, closeup: Closeup, orbit: Orbit, rings: Rings };

export const Scene3DView: React.FC<{ scene: Scene3D; dur: number }> = ({ scene, dur }) => {
  const { width, height } = useVideoConfig();
  const used = [scene.body, scene.orbiter, ...(scene.bodies ?? [])]
    .filter((x) => x !== undefined)
    .map((x) => resolveBody(x!))
    .map((b) => b.texture)
    .filter((x): x is string => !!x);
  const tex = useTextures([...new Set(used)]);
  const Shot = SHOTS[scene.shot];
  if (!Shot) throw new Error(`Unknown shot "${scene.shot}"`);
  const frame = useCurrentFrame();
  const vertical = height > width;
  const names = scene.shot === "ladder" ? (scene.bodies ?? []).map((b) => resolveBody(b).name) : [];
  const t = interpolate(frame, [0, dur * 0.85], [0, Math.max(0, names.length - 1)], clamp);
  const label = (
    <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 560 : 925, textAlign: "center", fontFamily: "Inter, Arial, sans-serif" }}>
      {names.map((name, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            width: "100%",
            opacity: interpolate(t, [i - 0.45, i - 0.3, i + 0.3, i + 0.45], [i === 0 ? 1 : 0, 1, 1, i === names.length - 1 ? 1 : 0], clamp),
            color: "white",
            fontWeight: 800,
            fontSize: vertical ? 44 : 40,
            letterSpacing: 4,
            textShadow: "0 2px 14px rgba(0,0,0,0.95), 0 0 4px rgba(0,0,0,0.9)",
          }}
        >
          {name.toUpperCase()}
        </div>
      ))}
    </div>
  );
  return tex ? (
    <>
    <ThreeCanvas width={width} height={height} camera={{ fov: FOV, near: 0.1, far: 20000 }}>
      <color attach="background" args={["#04060f"]} />
      <Shot scene={scene} dur={dur} tex={tex} aspect={width / height} />
    </ThreeCanvas>
    {label}
    </>
  ) : null;
};
