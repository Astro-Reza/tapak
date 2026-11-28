import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { ProfileSample } from "@/engine";
import type { CameraPose } from "@/features/fov/camera-rig";
import { TERRAIN_GLB } from "./load";

export const FOV_H = 70;
const vFov = (aspect: number) => (2 * Math.atan(Math.tan((FOV_H * Math.PI) / 360) / aspect) * 180) / Math.PI;

export type Projected = { x: number; y: number; visible: boolean; front: boolean };

export type TerrainApi = {
  draw: (pose: CameraPose) => void;
  project: (points: { x: number; y: number; z: number }[]) => Projected[];
};

export function TerrainView({
  route,
  heightAt,
  onReady,
  className,
}: {
  route: ProfileSample[];
  heightAt: (x: number, z: number) => number;
  onReady: (api: TerrainApi | null) => void;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const setRouteRef = useRef<((r: ProfileSample[]) => void) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current!;
    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setError("3D view unavailable: this device or browser has WebGL turned off.");
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    const scene = new THREE.Scene();
    const SKY = 0xcfa982;
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 900, 4500);
    scene.add(new THREE.HemisphereLight(0xfff1e0, 0x5a3a26, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(-600, 500, -300);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(vFov(1366 / 938), 1, 0.3, 9000);
    camera.rotation.order = "YXZ";
    const routeGroup = new THREE.Group();
    scene.add(routeGroup);
    let terrainLoaded = false;
    let w = 0, h = 0;

    const fit = () => {
      const cw = el.clientWidth, ch = el.clientHeight;
      if (cw === w && ch === h) return;
      w = cw;
      h = ch;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h || 1;
      camera.fov = vFov(camera.aspect);
      camera.updateProjectionMatrix();
    };
    const draw = (pose: CameraPose) => {
      if (!terrainLoaded || renderer.getContext().isContextLost()) return;
      fit();
      if (!w || !h) return;
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, -pose.yaw, pose.roll);
      renderer.render(scene, camera);
    };
    const v = new THREE.Vector3();
    const project = (points: { x: number; y: number; z: number }[]) =>
      points.map((p) => {
        v.set(p.x, p.y, p.z).project(camera);
        const front = Number.isFinite(v.z) && v.z < 1;
        return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, front, visible: front && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
      });
    const setRoute = (r: ProfileSample[]) => {
      routeGroup.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
      routeGroup.clear();
      if (r.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(r.map((p) => new THREE.Vector3(p.x, heightAt(p.x, p.z) + 0.35, p.z)));
      routeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, r.length * 3, 0.15, 4), new THREE.MeshBasicMaterial({ color: 0xd9663a })));
    };
    setRouteRef.current = setRoute;

    const onLost = (e: Event) => {
      e.preventDefault();
      setLost(true);
    };
    const onRestored = () => setLost(false);
    renderer.domElement.addEventListener("webglcontextlost", onLost);
    renderer.domElement.addEventListener("webglcontextrestored", onRestored);

    const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    new GLTFLoader()
      .setDRACOLoader(draco)
      .loadAsync(TERRAIN_GLB)
      .then((gltf) => {
        if (disposed) return;
        let terrain: THREE.Mesh | null = null;
        gltf.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) terrain = o as THREE.Mesh;
        });
        if (!terrain) throw new Error("no mesh in terrain GLB");
        const mesh = terrain as THREE.Mesh;
        mesh.geometry.computeVertexNormals();
        ((mesh.material as THREE.MeshStandardMaterial).color ??= new THREE.Color()).set(0xf0b080);
        scene.add(gltf.scene);
        scene.updateMatrixWorld(true);
        terrainLoaded = true;
        setReady(true);
        onReady({ draw, project });
      })
      .catch((e: Error) => !disposed && setError(`3D terrain failed to load: ${e.message}. Map and telemetry still work.`));
    return () => {
      disposed = true;
      onReady(null);
      setRouteRef.current = null;
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onRestored);
      draco.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat.dispose());
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    if (ready) setRouteRef.current?.(route);
  }, [ready, route]);

  return (
    <div ref={host} className={className} role="img" aria-label="First-person 3D view of the HiRISE terrain along the planned route">
      {error ? <p role="alert" className="absolute inset-0 grid place-items-center p-xl text-center t-body-m text-danger">{error}</p> : null}
      {lost ? <p role="alert" className="absolute inset-0 grid place-items-center bg-scrim t-body-m text-caution">Graphics context lost · restoring the 3D view…</p> : null}
      {!ready && !error ? <p role="status" className="absolute inset-0 grid place-items-center t-body-m text-fg-secondary">Loading 3D terrain…</p> : null}
    </div>
  );
}
