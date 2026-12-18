import React, {useMemo} from "react";
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import * as THREE from "three";
import {loadFont} from "@remotion/google-fonts/Baloo2";

const {fontFamily} = loadFont();

// 10 detik @ 30fps. Daftarkan di Root.tsx:
// <Composition id="Scene1" component={Scene1Kartrid} durationInFrames={SCENE1_DURATION} fps={30} width={1920} height={1080} />
export const SCENE1_DURATION = 300;

const C = {
  bg: "#12303A",
  brass: "#E3A72F",
  copper: "#D0743C",
  ink: "#0C1A1F",
  cream: "#FFF6E0",
  coral: "#F25C54",
};

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

// Mesh toon + outline tebal (trik inverted hull)
const Part: React.FC<{geometry: THREE.BufferGeometry; color: string; glow?: number}> = ({geometry, color, glow = 0}) => (
  <group>
    <mesh geometry={geometry}>
      <meshToonMaterial color={color} emissive={color} emissiveIntensity={glow} />
    </mesh>
    <mesh geometry={geometry} scale={1.05}>
      <meshBasicMaterial color={C.ink} side={THREE.BackSide} />
    </mesh>
  </group>
);

const Cartridge: React.FC<{lift: number; glowBullet: number; glowCase: number}> = ({lift, glowBullet, glowCase}) => {
  const caseGeo = useMemo(() => new THREE.CylinderGeometry(0.5, 0.56, 2.2, 48), []);
  const rimGeo = useMemo(() => new THREE.CylinderGeometry(0.62, 0.62, 0.14, 48), []);
  const bulletGeo = useMemo(() => {
    const pts = [[0, -0.7], [0.42, -0.7], [0.42, 0.1], [0.38, 0.3], [0.28, 0.5], [0.14, 0.65], [0, 0.7]];
    return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40);
  }, []);

  return (
    <group>
      <Part geometry={caseGeo} color={C.brass} glow={glowCase} />
      <group position={[0, -1.03, 0]}>
        <Part geometry={rimGeo} color={C.brass} glow={glowCase} />
      </group>
      {/* lubang selongsong, kelihatan pas peluru keangkat */}
      <mesh position={[0, 1.101, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.44, 40]} />
        <meshBasicMaterial color={C.ink} />
      </mesh>
      <group position={[0, 1.2 + lift, 0]}>
        <Part geometry={bulletGeo} color={C.copper} glow={glowBullet} />
      </group>
    </group>
  );
};

// Muncul dengan efek pop, bisa dikasih batas frame
const Pop: React.FC<{from: number; until?: number; style?: React.CSSProperties; children: React.ReactNode}> = ({
  from,
  until = Infinity,
  style,
  children,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (frame < from || frame >= until) return null;
  const s = spring({frame: frame - from, fps, config: {damping: 11}});
  return <div style={{position: "absolute", transform: `scale(${s})`, transformOrigin: "left center", ...style}}>{children}</div>;
};

const bubble: React.CSSProperties = {
  background: C.cream,
  color: C.ink,
  border: `6px solid ${C.ink}`,
  borderRadius: 36,
  padding: "10px 36px",
  fontSize: 88,
  fontWeight: 800,
  boxShadow: `8px 8px 0 ${C.ink}`,
  lineHeight: 1.1,
};

const LINES: [number, number, string][] = [
  [0, 85, "Ini bukan peluru,"],
  [85, 150, "peluru itu cuma ujungnya,"],
  [150, 205, "dan letaknya ada di dalam selongsong."],
  [205, SCENE1_DURATION, "Keseluruhan benda ini namanya kartrid."],
];

export const Scene1Kartrid: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();

  const intro = spring({frame, fps, config: {damping: 10}});
  const lift = interpolate(frame, [55, 85, 115, 145], [0, 1.3, 1.3, 0], {...clamp, easing: Easing.inOut(Easing.cubic)});
  const glowBullet = interpolate(frame, [80, 90, 135, 145], [0, 0.45, 0.45, 0], clamp);
  const glowCase = Math.max(
    interpolate(frame, [150, 160, 195, 205], [0, 0.45, 0.45, 0], clamp),
    interpolate(frame, [210, 225], [0, 0.35], clamp),
  );
  const glowAllBullet = Math.max(glowBullet, interpolate(frame, [210, 225], [0, 0.35], clamp));
  const line = LINES.find(([a, b]) => frame >= a && frame < b);

  return (
    <AbsoluteFill style={{background: C.bg, fontFamily}}>
      <ThreeCanvas width={width} height={height} camera={{position: [0, 0.4, 7.5], fov: 35}}>
        <ambientLight intensity={1.1} />
        <directionalLight position={[3, 5, 4]} intensity={2} />
        <group position={[-1.4, -0.7, 0]} scale={intro} rotation={[0.12, 0.5 + frame * 0.012, 0]}>
          <Cartridge lift={lift} glowBullet={glowAllBullet} glowCase={glowCase} />
        </group>
      </ThreeCanvas>

      <Pop from={10} until={85} style={{left: 1150, top: 330}}>
        <div style={{...bubble, background: C.coral, color: C.cream}}>Bukan peluru!</div>
      </Pop>
      <Pop from={85} until={150} style={{left: 1150, top: 230}}>
        <div style={bubble}>Peluru</div>
        <div style={{fontSize: 48, color: C.cream, marginTop: 18, marginLeft: 12}}>cuma bagian ujung</div>
      </Pop>
      <Pop from={150} until={205} style={{left: 1150, top: 480}}>
        <div style={bubble}>Selongsong</div>
      </Pop>
      <Pop from={205} style={{left: 1150, top: 360}}>
        <div style={{...bubble, background: C.brass, fontSize: 120}}>Kartrid</div>
      </Pop>

      {line && (
        <div
          style={{
            position: "absolute",
            bottom: 70,
            width: "100%",
            textAlign: "center",
            fontSize: 58,
            fontWeight: 700,
            color: C.cream,
            textShadow: `3px 3px 0 ${C.ink}, -3px 3px 0 ${C.ink}, 3px -3px 0 ${C.ink}, -3px -3px 0 ${C.ink}`,
          }}
        >
          {line[2]}
        </div>
      )}
    </AbsoluteFill>
  );
};
