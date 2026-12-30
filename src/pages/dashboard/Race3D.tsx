import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { RacePlayer } from '@/services/race';

const LEN = 220; // 10 000 m səhnədə
const LANE = 2.4;
type Car = { g: THREE.Group; body: THREE.Group; wheels: THREE.Object3D[]; flame: THREE.Mesh; x: number; z: number };
type Props = { players: RacePlayer[]; colors: string[]; done: boolean; onFail: () => void };

export default function Race3D(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
    catch { live.current.onFail(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2a1b4d');
    scene.fog = new THREE.Fog('#7a3b6b', 45, 150);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
    scene.add(new THREE.HemisphereLight('#ffd9b0', '#203050', 1.6));
    const sun = new THREE.DirectionalLight('#ffd08a', 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });
    scene.add(sun, sun.target);

    const mat = (color: string, glow = 0) => new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .2, emissive: color, emissiveIntensity: glow, flatShading: true });
    const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z); parent.add(o); return o;
    };

    // Yol, torpaq, kənar bordürlər. Maşınlar -z istiqamətində gedir.
    const count = Math.max(2, live.current.players.length);
    const width = count * LANE + 1;
    const mid = -LEN / 2;
    box(300, .1, LEN + 200, mat('#1f6b4a'), 0, -.2, mid).receiveShadow = true;
    box(width, .1, LEN + 40, mat('#2c2f3a'), 0, -.1, mid).receiveShadow = true;
    const white = mat('#ffffff', .35);
    const red = mat('#ef4444', .4);
    for (let z = 12; z > -LEN - 16; z -= 4) {
      for (let i = 1; i < count; i++) box(.1, .02, 1.8, white, (i - count / 2) * LANE, -.03, z);
      for (const s of [-1, 1]) box(.5, .2, 4, (z / 4) % 2 ? red : white, s * (width / 2 + .25), 0, z);
    }
    // Ağaclar, işıq dirəkləri, dağlar, günəş
    const leaf = mat('#22a06b'), trunk = mat('#7c4a2d'), lamp = mat('#ffe9a3', 2), pole = mat('#4b5563');
    const cone = new THREE.ConeGeometry(1.3, 3.2, 6);
    for (let z = 10, i = 0; z > -LEN - 30; z -= 7, i++) {
      for (const s of [-1, 1]) {
        const x = s * (width / 2 + 3 + ((i * 7 + s * 3 + 9) % 6));
        box(.4, 1.2, .4, trunk, x, .5, z);
        const t = new THREE.Mesh(cone, leaf); t.position.set(x, 2.6, z); scene.add(t);
        if (i % 3 === 0) { const px = s * (width / 2 + 1.2); box(.15, 4, .15, pole, px, 2, z); box(.8, .2, .4, lamp, px - s * .3, 4, z); }
      }
    }
    const hill = mat('#4c2f6f');
    for (let i = 0; i < 16; i++) {
      const h = 14 + ((i * 11) % 17);
      const m = new THREE.Mesh(new THREE.ConeGeometry(h, h, 5), hill);
      m.position.set((i % 2 ? 1 : -1) * (45 + (i % 4) * 9), h / 2 - 1, 10 - i * 18); scene.add(m);
    }
    const sunBall = new THREE.Mesh(new THREE.CircleGeometry(26, 32), new THREE.MeshBasicMaterial({ color: '#ffb457', fog: false }));
    sunBall.position.set(0, 10, -LEN - 120); scene.add(sunBall);
    // Finiş tağı və damalı xətt
    const black = mat('#111111');
    for (let i = 0; i < Math.round(width); i++) for (let j = 0; j < 2; j++) {
      const x = -width / 2 + .5 + i;
      box(1, .03, 1, (i + j) % 2 ? black : white, x, -.02, -LEN - j);
      box(1, .7, .3, (i + j) % 2 ? black : white, x, 5 + j * .7, -LEN);
    }
    for (const s of [-1, 1]) box(.5, 6, .5, white, s * (width / 2 + .3), 3, -LEN);

    const label = (text: string, color: string) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const g = c.getContext('2d')!;
      g.fillStyle = '#000a'; g.fillRect(0, 0, 256, 64);
      g.fillStyle = color; g.fillRect(0, 56, 256, 8);
      g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(text, 128, 40, 240);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      s.scale.set(2.2, .55, 1); return s;
    };
    const glass = mat('#9bdcff', .2), lights = mat('#fff7c2', 2), tail = mat('#ff2a2a', 1.5);
    const tyre = new THREE.CylinderGeometry(.34, .34, .3, 12).rotateZ(Math.PI / 2);
    const cars = new Map<string, Car>();
    const makeCar = (p: RacePlayer, lane: number): Car => {
      const color = live.current.colors[lane % live.current.colors.length]!;
      const g = new THREE.Group(), body = new THREE.Group(), paint = mat(color, p.me ? .25 : 0);
      box(1.35, .4, 2.5, paint, 0, .55, 0, body);
      box(1.05, .42, 1.1, glass, 0, .95, .25, body);
      box(1.1, .1, .8, paint, 0, 1.2, .3, body);
      box(1.5, .1, .4, paint, 0, 1.05, 1.15, body);
      for (const s of [-1, 1]) {
        box(.1, .3, .15, paint, s * .5, .85, 1.15, body);
        box(.3, .14, .06, lights, s * .42, .6, -1.27, body);
        box(.3, .14, .06, tail, s * .42, .6, 1.27, body);
      }
      const wheels = [[-.75, -.8], [.75, -.8], [-.75, .8], [.75, .8]].map(([x, z]) => {
        const w = new THREE.Mesh(tyre, black); w.position.set(x!, .34, z!);
        box(.32, .12, .42, white, 0, 0, 0, w); g.add(w); return w;
      });
      body.traverse((o) => { o.castShadow = true; });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.6, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: .85 }));
      flame.position.set(0, .55, 2.1); flame.visible = false;
      const tag = label(p.me ? 'SİZ' : p.name, color); tag.position.y = 2.1;
      g.add(body, flame, tag); scene.add(g);
      const x = (lane - (count - 1) / 2) * LANE;
      return { g, body, wheels, flame, x, z: -Math.min(1, p.distance / 10000) * LEN };
    };

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.fov = camera.aspect < 1.2 ? 72 : 58; // dar telefon ekranı
      camera.updateProjectionMatrix();
    };
    const watch = new ResizeObserver(resize); watch.observe(el); resize();

    const look = new THREE.Vector3(), want = new THREE.Vector3();
    const clock = new THREE.Clock();
    let first = true;
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
      const { players, done } = live.current;
      const ids = players.map((p) => p.id).sort(); // zolaq sıralama dəyişəndə sabit qalır
      let focus: Car | undefined, leader: Car | undefined, best = -1;
      for (const p of players) {
        let c = cars.get(p.id);
        if (!c) { c = makeCar(p, ids.indexOf(p.id)); cars.set(p.id, c); c.g.position.set(c.x, 0, c.z); }
        c.z = -Math.min(1, p.distance / 10000) * LEN;
        const gap = c.z - c.g.position.z;
        c.g.position.z += gap * (1 - Math.exp(-dt * 1.8));
        const speed = Math.min(1, Math.abs(gap) / 6);
        for (const w of c.wheels) w.rotation.x -= dt * (3 + speed * 30);
        c.body.position.y = calm ? 0 : Math.sin(t * 14 + c.x) * (.015 + speed * .03);
        c.body.rotation.x = speed * .07;
        c.flame.visible = p.nitroArmed || speed > .25;
        c.flame.scale.z = .8 + Math.random() * .6;
        if (p.me) focus = c;
        if (p.distance > best) { best = p.distance; leader = c; }
      }
      const target = (done ? leader : focus)?.g.position;
      if (target) {
        if (done && !calm) want.set(target.x + Math.sin(t * .6) * 7, 3.5, target.z + Math.cos(t * .6) * 7);
        else want.set(target.x * .7, 4.6, target.z + 8.5);
        if (first) camera.position.set(want.x + 10, 12, want.z + 14); // giriş uçuşu
        first = false;
        camera.position.lerp(want, 1 - Math.exp(-dt * 2.5));
        look.set(target.x * .85, .8, target.z - (done ? 0 : 5));
        camera.lookAt(look);
        sun.position.set(target.x + 10, 18, target.z + 8); sun.target.position.copy(target);
      }
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null); watch.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const x of [m.material].flat()) if (x) { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose(); }
      });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [props.players.length]);

  return <div ref={host} className="race-3d" role="img" aria-label="Yarışın 3D görünüşü" />;
}
