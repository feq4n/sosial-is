/** Maşın modeli: manuelhintermayr/three-js-car-example (MIT), bax public/assets/models/car.LICENSE.txt */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let cache: Promise<[THREE.Group, HTMLImageElement]> | null = null;
const load = () => cache ??= Promise.all([
  new GLTFLoader().loadAsync('/assets/models/car.glb').then((g) => g.scene),
  new THREE.ImageLoader().loadAsync('/assets/models/car.png'),
]).catch((e) => { cache = null; throw e; });

export async function loadCar(color: string) {
  const [scene, image] = await load();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d')!; g.drawImage(image, 0, 0);
  g.fillStyle = color; g.fillRect(189, 53, 44, 44); g.fillRect(277, 97, 44, 44); // kuzov və dam
  const map = new THREE.CanvasTexture(canvas); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace;
  const paint = new THREE.MeshStandardMaterial({ map, roughness: .4, metalness: .25 });
  const model = scene.clone(true);
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry = m.geometry.clone(); m.material = paint; m.castShadow = true; } });
  model.updateMatrixWorld(true);
  const wheels: THREE.Object3D[] = [];
  for (const name of ['Cylinder023', 'Cylinder024']) {
    const axle = model.getObjectByName(name); if (!axle) continue;
    const pivot = new THREE.Group(); new THREE.Box3().setFromObject(axle).getCenter(pivot.position);
    model.add(pivot); pivot.attach(axle); wheels.push(pivot);
  }
  model.rotation.y = Math.PI; model.scale.setScalar(.8);
  return { model, wheels };
}
