import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { elevationDeg, latLonToVec, orbitPoint, propagateRelayPosition, type RelayOrbit } from "@/lib/orbit";
import { flyMs, stepMs, tween } from "@/lib/camera";
import { cn } from "@/lib/utils";
import { Icon } from "./icons";
import { WaypointMarker } from "./map";
import { Brackets } from "./primitives";
import { useToast } from "./toaster";

const texture = (file: string) => `${import.meta.env.BASE_URL}textures/${file}`;

const VIEW = { home: 4.4, min: 1.6, max: 7, fov: 32 };
const ORBIT_SEGMENTS = 256;

type GlobeSite = { latDeg: number; lonDeg: number; localSolarHour: number };

export default function MarsGlobe({
  site,
  relays,
  siteLabel = "You",
  siteOpen = false,
  onToggleSite,
  sitePanel,
  active = true,
  className,
}: {
  site: GlobeSite;
  relays: RelayOrbit[];
  siteLabel?: string;
  siteOpen?: boolean;
  onToggleSite?: () => void;
  sitePanel?: ReactNode;
  active?: boolean;
  className?: string;
}) {
  const toast = useToast();
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const siteRef = useRef<HTMLDivElement>(null);
  const relayRefs = useRef<(HTMLDivElement | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bracketRefs = useRef<(HTMLDivElement | null)[]>([]);
  const view = useRef<{ reset: () => void; zoom: (factor: number) => void } | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(60);

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const wakeRef = useRef<() => void>(() => {});
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (active) wakeRef.current();
  }, [active]);

  const tracked = useMemo(() => {
    const list = relays.map((relay) => {
      const position = orbitPoint(relay);
      return { relay, position, elevation: elevationDeg(site, position) };
    });
    const best = list.reduce<(typeof list)[number] | null>(
      (top, item) => (item.elevation > 0 && (!top || item.elevation > top.elevation) ? item : top),
      null,
    );
    return list.map((item) => ({ ...item, inView: item.elevation > 0, live: item === best }));
  }, [relays, site]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      setFailed(true);
      return;
    }

    let disposed = false;
    const onContextLost = () => setFailed(true);
    canvas.addEventListener("webglcontextlost", onContextLost);
    const owned: { dispose: () => void }[] = [];
    const own = <T extends { dispose: () => void }>(item: T) => {
      owned.push(item);
      return item;
    };
    const css = getComputedStyle(host);
    const token = (name: string) => new THREE.Color(css.getPropertyValue(name).trim());
    const vec = (p: readonly [number, number, number]) => new THREE.Vector3(p[0], p[1], p[2]);

    const scene = new THREE.Scene();
    scene.background = token("--surface-top-bar");
    const camera = new THREE.PerspectiveCamera(VIEW.fov, 1, 0.1, 200);

    const sun = new THREE.DirectionalLight(token("--text-primary"), 3);
    sun.position.copy(vec(latLonToVec(0, site.lonDeg - (site.localSolarHour - 12) * 15, 10)));
    scene.add(sun, new THREE.AmbientLight(token("--text-primary"), 0.45));

    const marsMaterial = own(new THREE.MeshStandardMaterial({ color: token("--surface-inset"), roughness: 1 }));
    const marsMesh = new THREE.Mesh(own(new THREE.SphereGeometry(1, 128, 64)), marsMaterial);
    scene.add(marsMesh);

    const starsMaterial = own(
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.5), side: THREE.BackSide, visible: false }),
    );
    scene.add(new THREE.Mesh(own(new THREE.SphereGeometry(90, 48, 24)), starsMaterial));

    const planes = new Map<string, { orbit: RelayOrbit; live: boolean }>();
    for (const item of tracked) {
      const { relay } = item;
      const key = `${relay.altitudeKm}/${relay.inclinationDeg}/${relay.raanDeg}`;
      planes.set(key, { orbit: relay, live: item.live || (planes.get(key)?.live ?? false) });
    }
    for (const { orbit, live } of planes.values()) {
      const points = Array.from({ length: ORBIT_SEGMENTS }, (_, i) =>
        vec(orbitPoint(orbit, (i / ORBIT_SEGMENTS) * 360)),
      );
      const material = own(
        new THREE.LineBasicMaterial({ color: token("--text-primary"), transparent: true, opacity: live ? 0.85 : 0.35 }),
      );
      scene.add(new THREE.LineLoop(own(new THREE.BufferGeometry().setFromPoints(points)), material));
    }

    const sitePoint = vec(latLonToVec(site.latDeg, site.lonDeg));
    const relayPoints = tracked.map((item) => vec(item.position));
    const linkColor = token("--data-link-high");
    const dotGeometry = own(new THREE.SphereGeometry(0.012, 12, 8));
    const dotMaterial = own(new THREE.MeshBasicMaterial({ color: linkColor }));
    const linkMaterial = own(new THREE.LineBasicMaterial({ color: linkColor }));

    const dotMeshes: THREE.Mesh[] = [];
    const losLines: THREE.Line[] = [];

    relays.forEach((_, i) => {
      const dot = new THREE.Mesh(dotGeometry, dotMaterial);
      dot.position.copy(relayPoints[i]);
      scene.add(dot);
      dotMeshes.push(dot);

      const geometry = own(new THREE.BufferGeometry().setFromPoints([sitePoint, relayPoints[i]]));
      const line = new THREE.Line(geometry, linkMaterial);
      line.visible = tracked[i]?.inView ?? false;
      scene.add(line);
      losLines.push(line);
    });

    const projected = new THREE.Vector3();
    const ray = new THREE.Vector3();
    const hidden = (point: THREE.Vector3) => {
      const origin = camera.position;
      const distance = ray.copy(point).sub(origin).length();
      ray.divideScalar(distance);
      const b = origin.dot(ray);
      const disc = b * b - (origin.lengthSq() - 0.98);
      if (disc <= 0) return false;
      const hit = -b - Math.sqrt(disc);
      return hit > 0 && hit < distance;
    };
    const place = (point: THREE.Vector3, el: HTMLElement | null) => {
      if (!el) return;
      projected.copy(point).project(camera);
      const x = (projected.x * 0.5 + 0.5) * host.clientWidth;
      const y = (-projected.y * 0.5 + 0.5) * host.clientHeight;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.visibility = projected.z < 1 && !hidden(point) ? "visible" : "hidden";
    };
    const render = () => {
      if (disposed) return;
      renderer.render(scene, camera);
      place(sitePoint, siteRef.current);
      relayPoints.forEach((point, i) => place(point, relayRefs.current[i]));
    };

    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const roomy = renderer.capabilities.maxTextureSize >= 16384 && memory >= 8;
    const load = (file: string, limit: number, apply: (map: THREE.Texture) => void) => {
      const image = new Image();
      image.onload = () => {
        if (disposed) return;
        const max = Math.min(limit, renderer.capabilities.maxTextureSize);
        let source: HTMLImageElement | HTMLCanvasElement = image;
        if (image.width > max) {
          source = document.createElement("canvas");
          source.width = max;
          source.height = Math.round((image.height * max) / image.width);
          source.getContext("2d")?.drawImage(image, 0, 0, source.width, source.height);
        }
        const map = own(new THREE.Texture(source));
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        map.needsUpdate = true;
        apply(map);
        render();
      };
      image.onerror = () => {
        if (!disposed) toast(`Texture missing · add public/textures/${file}`, { safety: true });
      };
      image.src = texture(file);
    };
    load(roomy ? "8k_mars.jpg" : "4k_mars.jpg", roomy ? 8192 : 4096, (map) => {
      marsMaterial.map = map;
      marsMaterial.color.set(token("--text-primary"));
      marsMaterial.needsUpdate = true;
    });
    load("4k_stars_milky_way.jpg", 4096, (map) => {
      starsMaterial.map = map;
      starsMaterial.visible = true;
      starsMaterial.needsUpdate = true;
    });

    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.minDistance = VIEW.min;
    controls.maxDistance = VIEW.max;
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.zoomSpeed = 0.7;
    controls.rotateSpeed = 0.6;
    controls.addEventListener("change", () => {
      controls.rotateSpeed = THREE.MathUtils.clamp((camera.position.length() - 1) * 0.28, 0.08, 0.7);
      render();
      wake();
    });

    let raf = 0;
    let cancelFlight = () => {};
    let flying = false;
    let lastTime = performance.now();
    let simTimeS = 0;
    let onScreen = true;
    let bestShown = tracked.findIndex((item) => item.live);
    const labelShown = tracked.map((item) =>
      item.inView ? `${item.relay.name} · el ${Math.round(item.elevation)}°` : item.relay.name,
    );

    const frame = () => {
      raf = 0;
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (playingRef.current) {
        simTimeS += dt * speedRef.current;

        let bestIndex = -1;
        let maxElevation = -999;

        for (let i = 0; i < relays.length; i++) {
          const p = propagateRelayPosition(relays[i], simTimeS);
          relayPoints[i].set(p[0], p[1], p[2]);
          if (dotMeshes[i]) dotMeshes[i].position.copy(relayPoints[i]);

          const el = elevationDeg(site, p);
          const inView = el > 0;
          if (inView && el > maxElevation) {
            maxElevation = el;
            bestIndex = i;
          }

          const line = losLines[i];
          if (line) {
            line.visible = inView;
            if (inView) {
              const posAttr = line.geometry.attributes.position;
              posAttr.setXYZ(0, sitePoint.x, sitePoint.y, sitePoint.z);
              posAttr.setXYZ(1, relayPoints[i].x, relayPoints[i].y, relayPoints[i].z);
              posAttr.needsUpdate = true;
            }
          }

          const label = inView ? `${relays[i].name} · el ${Math.round(el)}°` : relays[i].name;
          const labelEl = labelRefs.current[i];
          if (labelEl && labelShown[i] !== label) {
            labelShown[i] = label;
            labelEl.textContent = label;
          }
        }

        if (bestIndex !== bestShown) {
          const was = bracketRefs.current[bestShown];
          const now = bracketRefs.current[bestIndex];
          if (was) was.style.display = "none";
          if (now) now.style.display = "block";
          bestShown = bestIndex;
        }
      }

      const moved = controls.update();
      render();

      if (moved || flying || (playingRef.current && activeRef.current && onScreen)) {
        raf = requestAnimationFrame(frame);
      }
    };

    const wake = () => {
      if (!raf && !disposed) {
        lastTime = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    wakeRef.current = wake;
    controls.addEventListener("start", () => {
      cancelFlight();
      flying = false;
      goal.distance = camera.position.length();
      wake();
    });
    controls.addEventListener("end", wake);

    const goal = { distance: camera.position.length() };
    const flyTo = (to: THREE.Vector3, ms = flyMs()) => {
      cancelFlight();
      const from = camera.position.clone();
      const d0 = from.length();
      const d1 = THREE.MathUtils.clamp(to.length(), VIEW.min, VIEW.max);
      goal.distance = d1;
      const a = from.clone().normalize();
      const b = to.clone().normalize();
      const angle = a.angleTo(b);
      const rotation = new THREE.Quaternion().setFromUnitVectors(a, b);
      const none = new THREE.Quaternion();
      const lift = Math.min(angle, Math.PI) * 0.45 * Math.max(d0, d1);
      const time = angle < 0.02 && Math.abs(d1 - d0) < 0.02 ? 0 : Math.max(stepMs(), ms * Math.min(1, 0.35 + Math.max(angle / 1.6, Math.abs(d1 - d0) / (VIEW.max - VIEW.min))));
      flying = true;
      controls.target.set(0, 0, 0);
      cancelFlight = tween(
        time,
        (t) => {
          const q = none.clone().slerp(rotation, t);
          const d = THREE.MathUtils.clamp(THREE.MathUtils.lerp(d0, d1, t) + Math.sin(Math.PI * t) * lift, VIEW.min, VIEW.max);
          camera.position.copy(a).applyQuaternion(q).multiplyScalar(d);
          camera.lookAt(0, 0, 0);
          render();
        },
        () => {
          flying = false;
          camera.position.copy(to).setLength(d1);
          controls.update();
          render();
        },
      );
    };

    const home = vec(latLonToVec(site.latDeg - 6, site.lonDeg + 20, VIEW.home));
    const reset = () => flyTo(home);
    view.current = {
      reset,
      zoom: (factor) => {
        const distance = THREE.MathUtils.clamp(goal.distance * factor, VIEW.min, VIEW.max);
        flyTo(camera.position.clone().setLength(distance), stepMs());
      },
    };

    const caster = new THREE.Raycaster();
    const onDouble = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      caster.setFromCamera(ndc, camera);
      const hit = caster.intersectObject(marsMesh, false)[0];
      if (!hit) return;
      const distance = THREE.MathUtils.clamp(Math.min(goal.distance, camera.position.length()) * 0.6, VIEW.min, VIEW.max);
      flyTo(hit.point.clone().normalize().multiplyScalar(distance));
    };
    canvas.addEventListener("dblclick", onDouble);

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, roomy ? 2 : 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const half = Math.tan(THREE.MathUtils.degToRad(VIEW.fov / 2));
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / Math.min(camera.aspect, 1)));
      camera.updateProjectionMatrix();
      render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const sight = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      if (onScreen) wake();
    });
    sight.observe(host);
    camera.position.copy(home).setLength(VIEW.max);
    camera.lookAt(0, 0, 0);
    goal.distance = VIEW.max;
    resize();
    reset();
    wake();

    return () => {
      disposed = true;
      view.current = null;
      observer.disconnect();
      sight.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      cancelFlight();
      cancelAnimationFrame(raf);
      canvas.removeEventListener("dblclick", onDouble);
      controls.dispose();
      owned.forEach((item) => item.dispose());
      renderer.dispose();
    };
  }, [site, tracked, toast]);

  if (failed)
    return (
      <div className={cn("relative flex items-center justify-center bg-inset p-xl", className)}>
        <p className="t-body-m text-fg-secondary">3D view unavailable · WebGL is off or the graphics context was lost</p>
      </div>
    );

  return (
    <div ref={hostRef} className={cn("relative overflow-hidden", className)}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Mars with the relay orbits. Drag to rotate, pinch or scroll to zoom, double-click to fly to a spot."
        className="absolute inset-0 block size-full cursor-grab touch-none active:cursor-grabbing"
      />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {tracked.map((item, i) => (
          <div
            key={item.relay.id}
            ref={(el) => {
              relayRefs.current[i] = el;
            }}
            className="invisible absolute top-0 left-0"
          >
            <Badge variant="marker" className="-top-[14px] -left-[13px] mw-reveal absolute">
              <span aria-hidden="true" className="flex size-[14px] shrink-0 items-center justify-center">
                <span className="block size-[10px] -rotate-45 border border-canvas bg-link-high" />
              </span>
              <span
                ref={(el) => {
                  labelRefs.current[i] = el;
                }}
              >
                {item.inView ? `${item.relay.name} · el ${Math.round(item.elevation)}°` : item.relay.name}
              </span>
            </Badge>
            <div
              ref={(el) => {
                bracketRefs.current[i] = el;
              }}
              style={{ display: item.live ? "block" : "none" }}
            >
              <Brackets className="-top-[20px] -left-[20px] size-[40px]" />
            </div>
          </div>
        ))}

        <div ref={siteRef} className="invisible absolute top-0 left-0">
          <div className="pointer-events-auto">
            <WaypointMarker label={siteLabel} x={0} y={0} selected={false} onSelect={onToggleSite} />
          </div>
          {siteOpen && sitePanel ? (
            <div className="pointer-events-auto absolute -top-[28px] left-[48px]">{sitePanel}</div>
          ) : null}
        </div>
      </div>

      <div className="absolute left-lg bottom-lg z-10 flex items-center gap-xs rounded-sm border border-line-subtle bg-top-bar/90 px-sm py-xs md:left-xl">
        <Button
          variant="ghost"
          size="icon"
          className="size-7 text-fg hover:bg-raised"
          aria-label={playing ? "Pause orbit simulation" : "Play orbit simulation"}
          onClick={() => {
            setPlaying((p) => {
              const next = !p;
              playingRef.current = next;
              if (next) wakeRef.current();
              return next;
            });
          }}
        >
          <Icon name={playing ? "pause" : "play"} size={14} />
        </Button>
        <span className="hidden t-label-s text-fg-secondary sm:inline">Orbit speed:</span>
        {[1, 10, 60, 120].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setSpeed(s);
              speedRef.current = s;
              wakeRef.current();
            }}
            className={cn(
              "rounded px-1.5 py-0.5 t-data-telemetry text-xs transition-colors cursor-pointer",
              speed === s ? "bg-brand text-canvas font-medium" : "text-fg-secondary hover:text-fg hover:bg-raised",
            )}
          >
            {s}×
          </button>
        ))}
      </div>

      <div className="absolute right-lg bottom-lg z-10 flex flex-col gap-sm md:right-xl">
        <Button variant="map" size="icon" aria-label="Center on site" onClick={() => view.current?.reset()}>
          <Icon name="locate" size={20} />
        </Button>
        <Button variant="map" size="icon" aria-label="Zoom in" onClick={() => view.current?.zoom(0.8)}>
          <Icon name="plus" size={20} />
        </Button>
        <Button variant="map" size="icon" aria-label="Zoom out" onClick={() => view.current?.zoom(1.25)}>
          <Icon name="minus" size={20} />
        </Button>
      </div>
    </div>
  );
}
