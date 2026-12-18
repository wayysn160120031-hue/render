import React, {useLayoutEffect, useMemo} from "react";
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import {useThree} from "@react-three/fiber";
import * as THREE from "three";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {loadFont} from "@remotion/google-fonts/Outfit";

const {fontFamily} = loadFont("normal", {weights: ["600", "800"], subsets: ["latin"]});

// 10 detik @ 30fps. Daftarkan di Root.tsx:
// <Composition id="Scene1" component={Scene1KartridV2} durationInFrames={SCENE1_DURATION} fps={30} width={1920} height={1080} />
export const SCENE1_DURATION = 300;

const FOV = 35;
const BASE = -1.6; // tinggi lantai
const LAND = 8; // frame kartrid mendarat
const RESEAT = 152; // frame peluru masuk lagi ke selongsong

const C = {
  bg: "#0E262E",
  floor: "#17414D",
  brass: "#D9A441",
  copper: "#C8733E",
  cream: "#FFF3DA",
  coral: "#F0554D",
  rim: "#6FD3E8",
  ink: "#07161B",
};

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mod = (a: number, b: number) => ((a % b) + b) % b;
// getaran yang cepat mereda (impact shake + rebound)
const shake = (f: number, start: number, amp: number) =>
  f < start ? 0 : amp * Math.exp(-(f - start) / 5) * Math.sin((f - start) * 2.4);

// Kamera: low angle naik ke sejajar mata (crane), push-in, orbit pelan, plus getaran.
// Dipakai dua kali: buat kamera 3D dan buat nempelin label 2D ke benda 3D.
const makeCamera = (frame: number, aspect: number) => {
  const az = interpolate(frame, [0, SCENE1_DURATION], [-0.5, 0.4]);
  const r = interpolate(frame, [0, SCENE1_DURATION], [10, 6.6], {easing: Easing.inOut(Easing.quad)});
  const y = interpolate(frame, [0, 120, SCENE1_DURATION], [-0.6, 0.2, 1.0]);
  const sh = shake(frame, LAND, 0.07) + shake(frame, RESEAT, 0.035);
  const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 100);
  cam.position.set(r * Math.sin(az) + sh, y + sh * 0.6, r * Math.cos(az));
  cam.lookAt(1.1, 0, 0); // geser target biar kartrid di kiri, label di kanan
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
};

const CameraRig: React.FC<{frame: number; aspect: number}> = ({frame, aspect}) => {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    const c = makeCamera(frame, aspect);
    camera.position.copy(c.position);
    camera.quaternion.copy(c.quaternion);
    camera.updateMatrixWorld();
  });
  return null;
};

// Pantulan studio buat logam (dibikin lokal, nggak butuh internet)
const Env: React.FC = () => {
  const {gl, scene} = useThree();
  useLayoutEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    (scene as any).environmentIntensity = 0.7;
    return () => {
      env.dispose();
      pm.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);
  return null;
};

// Tekstur goresan halus buat micro detail permukaan logam
const useScratches = () =>
  useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    g.fillStyle = "#8a8a8a";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const x = rand(i) * 512;
      const y = rand(i + 500) * 512;
      const len = 10 + rand(i + 900) * 70;
      const a = rand(i + 1300) * Math.PI * 2;
      g.strokeStyle = rand(i + 1700) > 0.5 ? "#d0d0d0" : "#4a4a4a";
      g.lineWidth = 0.5 + rand(i + 2100) * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    return t;
  }, []);

const Part: React.FC<{geometry: THREE.BufferGeometry; color: string; rough: THREE.Texture; glow: number; roughness?: number}> = ({
  geometry,
  color,
  rough,
  glow,
  roughness = 0.6,
}) => (
  <mesh geometry={geometry} castShadow receiveShadow>
    <meshPhysicalMaterial
      color={color}
      metalness={1}
      roughness={roughness}
      roughnessMap={rough}
      emissive={color}
      emissiveIntensity={glow}
      clearcoat={0.3}
      clearcoatRoughness={0.4}
    />
  </mesh>
);

// Origin kartrid ada di dasar (biar squash and stretch tumpu ke lantai)
const Cartridge: React.FC<{lift: number; wobble: number; glowBullet: number; glowCase: number; rough: THREE.Texture}> = ({
  lift,
  wobble,
  glowBullet,
  glowCase,
  rough,
}) => {
  const g = useMemo(
    () => ({
      body: new THREE.CylinderGeometry(0.5, 0.56, 2.2, 64),
      rim: new THREE.CylinderGeometry(0.62, 0.62, 0.14, 64),
      groove: new THREE.TorusGeometry(0.555, 0.022, 12, 64),
      cannelure: new THREE.TorusGeometry(0.42, 0.024, 12, 64),
      bullet: new THREE.LatheGeometry(
        [[0, -0.7], [0.42, -0.7], [0.42, 0.1], [0.38, 0.3], [0.28, 0.5], [0.14, 0.65], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)),
        64,
      ),
    }),
    [],
  );
  const flat = [Math.PI / 2, 0, 0] as const;
  return (
    <group>
      <group position={[0, 1.17, 0]}>
        <Part geometry={g.body} color={C.brass} rough={rough} glow={glowCase} />
        <group position={[0, -0.75, 0]} rotation={flat}>
          <Part geometry={g.groove} color={C.brass} rough={rough} glow={glowCase} />
        </group>
      </group>
      <group position={[0, 0.07, 0]}>
        <Part geometry={g.rim} color={C.brass} rough={rough} glow={glowCase} roughness={0.5} />
      </group>
      {/* lubang selongsong, baru kelihatan pas peluru keangkat */}
      <mesh position={[0, 2.272, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.44, 48]} />
        <meshStandardMaterial color={C.ink} roughness={1} />
      </mesh>
      <group position={[0, 2.37 + lift, 0]} rotation={[0, 0, wobble]}>
        <Part geometry={g.bullet} color={C.copper} rough={rough} glow={glowBullet} roughness={0.45} />
        {[-0.02, -0.3].map((y) => (
          <group key={y} position={[0, y, 0]} rotation={flat}>
            <Part geometry={g.cannelure} color={C.copper} rough={rough} glow={glowBullet} roughness={0.45} />
          </group>
        ))}
      </group>
    </group>
  );
};

// Bokeh jauh di belakang: kedalaman ruang + parallax waktu kamera orbit
const Bokeh: React.FC<{frame: number}> = ({frame}) => (
  <>
    {Array.from({length: 10}, (_, i) => (
      <mesh
        key={i}
        position={[
          (rand(i) - 0.5) * 18 + Math.sin(frame * 0.01 + i) * 0.3,
          rand(i + 20) * 5 - 0.8 + Math.cos(frame * 0.012 + i) * 0.2,
          -7 - rand(i + 40) * 4,
        ]}
      >
        <circleGeometry args={[0.5 + rand(i + 60) * 0.9, 40]} />
        <meshBasicMaterial color={i % 2 ? C.rim : C.brass} transparent opacity={0.1 + rand(i + 80) * 0.12} depthWrite={false} fog={false} />
      </mesh>
    ))}
  </>
);

// Debu melayang pelan
const Dust: React.FC<{frame: number}> = ({frame}) => (
  <>
    {Array.from({length: 60}, (_, i) => {
      const sp = 0.004 + rand(i + 3) * 0.012;
      return (
        <mesh
          key={i}
          position={[(rand(i) - 0.5) * 9 + Math.sin(frame * 0.02 + i) * 0.25, BASE + mod(rand(i + 7) * 6 + frame * sp, 6), (rand(i + 11) - 0.5) * 7 - 0.5]}
          scale={0.015 + rand(i + 13) * 0.03}
        >
          <sphereGeometry args={[1, 8, 8]} />
          <meshBasicMaterial color="#FFE9B8" transparent opacity={0.5} fog={false} />
        </mesh>
      );
    })}
  </>
);

// Shockwave di lantai
const Ring: React.FC<{frame: number; start: number; maxR: number; color: string}> = ({frame, start, maxR, color}) => {
  const p = (frame - start) / 22;
  if (p < 0 || p > 1) return null;
  const r = maxR * (1 - (1 - p) ** 3);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, BASE + 0.005, 0]}>
      <ringGeometry args={[r, r + 0.08 + 0.05 * p, 64]} />
      <meshBasicMaterial color={color} transparent opacity={0.7 * (1 - p)} depthWrite={false} fog={false} />
    </mesh>
  );
};

// Label 2D: pop-in membal + getar kecil pas muncul
const Chip: React.FC<{from: number; until?: number; top: number; accent: string; title: string; sub?: string; size?: number}> = ({
  from,
  until = Infinity,
  top,
  accent,
  title,
  sub,
  size = 76,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (frame < from || frame >= until) return null;
  const s = spring({frame: frame - from, fps, config: {damping: 11}});
  const out = interpolate(frame, [until - 6, until], [1, 0], clamp);
  const rot = Math.sin((frame - from) * 1.8) * 5 * Math.exp(-(frame - from) / 6);
  return (
    <div
      style={{
        position: "absolute",
        left: 1290,
        top,
        transform: `scale(${s}) rotate(${rot}deg)`,
        transformOrigin: "left center",
        opacity: out,
        background: "rgba(7,22,27,0.78)",
        border: `3px solid ${accent}`,
        borderRadius: 24,
        padding: "14px 36px 14px 28px",
        display: "flex",
        alignItems: "center",
        gap: 22,
        color: C.cream,
      }}
    >
      <div style={{width: 18, height: 18, borderRadius: 9, background: accent, flexShrink: 0}} />
      <div>
        <div style={{fontSize: size, fontWeight: 800, lineHeight: 1.1}}>{title}</div>
        {sub && <div style={{fontSize: 40, fontWeight: 600, color: accent}}>{sub}</div>}
      </div>
    </div>
  );
};

// Callout: garis yang "digambar" dari label ke benda
const Callout: React.FC<{from: number; until: number; ay: number; tx: number; ty: number; color: string; width: number; height: number}> = ({
  from,
  until,
  ay,
  tx,
  ty,
  color,
  width,
  height,
}) => {
  const frame = useCurrentFrame();
  if (frame < from || frame >= until) return null;
  const p = interpolate(frame, [from, from + 12], [0, 1], clamp);
  const o = interpolate(frame, [until - 6, until], [1, 0], clamp);
  return (
    <svg width={width} height={height} style={{position: "absolute", inset: 0, opacity: o}}>
      <line x1={1275} y1={ay} x2={tx} y2={ty} stroke={color} strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} />
      <circle cx={tx} cy={ty} r={10 + 3 * Math.sin(frame * 0.4)} fill={color} opacity={p} />
    </svg>
  );
};

const LINES: [number, number, string, string][] = [
  [0, 85, "Ini bukan peluru,", "peluru"],
  [85, 150, "peluru itu cuma ujungnya,", "peluru"],
  [150, 205, "dan letaknya ada di dalam selongsong.", "selongsong"],
  [205, SCENE1_DURATION, "Keseluruhan benda ini namanya kartrid.", "kartrid"],
];

export const Scene1KartridV2: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const rough = useScratches();

  // Jatuh, mendarat, squash and stretch
  const tl = LAND / fps;
  const drop = frame < LAND ? 3.2 * (1 - (frame / fps / tl) ** 2) : 0;
  const squash = frame < LAND ? -0.1 : spring({frame: frame - LAND, fps, from: 0.28, to: 0, config: {damping: 7, stiffness: 240}});
  const sy = 1 - squash;
  const sxz = 1 + squash * 0.5;

  // Peluru: ancang-ancang turun dikit, melesat naik (overshoot), lalu masuk lagi dengan hentakan
  const antic = interpolate(frame, [64, 78, 80], [0, -0.14, 0], clamp);
  const up = spring({frame: frame - 80, fps, config: {damping: 9, stiffness: 110}});
  const down = spring({frame: frame - 148, fps, config: {damping: 14, stiffness: 220}});
  const lift = Math.max(-0.03, 1.5 * (up - down) + antic);
  const wobble = Math.sin((frame - 80) * 0.3) * 0.07 * (up - down);

  // Sorotan: bagian yang dibahas berdenyut
  const pulse = 0.65 + 0.35 * Math.sin(frame * 0.35);
  const win = (a: number, b: number, c: number, d: number) => interpolate(frame, [a, b, c, d], [0, 1, 1, 0], clamp);
  const kGlow = interpolate(frame, [212, 226], [0, 0.35], clamp) * (0.8 + 0.2 * Math.sin(frame * 0.2));
  const glowBullet = Math.max(win(88, 96, 140, 150) * 0.5 * pulse, kGlow);
  const glowCase = Math.max(win(158, 166, 198, 206) * 0.5 * pulse, kGlow);

  // Proyeksi titik 3D ke piksel layar, biar callout nempel ke benda walau kamera gerak
  const cam = makeCamera(frame, width / height);
  const proj = (x: number, y: number, z = 0) => {
    const v = new THREE.Vector3(x, y, z).project(cam);
    return {x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height};
  };
  const pBullet = proj(0, BASE + 2.37 + lift + 0.2);
  const pCase = proj(0, BASE + 1.17);
  const pTop = proj(0, BASE + 3.1);
  const pBottom = proj(0, BASE);
  const bx = pCase.x + 210;
  const bp = interpolate(frame, [212, 232], [0, 1], clamp);

  const line = LINES.find(([a, b]) => frame >= a && frame < b);

  return (
    <AbsoluteFill style={{background: C.bg, fontFamily}}>
      <ThreeCanvas width={width} height={height} shadows camera={{fov: FOV, near: 0.1, far: 100}}>
        <color attach="background" args={[C.bg]} />
        <fog attach="fog" args={[C.bg, 11, 26]} />
        <CameraRig frame={frame} aspect={width / height} />
        <Env />

        {/* tiga titik: key hangat, rim dingin dari belakang, pengisi lembut */}
        <hemisphereLight args={["#9fd8e6", "#10252c", 0.35]} />
        <spotLight position={[4, 7, 5]} angle={0.5} penumbra={0.9} intensity={260} color="#FFD9A0" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005} />
        <directionalLight position={[-5, 3, -5]} intensity={2.5} color={C.rim} />

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, BASE, 0]} receiveShadow>
          <circleGeometry args={[14, 64]} />
          <meshStandardMaterial color={C.floor} roughness={0.55} metalness={0.1} />
        </mesh>

        <Bokeh frame={frame} />
        <Dust frame={frame} />
        <Ring frame={frame} start={LAND} maxR={3.2} color={C.cream} />
        <Ring frame={frame} start={RESEAT} maxR={1.6} color={C.brass} />

        <group position={[0, BASE + drop, 0]} scale={[sxz, sy, sxz]}>
          <Cartridge lift={lift} wobble={wobble} glowBullet={glowBullet} glowCase={glowCase} rough={rough} />
        </group>
      </ThreeCanvas>

      {/* vignette */}
      <AbsoluteFill style={{background: "radial-gradient(ellipse at 45% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 100%)", pointerEvents: "none"}} />

      <Callout from={90} until={150} ay={205} tx={pBullet.x} ty={pBullet.y} color={C.copper} width={width} height={height} />
      <Callout from={160} until={205} ay={775} tx={pCase.x} ty={pCase.y} color={C.brass} width={width} height={height} />

      {frame >= 212 && (
        <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
          <path
            d={`M ${bx} ${pTop.y} h 22 V ${pBottom.y} h -22 M ${bx + 22} ${(pTop.y + pBottom.y) / 2} H 1275`}
            fill="none"
            stroke={C.cream}
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={1 - bp}
          />
        </svg>
      )}

      <Chip from={10} until={85} top={440} accent={C.coral} title="✕ Bukan peluru" />
      <Chip from={88} until={150} top={150} accent={C.copper} title="Peluru" sub="cuma bagian ujung" />
      <Chip from={158} until={205} top={720} accent={C.brass} title="Selongsong" />
      <Chip from={214} top={440} accent={C.cream} title="Kartrid" size={110} />

      {line && (
        <div
          style={{
            position: "absolute",
            bottom: 70,
            width: "100%",
            textAlign: "center",
            fontSize: 58,
            fontWeight: 600,
            color: C.cream,
            textShadow: `0 4px 18px ${C.ink}, 0 0 4px ${C.ink}`,
          }}
        >
          {line[2].split(line[3])[0]}
          <span style={{fontWeight: 800, color: C.brass}}>{line[3]}</span>
          {line[2].split(line[3])[1]}
        </div>
      )}
    </AbsoluteFill>
  );
};
