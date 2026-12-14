// Carátula 3D del menú principal: los 5 coches del mod girando en una plataforma, luz de atardecer.
(function () {
  const host = document.getElementById('cover'); if (!host || !window.THREE || !window.KEV_CARS) return;
  const T = window.THREE;
  let R; try { R = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); host.appendChild(R.domElement);
  R.domElement.style.cssText = 'width:100%;height:100%;display:block';
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 0.1, 100);
  sc.add(new T.HemisphereLight(0xffe2b8, 0x5a3b2a, 0.95));
  const sun = new T.DirectionalLight(0xffc98a, 1.5); sun.position.set(-4, 5, 5); sc.add(sun);
  const rim = new T.DirectionalLight(0x9ec3ff, 0.55); rim.position.set(5, 2, -4); sc.add(rim);
  const disc = new T.Mesh(new T.CylinderGeometry(3.7, 3.85, 0.14, 64), new T.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.85 })); disc.position.y = -0.1; sc.add(disc);
  const ring = new T.Mesh(new T.TorusGeometry(3.66, 0.035, 8, 96), new T.MeshBasicMaterial({ color: 0xffc46b })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.02; sc.add(ring);
  const carousel = new T.Group(); sc.add(carousel);
  for (let m = 0; m < 5; m++) {
    const C = window.KEV_CARS[m]; if (!C) continue;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(C.pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(C.uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(C.nor || C.norm || C.normal, 3));
    if (C.idx) g.setIndex(C.idx);
    const tx = new T.TextureLoader().load(C.tex); tx.colorSpace = T.SRGBColorSpace; tx.flipY = true;
    const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ map: tx, roughness: 0.45 }));
    mesh.scale.setScalar(0.62); mesh.position.y = 0.28;
    const slot = new T.Group(); const a = m / 5 * Math.PI * 2; slot.position.set(Math.sin(a) * 2.45, 0, Math.cos(a) * 2.45); slot.rotation.y = a + Math.PI / 2; slot.add(mesh); carousel.add(slot);
  }
  function size() { const w = host.clientWidth || 1, h = host.clientHeight || 1; R.setSize(w, h, false); cam.aspect = w / h; cam.position.set(0, w / h < 1.4 ? 4.6 : 3.2, w / h < 1.4 ? 11.5 : 8.6); cam.lookAt(0, 0.4, 0); cam.updateProjectionMatrix(); }
  window.addEventListener('resize', size); size();
  const t0 = performance.now(); let raf = 0;
  function loop(now) {
    const menu = document.getElementById('menu');
    if (menu && menu.style.display === 'none') { raf = 0; return; }       // pausa mientras se juega
    carousel.rotation.y = (now - t0) / 1000 * 0.28; ring.rotation.z = carousel.rotation.y * 0.5;
    R.render(sc, cam); raf = requestAnimationFrame(loop);
  }
  const iv = setInterval(() => { const menu = document.getElementById('menu'); if (menu && menu.style.display !== 'none' && !raf) { size(); raf = requestAnimationFrame(loop); } }, 600);
  raf = requestAnimationFrame(loop);
})();
