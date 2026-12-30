import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { raceFx } from './raceFx';
import { CARS, loadCar } from './raceCar';
import { carOf, NEONS } from './RaceLobby';
import { engine, stopEngine } from './AudioManager';
import type { RacePlayer } from '@/services/race';

const LEN = 220; // 10 000 m səhnədə
const LANE = 2.4;
type Car = { g: THREE.Group; body: THREE.Group; wheels: THREE.Object3D[]; flame: THREE.Mesh; x: number; z: number };
type Props = { players: RacePlayer[]; colors: string[]; done: boolean; view: number; theme: number; onFail: () => void };

export default function Race3D(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
    catch { live.current.onFail(); return; }
    const weak = (navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3;
    const ratio = Math.min(window.devicePixelRatio, weak ? 2 : 2.5); // aydın görüntü üçün
    renderer.setPixelRatio(ratio);
    const lost = (e: Event) => { e.preventDefault(); live.current.onFail(); };
    renderer.domElement.addEventListener('webglcontextlost', lost);
    let gone = false;
    renderer.shadowMap.enabled = !weak;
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
    const flow = new THREE.Group(); scene.add(flow); // hərəkət hissi üçün axan yol nişanları
    const white = mat('#ffffff', .35);
    const red = mat('#ef4444', .4);
    for (let z = 12; z > -LEN - 16; z -= 4) {
      for (let i = 1; i < count; i++) box(.1, .02, 1.8, white, (i - count / 2) * LANE, -.03, z, flow);
      for (const s of [-1, 1]) box(.5, .2, 4, (z / 4) % 2 ? red : white, s * (width / 2 + .25), 0, z, flow);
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
    sunBall.name = 'sun'; sunBall.position.set(0, 10, -LEN - 120); scene.add(sunBall);
    // Finiş tağı və damalı xətt
    const black = mat('#111111');
    for (let i = 0; i < Math.round(width); i++) for (let j = 0; j < 2; j++) {
      const x = -width / 2 + .5 + i;
      box(1, .03, 1, (i + j) % 2 ? black : white, x, -.02, -LEN - j);
      box(1, .7, .3, (i + j) % 2 ? black : white, x, 5 + j * .7, -LEN);
    }
    for (const s of [-1, 1]) box(.5, 6, .5, white, s * (width / 2 + .3), 3, -LEN);

    const label = (text: string, color: string) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const g = c.getContext('2d')!; g.scale(2, 2);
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
      const pick = carOf(p, live.current.players);
      const color = CARS[pick]!.color;
      const g = new THREE.Group(), body = new THREE.Group(), paint = mat(color, p.me ? .25 : 0);
      // Yan profildən çəkilmiş aerodinamik kuzov və şüşə kabin
      const shell = (pts: [number, number][], w: number, m: THREE.Material) => {
        const shape = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
        const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: true, bevelSize: .08, bevelThickness: .1, bevelSegments: 2 });
        geo.translate(0, 0, -w / 2).rotateY(Math.PI / 2); // +u = irəli (-z)
        body.add(new THREE.Mesh(geo, m));
      };
      shell([[-1.25, .4], [1.3, .4], [1.3, .55], [.55, .8], [-1.2, .85]], 1.15, paint);
      shell([[-.8, .82], [.5, .82], [0, 1.22], [-.5, 1.22]], .85, glass);
      box(1.45, .06, .25, paint, 0, 1.02, 1.2, body);
      if (p.neon) box(1.2, .02, 2, new THREE.MeshBasicMaterial({ color: NEONS[p.neon]![1], transparent: true, opacity: .45, depthWrite: false }), 0, .04, 0, g); // alt neon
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
      body.scale.setScalar(1.12); g.add(body, flame, tag); scene.add(g);
      const x = (lane - (count - 1) / 2) * LANE;
      const car: Car = { g, body, wheels, flame, x, z: -Math.min(1, p.distance / 10000) * LEN };
      void loadCar(pick).then(({ model, wheels }) => {
        if (gone) return;
        model.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) m.envMap = env; });
        body.clear(); body.scale.setScalar(1); body.add(model); g.remove(...car.wheels); car.wheels = wheels;
      }).catch(() => { /* model yüklənmədi: sadə maşın qalır */ });
      return car;
    };

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // EffectComposer-də kənar hamarlaması (MSAA) ayrıca verilməlidir
    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.setPixelRatio(ratio);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), .04).texture; // maşın boyasında əkslər
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .4, 1.1);
    composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
    bloom.enabled = !weak;
    const fx = raceFx(scene, width, LEN, calm);
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.fov = camera.aspect < 1.2 ? 72 : 58; // dar telefon ekranı
      camera.updateProjectionMatrix();
    };
    const watch = new ResizeObserver(resize); watch.observe(el); resize();

    let frames = 0, spent = 0;

    const look = new THREE.Vector3(), want = new THREE.Vector3();
    const clock = new THREE.Clock();
    let first = true;
    renderer.setAnimationLoop(() => {
      const raw = clock.getDelta(), dt = Math.min(raw, .05), t = clock.elapsedTime;
      const { players, done, view, theme } = live.current;
      const ids = players.map((p) => p.id).sort(); // zolaq sıralama dəyişəndə sabit qalır
      let focus: Car | undefined, leader: Car | undefined, best = -1;
      for (const p of players) {
        let c = cars.get(p.id);
        if (!c) { c = makeCar(p, ids.indexOf(p.id)); cars.set(p.id, c); c.g.position.set(c.x, 0, c.z); }
        c.z = -Math.min(1, p.distance / 10000) * LEN;
        const gap = c.z - c.g.position.z;
        c.g.position.z += gap * (1 - Math.exp(-dt * 1.8));
        const speed = Math.min(1, Math.abs(gap) / 6);
        for (const w of c.wheels) w.rotation.x -= (w.userData.dir ?? 1) * dt * (done || calm ? speed * 20 : 14 + speed * 16);
        c.body.position.y = calm ? 0 : Math.sin(t * 14 + c.x) * (.015 + speed * .03);
        c.body.rotation.x = speed * .03;
        c.body.rotation.y = calm ? 0 : Math.sin(t * 5 + c.x) * speed * .12; // sükan hərəkəti
        c.flame.visible = p.nitroArmed || speed > .25;
        c.flame.scale.z = .8 + Math.random() * .6;
        if (!calm && speed > .08) fx.smoke(c.g.position.x, c.g.position.z + 1.5, p.nitroArmed);
        if (p.me) { focus = c; if (done) stopEngine(); else engine(.12 + (p.distance / 10000) * .2 + speed * .6 + (p.nitroArmed ? .15 : 0)); }
        if (p.distance > best) { best = p.distance; leader = c; }
      }
      const target = (done ? leader : focus ?? leader)?.g.position;
      if (target) {
        if (done && !calm) want.set(target.x + Math.sin(t * .6) * 7, 3.5, target.z + Math.cos(t * .6) * 7);
        else if (view === 1) want.set(target.x * .3, 22, target.z + 8);
        else if (view === 2) want.set(width / 2 + 2, 2.6, target.z - 1.5);
        else want.set(target.x * .75, 3.4, target.z + 6.4);
        if (first) camera.position.set(want.x + 10, 12, want.z + 14); // giriş uçuşu
        first = false;
        camera.position.lerp(want, 1 - Math.exp(-dt * 2.5));
        look.set(target.x * .85, .8, target.z - (done ? 0 : 5));
        camera.lookAt(look);
        sun.position.set(target.x + 10, 18, target.z + 8); sun.target.position.copy(target);
      }
      // Sürət hissi: hərəkət zamanı görüş bucağı genişlənir
      const rush = !calm && focus ? Math.min(12, Math.abs(focus.z - focus.g.position.z)) : 0;
      const fov = (camera.aspect < 1.2 ? 72 : 58) + rush;
      if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
      fx.weather(theme, dt, camera.position.z);
      if (!done && !calm) flow.position.z = (t * 14) % 8;
      fx.update(dt, t, done);
      composer.render();
      // Zəif telefonda kadr sürəti düşərsə, parıltı söndürülür
      frames++; if (frames > 120) spent += Math.min(raw, .1); // yüklənmə kadrları sayılmır
      if (frames === 300 && spent / 180 > .03) { bloom.enabled = false; renderer.setPixelRatio(Math.min(ratio, 1.6)); composer.setPixelRatio(Math.min(ratio, 1.6)); resize(); }
    });

    return () => {
      gone = true; stopEngine(); renderer.domElement.removeEventListener('webglcontextlost', lost);
      renderer.setAnimationLoop(null); watch.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const x of [m.material].flat()) if (x) { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose(); }
      });
      env.dispose(); pmrem.dispose(); bloom.dispose(); composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [props.players.length]);

  return <div ref={host} className="race-3d" role="img" aria-label="Yarışın 3D görünüşü" />;
}
