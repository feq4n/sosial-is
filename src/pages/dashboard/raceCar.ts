/** Maşın modelləri: public/race/models. Teksturalar ayrıca fayldır (CSP blob: ünvanlarını bloklayır). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const CARS = [
  { file: 'blue-sports-car', color: '#3b82f6' }, { file: 'red-sports-car', color: '#ef4444' },
  { file: 'supercar', color: '#f97316' }, { file: 'gt-race-car', color: '#e5e7eb' },
  { file: 'black-sports-car', color: '#a78bfa' },
] as const;
const cache = new Map<string, Promise<[THREE.Group, THREE.Texture, THREE.Texture, THREE.Texture]>>();

export async function loadCar(index: number) {
  const { file } = CARS[index % CARS.length]!;
  let job = cache.get(file);
  if (!job) {
    job = Promise.all([
      new GLTFLoader().loadAsync(`/race/models/${file}.glb`).then((g) => g.scene),
      ...['', '-mr', '-n'].map((s) => new THREE.TextureLoader().loadAsync(`/race/models/${file}${s}.jpg`)),
    ]) as Promise<[THREE.Group, THREE.Texture, THREE.Texture, THREE.Texture]>;
    cache.set(file, job);
    job.catch(() => cache.delete(file));
  }
  const [scene, map, mr, normalMap] = await job;
  for (const t of [map, mr, normalMap]) { t.flipY = false; t.anisotropy = 8; }
  map.colorSpace = THREE.SRGBColorSpace;
  const paint = new THREE.MeshStandardMaterial({ map, roughnessMap: mr, metalnessMap: mr, normalMap, normalScale: new THREE.Vector2(1, -1), roughness: 1, metalness: .8, envMapIntensity: .9 });
  const model = scene.clone(true);
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = paint; m.castShadow = true; } });
  model.rotation.y = Math.PI; // modellərin önü +z-dir
  model.scale.setScalar(1.45);
  model.updateMatrixWorld(true);
  model.position.y = -new THREE.Box3().setFromObject(model).min.y; // təkərlər yolun üstündə
  const wheels = [0, 1, 2, 3].flatMap((i) => model.getObjectByName(`wheel${i}`) ?? []);
  for (const w of wheels) w.userData.dir = -1; // model 180° çevrildiyi üçün ox tərsinədir
  return { model, wheels };
}
