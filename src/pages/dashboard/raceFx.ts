import * as THREE from 'three';

/** Səhnə effektləri: səma, ulduzlar, tribunalar, məsafə tağları, tüstü və fişənglər. */
export function raceFx(scene: THREE.Scene, width: number, len: number, calm: boolean) {
  const tone = { low: { value: new THREE.Color(.42, .09, .18) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: tone,
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 low; varying float h; void main(){ vec3 c = mix(low, vec3(.012,.008,.07), smoothstep(0.,.4,h)); gl_FragColor = vec4(c,1.); }',
  }));
  sky.position.z = -len / 2; scene.add(sky);

  // Hissəciklər kvadrat yox, yumşaq dairə kimi görünsün.
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const ctx = dot.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#fff'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 64, 64);
  const round = new THREE.CanvasTexture(dot);
  const points = (n: number, size: number, fog = true) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: round, size, vertexColors: true, transparent: true, opacity: .85, depthWrite: false, fog }));
    p.frustumCulled = false; scene.add(p);
    return { geo, pos: geo.attributes.position as THREE.BufferAttribute, col: geo.attributes.color as THREE.BufferAttribute, vel: new Float32Array(n * 3), life: new Float32Array(n), next: 0, n };
  };
  type Pool = ReturnType<typeof points>;
  const spawn = (s: Pool, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color) => {
    const i = s.next; s.next = (i + 1) % s.n;
    s.pos.setXYZ(i, x, y, z); s.col.setXYZ(i, c.r, c.g, c.b); s.vel.set([vx, vy, vz], i * 3); s.life[i] = life;
  };
  const step = (s: Pool, dt: number, gravity: number) => {
    for (let i = 0; i < s.n; i++) {
      if (s.life[i]! <= 0) continue;
      s.life[i]! -= dt; s.vel[i * 3 + 1]! -= gravity * dt;
      if (s.life[i]! <= 0) s.pos.setXYZ(i, 0, -999, 0);
      else s.pos.setXYZ(i, s.pos.getX(i) + s.vel[i * 3]! * dt, s.pos.getY(i) + s.vel[i * 3 + 1]! * dt, s.pos.getZ(i) + s.vel[i * 3 + 2]! * dt);
    }
    s.pos.needsUpdate = s.col.needsUpdate = true;
  };

  const stars = points(350, 1.3, false);
  const white = new THREE.Color('#ffffff');
  for (let i = 0; i < 350; i++) stars.pos.setXYZ(i, (Math.random() - .5) * 500, 30 + Math.random() * 150, -len - 60 + Math.random() * 80);

  // Tribunalar və tullanan azarkeşlər (InstancedMesh: bir çəkiliş çağırışı)
  const standMat = new THREE.MeshStandardMaterial({ color: '#37305c' });
  const seats: THREE.Vector3[] = [];
  for (const z of [-6, -len / 2, -len + 8]) for (const s of [-1, 1]) for (let row = 0; row < 3; row++) {
    const x = s * (width / 2 + 10 + row * 1.2);
    const step3 = new THREE.Mesh(new THREE.BoxGeometry(1.2, .8 + row * .8, 16), standMat);
    step3.position.set(x, (.8 + row * .8) / 2 - .2, z); scene.add(step3);
    for (let k = 0; k < 12; k++) seats.push(new THREE.Vector3(x, .9 + row * .8, z - 7 + k * 1.25));
  }
  const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.22, .35, 3, 6), new THREE.MeshStandardMaterial(), seats.length);
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  seats.forEach((_, i) => crowd.setColorAt(i, color.setHSL((i * .137) % 1, .75, .6)));
  crowd.frustumCulled = false; scene.add(crowd);

  // Hər 2500 metrdə neon tağ
  ['#22d3ee', '#a78bfa', '#f472b6'].forEach((c, k) => {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(width / 2 + .6, .12, 8, 40, Math.PI), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 }));
    arch.position.z = -len * (k + 1) / 4; scene.add(arch);
  });

  const dust = points(400, .5), sparks = points(600, .9, false);
  let wait = 0;
  // Neon şəhər: pəncərəli binalar
  const win = document.createElement('canvas'); win.width = 64; win.height = 128;
  const g = win.getContext('2d')!; g.fillStyle = '#0b0b1d'; g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 124; y += 10) for (let x = 6; x < 60; x += 12) if (Math.random() > .45) { g.fillStyle = ['#ffe29a', '#67e8f9', '#f9a8d4'][Math.floor(Math.random() * 3)]!; g.fillRect(x, y, 6, 5); }
  const tex = new THREE.CanvasTexture(win); tex.colorSpace = THREE.SRGBColorSpace;
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshBasicMaterial({ map: tex }), 64);
  const block = new THREE.Object3D();
  for (let i = 0; i < 64; i++) {
    block.position.set((i % 2 ? 1 : -1) * (width / 2 + 17 + Math.random() * 14), -.2, 15 - Math.floor(i / 2) * (len + 50) / 32);
    block.scale.set(4 + Math.random() * 3, 8 + Math.random() * 22, 5); block.updateMatrix(); city.setMatrixAt(i, block.matrix);
  }
  city.frustumCulled = false; scene.add(city);

  const drops = new Float32Array(400 * 6);
  const place = (k: number, y: number, near: number) => {
    const px = (Math.random() - .5) * 30, pz = near - 3 - Math.random() * 28;
    drops.set([px, y, pz, px + .08, y + .9, pz], k * 6);
  };
  for (let k = 0; k < 400; k++) place(k, Math.random() * 14, 0);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(drops, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#9ec5ff', transparent: true, opacity: .45 }));
  rain.frustumCulled = false; scene.add(rain);

  const themes = [
    { low: [.42, .09, .18], fog: '#7a3b6b', city: false, rain: false },
    { low: [.16, .03, .32], fog: '#24124a', city: true, rain: false },
    { low: [.05, .09, .14], fog: '#1c2a3a', city: true, rain: true },
  ] as const;
  let current = -1;

  return {
    weather(theme: number, dt: number, near: number) {
      if (theme !== current) {
        current = theme; const v = themes[theme] ?? themes[0];
        tone.low.value.setRGB(v.low[0], v.low[1], v.low[2]); scene.fog?.color.set(v.fog);
        city.visible = v.city; rain.visible = v.rain;
        const sun = scene.getObjectByName('sun') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
        if (sun) { // gecə temalarında günəşin yerinə ay
          sun.visible = !v.rain; sun.material.color.set(v.city ? '#dbe4ff' : '#ffb457');
          sun.scale.setScalar(v.city ? .3 : 1); sun.position.y = v.city ? 58 : 10;
        }
      }
      if (!rain.visible || calm) return;
      for (let k = 0; k < 400; k++) {
        const y = drops[k * 6 + 1]! - 24 * dt;
        if (y < 0) place(k, 14, near);
        else { drops[k * 6 + 1] = y; drops[k * 6 + 4] = y + .9; }
      }
      rainGeo.attributes.position!.needsUpdate = true;
    },
    smoke(x: number, z: number, nitro: boolean) {
      color.set(nitro ? '#38bdf8' : '#9ca3af');
      spawn(dust, x + (Math.random() - .5), .4, z, (Math.random() - .5), Math.random(), 2 + Math.random() * 3, .5, color);
    },
    update(dt: number, t: number, done: boolean) {
      seats.forEach((s, i) => {
        dummy.position.set(s.x, s.y + (calm ? 0 : Math.abs(Math.sin(t * (done ? 9 : 3) + i * 1.7)) * (done ? .5 : .12)), s.z);
        dummy.updateMatrix(); crowd.setMatrixAt(i, dummy.matrix);
      });
      crowd.instanceMatrix.needsUpdate = true;
      stars.col.setXYZ(Math.floor(Math.random() * 350), white.r * Math.random(), 1, 1); stars.col.needsUpdate = true;
      wait -= dt;
      if (done && !calm && wait <= 0) {
        wait = .45;
        color.setHSL(Math.random(), 1, .6);
        const x = (Math.random() - .5) * 24, y = 8 + Math.random() * 7, z = -len + (Math.random() - .5) * 20;
        for (let i = 0; i < 70; i++) {
          const v = new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 4);
          spawn(sparks, x, y, z, v.x, v.y, v.z, 1.4, color);
        }
      }
      step(dust, dt, -.5); step(sparks, dt, 5);
    },
  };
}
