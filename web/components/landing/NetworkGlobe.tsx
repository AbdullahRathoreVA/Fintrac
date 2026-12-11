"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const R = 1.55;
const NODE_COUNT = 170;
const ARC_COUNT = 30;
const FLAGGED = [11, 46, 87, 120, 149];
const CYAN = new THREE.Color("#22d3ee");
const VIOLET = new THREE.Color("#8b7cf6");
const ROSE = new THREE.Color("#fb7185");

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fibonacciSphere(n: number, r: number) {
  const pts: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const theta = golden * i;
    pts.push(new THREE.Vector3(Math.cos(theta) * rad * r, y * r, Math.sin(theta) * rad * r));
  }
  return pts;
}

interface Arc {
  curve: THREE.QuadraticBezierCurve3;
  flagged: boolean;
  speed: number;
  offset: number;
}

function buildArcs(pts: THREE.Vector3[], rand: () => number): Arc[] {
  const arcs: Arc[] = [];
  const make = (a: number, b: number, flagged: boolean) => {
    const ang = pts[a].angleTo(pts[b]);
    const mid = pts[a].clone().add(pts[b]).multiplyScalar(0.5).setLength(R * (1 + ang * 0.32));
    arcs.push({
      curve: new THREE.QuadraticBezierCurve3(pts[a].clone(), mid, pts[b].clone()),
      flagged,
      speed: 0.1 + rand() * 0.16,
      offset: rand(),
    });
  };
  // Two arcs into every flagged node so the red "suspicious" flows are visible.
  for (const f of FLAGGED) {
    let added = 0;
    for (let guard = 0; guard < 400 && added < 2; guard++) {
      const b = Math.floor(rand() * pts.length);
      const ang = pts[f].angleTo(pts[b]);
      if (b !== f && ang > 0.45 && ang < 1.3) {
        make(b, f, true);
        added++;
      }
    }
  }
  for (let guard = 0; guard < 3000 && arcs.length < ARC_COUNT; guard++) {
    const a = Math.floor(rand() * pts.length);
    const b = Math.floor(rand() * pts.length);
    if (a === b || FLAGGED.includes(a) || FLAGGED.includes(b)) continue;
    const ang = pts[a].angleTo(pts[b]);
    if (ang < 0.35 || ang > 1.5) continue;
    make(a, b, false);
  }
  return arcs;
}

const atmosphereVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const atmosphereFragment = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float f = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.6);
    gl_FragColor = vec4(uColor, f * 0.75);
  }
`;

function Globe({ animate }: { animate: boolean }) {
  const group = useRef<THREE.Group>(null);
  const nodes = useRef<THREE.InstancedMesh>(null);
  const packets = useRef<THREE.InstancedMesh>(null);
  const halos = useRef<(THREE.Mesh | null)[]>([]);
  const { invalidate } = useThree();

  const data = useMemo(() => {
    const rand = mulberry32(20260411);
    const pts = fibonacciSphere(NODE_COUNT, R);
    const arcs = buildArcs(pts, rand);
    const lines = arcs.map((arc) => {
      const geom = new THREE.BufferGeometry().setFromPoints(arc.curve.getPoints(56));
      const mat = new THREE.LineBasicMaterial({
        color: arc.flagged ? ROSE : rand() > 0.5 ? CYAN : VIOLET,
        transparent: true,
        opacity: arc.flagged ? 0.55 : 0.22,
        depthWrite: false,
      });
      return new THREE.Line(geom, mat);
    });
    const wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(R * 0.995, 3)),
      new THREE.LineBasicMaterial({ color: "#3b82f6", transparent: true, opacity: 0.07, depthWrite: false }),
    );
    const starPos = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const v = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(3 + rand() * 3.5);
      starPos.set([v.x, v.y, v.z], i * 3);
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeom,
      new THREE.PointsMaterial({ color: "#9ab8ff", size: 0.018, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    return { pts, arcs, lines, wire, stars, rand };
  }, []);

  useEffect(() => {
    return () => {
      for (const l of data.lines) {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      }
      data.wire.geometry.dispose();
      (data.wire.material as THREE.Material).dispose();
      data.stars.geometry.dispose();
      (data.stars.material as THREE.Material).dispose();
    };
  }, [data]);

  useLayoutEffect(() => {
    const mesh = nodes.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    data.pts.forEach((p, i) => {
      const flagged = FLAGGED.includes(i);
      o.position.copy(p);
      o.scale.setScalar(flagged ? 2.1 : 0.7 + data.rand() * 0.6);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, flagged ? ROSE : c.copy(CYAN).lerp(VIOLET, data.rand()));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const pk = packets.current;
    if (pk) {
      data.arcs.forEach((arc, i) => pk.setColorAt(i, arc.flagged ? ROSE : CYAN));
      if (pk.instanceColor) pk.instanceColor.needsUpdate = true;
    }
    halos.current.forEach((h, i) => {
      if (!h) return;
      const n = data.pts[FLAGGED[i]].clone().normalize();
      h.position.copy(n.clone().multiplyScalar(R * 1.004));
      h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    });
    invalidate();
  }, [data, invalidate]);

  const uniforms = useMemo(() => ({ uColor: { value: new THREE.Color("#38bdf8") } }), []);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const elapsed = useRef(1.2);

  useFrame((state, delta) => {
    if (animate) elapsed.current += Math.min(delta, 0.05);
    const t = elapsed.current;
    const g = group.current;
    if (g) {
      if (animate) g.rotation.y += Math.min(delta, 0.05) * 0.07;
      const targetX = 0.32 + (animate ? state.pointer.y * 0.08 : 0);
      const targetZ = animate ? -state.pointer.x * 0.05 : 0;
      g.rotation.x += (targetX - g.rotation.x) * 0.05;
      g.rotation.z += (targetZ - g.rotation.z) * 0.05;
    }
    const pk = packets.current;
    if (pk) {
      data.arcs.forEach((arc, i) => {
        const p = (t * arc.speed + arc.offset) % 1;
        arc.curve.getPoint(p, v);
        tmp.position.copy(v);
        tmp.scale.setScalar(0.5 + Math.sin(p * Math.PI) * 0.9);
        tmp.updateMatrix();
        pk.setMatrixAt(i, tmp.matrix);
      });
      pk.instanceMatrix.needsUpdate = true;
    }
    halos.current.forEach((h, i) => {
      if (!h) return;
      const f = (t * 0.55 + i * 0.21) % 1;
      h.scale.setScalar(1 + f * 2.6);
      (h.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.85;
    });
  });

  return (
    <group ref={group} rotation={[0.32, -0.6, 0]}>
      <mesh>
        <sphereGeometry args={[R * 0.985, 48, 48]} />
        <meshBasicMaterial color="#061024" transparent opacity={0.88} />
      </mesh>
      <primitive object={data.wire} />
      <mesh>
        <sphereGeometry args={[R * 1.06, 48, 48]} />
        <shaderMaterial
          vertexShader={atmosphereVertex}
          fragmentShader={atmosphereFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <instancedMesh ref={nodes} args={[undefined, undefined, NODE_COUNT]}>
        <sphereGeometry args={[0.016, 10, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {data.lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      <instancedMesh ref={packets} args={[undefined, undefined, data.arcs.length]}>
        <sphereGeometry args={[0.022, 10, 10]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.95} />
      </instancedMesh>
      {FLAGGED.map((f, i) => (
        <mesh
          key={f}
          ref={(m) => {
            halos.current[i] = m;
          }}
        >
          <ringGeometry args={[0.045, 0.058, 40]} />
          <meshBasicMaterial color={ROSE} transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <primitive object={data.stars} />
    </group>
  );
}

export default function NetworkGlobe({ animate }: { animate: boolean }) {
  return (
    <Canvas
      className="!absolute inset-0"
      camera={{ position: [0, 0, 4.7], fov: 42 }}
      dpr={[1, 1.75]}
      flat
      frameloop={animate ? "always" : "demand"}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      aria-hidden
    >
      <Globe animate={animate} />
    </Canvas>
  );
}
