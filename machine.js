/* ============================================================
   MORA ROBOTICS — scroll-driven 3D of the Mk3
   ------------------------------------------------------------
   This loads the REAL CAD geometry — models/mk3.glb, built from
   69 STL bodies exported directly out of jireon_mk3 v14 via a live
   Fusion MCP connection — rather than reconstructing the machine
   from primitives. Every color is the actual Fusion appearance
   material, baked into the GLB per part. Units are millimetres.

     X = width   (+X is the machine's right)
     Y = height  (Y = 0 is the ground)
     Z = length  (+Z is the front)

   GLB NODE NAMING — every mesh is named "<Component>__<BodyName>",
   exactly matching its source STL filename, e.g.
   "TiltBed__Tote", "Chassis__ChassisTub". The code below buckets
   meshes into animation groups by reading that prefix, with a
   handful of hand-picked exceptions (battery split out of
   Electronics; motors split out of Drivetrain; the two actuator
   halves) — see splitBucket() below.

   COORDINATE SPACE — two flavours, confirmed by comparing exported
   STL bounds against known Fusion coordinates:
     • Chassis, TiltBed, LoadCells, Electronics, Drivetrain,
       TiltActuator were exported with their real occurrence
       transform baked in (all were identity transforms in the
       source file), so their geometry is already in WORLD space.
     • TrackPod was exported once, straight from the shared
       component, so it's in LOCAL space with its origin already
       at the apex axle — which is also the rock axis, so it's
       reused for all four wheel pods via clone + reposition
       (+ mirroring for the left-hand pair — confirmed by checking
       that the left/right pods' world bounding boxes are true
       mirror images, not just translated copies).

   Exact reference points, read from named bodies:
     bed pivot ....... (Y=173,  Z=−285)  — body "PivotPin"
     actuator anchor . (Y=74,   Z=109)   — body "ActuatorAnchorPin"
     actuator clevis . (Y=175,  Z=−120)  — body "ClevisPin"
     pod pivots ...... X ±60.5, Z ±185, Y=0 (local)

   NOT in the real file: a "Gate" body. The CAD has the guide rails,
   leadscrews, and towers for a tailgate, but the panel itself
   hasn't been modelled yet, so it's still a placeholder box here,
   positioned against the real GateGuide/GateMotorTower parts.

   If the CAD changes, re-run the export and rebuild mk3.glb — ask
   me to do this via the live Fusion connection again.

   FIXED (this pass):
   • Pods were rendering 100 mm too high — the local geometry already
     has the axle baked in at local Y≈100, and the placement code was
     ALSO adding 100, double-counting it. Fixed by recentring the pod
     geometry once (translate -100 in Y) so local Y=0 now coincides
     with the axle, verified against a real GLTFLoader parse of the
     actual GLB before and after.
   • The camera used to treat the tilt+gate window (p≈.50–.80) as a
     pass-through between two unrelated poses — it was climbing
     higher and retreating further for the whole window instead of
     settling. It now holds a steady, close, near-eye-level plateau
     centred on the actuator's own working height (p≈.56–.74).
   ============================================================ */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const HOST = document.querySelector('[data-machine3d]');
if (HOST) boot(HOST);

async function boot(host) {
  const canvas = host.querySelector('canvas');
  if (!canvas) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    host.classList.add('m3-fail');   // CSS falls back to the static caption list
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  host.classList.add('m3-live', 'm3-loading');

  const place = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  /* ---------- scene ---------- */
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 12000);

  scene.add(new THREE.HemisphereLight(0xE8F0EA, 0x24382C, 1.15));
  const key = new THREE.DirectionalLight(0xFFF6E8, 2.0); key.position.set(700, 1300, 900); scene.add(key);
  const fill = new THREE.DirectionalLight(0xBFD4C6, 0.75); fill.position.set(-900, 500, -600); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xFFFFFF, 0.5); rim.position.set(-200, 300, -1200); scene.add(rim);

  const world = new THREE.Group();
  scene.add(world);

  /* soft contact shadow */
  {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g2 = c.getContext('2d').createRadialGradient(64, 64, 4, 64, 64, 62);
    g2.addColorStop(0, 'rgba(0,0,0,.42)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    const ctx = c.getContext('2d'); ctx.fillStyle = g2; ctx.fillRect(0, 0, 128, 128);
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1300, 620),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2; sh.position.y = 1; world.add(sh);
  }

  /* ============ LOAD THE REAL GEOMETRY ============ */
  const glbURL = new URL('models/mk3.glb', import.meta.url);   // resolves next to this file regardless of which page loaded it
  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(glbURL.href);
  } catch (e) {
    host.classList.remove('m3-loading');
    host.classList.add('m3-fail');
    return;
  }

  // Re-route a body to a different animation bucket than its raw
  // component name — the three cases where I split or merged parts
  // for the explode animation.
  function splitBucket(group, body) {
    if (group === 'Electronics') return body === 'BatteryPack' ? 'Battery' : 'Brain';
    if (group === 'Drivetrain') {
      if (body === 'Motor_L') return 'MotorL';
      if (body === 'Motor_R') return 'MotorR';
      return 'Chassis';                              // belts & pulleys ride with the tub
    }
    if (group === 'TiltActuator') return body.startsWith('ActuatorBody') ? 'ActuatorBody' : 'ActuatorRod';
    return group;                                     // Chassis, TiltBed, LoadCells, TrackPod unchanged
  }

  const PIVOT = new THREE.Vector3(0, 173, -285);        // exact — body "PivotPin"

  const buckets = {};                                   // name -> THREE.Group, added to `world`
  const bucket = name => buckets[name] || (buckets[name] = (() => { const g = new THREE.Group(); world.add(g); return g; })());

  const bed = new THREE.Group();
  bed.position.copy(PIVOT);
  world.add(bed);

  const podTemplate = [];                               // raw meshes for the shared TrackPod geometry

  // Collect every mesh FIRST, into a plain array — traverse() walks the
  // live scene graph by iterating each node's children array in place,
  // so reparenting a mesh (bucket().add(obj)) *during* that walk shifts
  // the very array being iterated and silently truncates the traversal
  // partway through. Bucketing has to happen in a separate pass after
  // collection is complete.
  const allMeshes = [];
  gltf.scene.traverse(obj => { if (obj.isMesh) allMeshes.push(obj); });

  allMeshes.forEach(obj => {
    const [group, body] = obj.name.split('__');
    obj.castShadow = obj.receiveShadow = false;

    if (group === 'TrackPod') { podTemplate.push(obj); return; }

    if (group === 'TiltBed') {
      // Baked-world-space mesh going into a group whose origin is the
      // pivot — cancel the group's offset so the mesh still renders
      // at its correct world position, while now rotating about PIVOT.
      obj.position.sub(PIVOT);
      bed.add(obj);
      return;
    }

    bucket(splitBucket(group, body)).add(obj);
  });

  const tub        = buckets['Chassis'];
  const battery     = bucket('Battery');
  const brain       = bucket('Brain');
  const loadcells   = bucket('LoadCells');
  const actBodyGrp  = bucket('ActuatorBody');
  const actRodGrp   = bucket('ActuatorRod');
  const motorLGrp   = bucket('MotorL');
  const motorRGrp   = bucket('MotorR');
  const motors = [motorLGrp, motorRGrp];
  motors.forEach(m => { m.userData.home = m.position.clone(); });

  /* Four wheel pods, cloned from the one shared TrackPod geometry.
     The local geometry already has the axle baked in at local Y≈100
     (real CAD data — the occurrence transform's own Y is 0), so the
     meshes are recentred here, once, by that exact amount: local Y=0
     now coincides with the axle, matching the group's own rotation
     axis, so rocking pivots correctly and the group's Y position
     below is the true, final world height — not stacked on top of
     the 100 that was already in the geometry. */
  const AXLE_LOCAL_Y = 100;
  podTemplate.forEach(m => m.geometry.translate(0, -AXLE_LOCAL_Y, 0));

  const PODS = [];
  [[+1, +185], [+1, -185], [-1, +185], [-1, -185]].forEach(([side, z]) => {
    const g = new THREE.Group();
    podTemplate.forEach(m => g.add(m.clone()));
    if (side < 0) g.scale.x = -1;                       // true mirror, confirmed against the CAD's own mirrored transform
    g.position.set(side * 60.5, 100, z);                 // exact pivot — now the true final world height
    g.userData = { side, z, home: g.position.clone() };
    world.add(g); PODS.push(g);
  });

  /* Tailgate — see the header note: no real "Gate" body exists yet,
     so this stays a placeholder, positioned against the real guide
     rails (GateGuide_L/R sit at world Z ≈ −270). */
  const gate = new THREE.Group();
  const gateMat = new THREE.MeshStandardMaterial({ color: 0xCDD0D4, roughness: .45, metalness: .65 }); // JIREON Silver, matching the guides
  const gateMesh = new THREE.Mesh(new THREE.BoxGeometry(220, 186, 9), gateMat);
  gate.add(gateMesh);
  gate.position.set(...[0 - PIVOT.x, 274 - PIVOT.y, -270 - PIVOT.z]);
  bed.add(gate);
  const gateHome = gate.position.clone();

  /* ============ TILT ACTUATOR ============
     Real, fixed-length parts now (body 184.5 mm, rod 231.1 mm along
     their own local Z) — so unlike the old placeholder cylinders,
     these are positioned and rotated rigidly, never stretched. Each
     mesh is recentred once so aiming math can pivot it cleanly. */
  const ANCHOR = new THREE.Vector3(0, 74, 109);          // exact — body "ActuatorAnchorPin"
  const CLEVIS_LOCAL = new THREE.Vector3(0, 2, 165);     // exact — body "ClevisPin", 165 mm from the pivot

  function prepRigid(group) {
    const mesh = group.children[0];
    mesh.geometry.computeBoundingBox();
    const c = new THREE.Vector3(); mesh.geometry.boundingBox.getCenter(c);
    mesh.geometry.translate(-c.x, -c.y, -c.z);           // own long axis (Z, confirmed from its bounds) now passes through local origin
    return mesh;
  }
  const actBody = prepRigid(actBodyGrp);
  const actRod  = prepRigid(actRodGrp);
  const ZLOCAL = new THREE.Vector3(0, 0, 1);

  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3();
  function aimRigid(group, a, b, frac) {
    _d.subVectors(b, a);
    _m.copy(a).addScaledVector(_d, frac);
    group.position.copy(_m);
    group.quaternion.setFromUnitVectors(ZLOCAL, _d.clone().normalize());
  }

  const XAXIS = new THREE.Vector3(1, 0, 0);

  /* ============ CHOREOGRAPHY ============ */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  const KEY_P = [0, .33, .56, .74, 1];
  const K_RAD = [1450, 1020, 1150, 1150, 2150];
  const K_POL = [74, 87, 84, 84, 61];
  const K_TY  = [205, 95, 165, 165, 195];

  function keyed(arr, p) {
    for (let i = 0; i < KEY_P.length - 1; i++) {
      if (p <= KEY_P[i + 1]) {
        const t = smooth(KEY_P[i], KEY_P[i + 1], p);
        return lerp(arr[i], arr[i + 1], t);
      }
    }
    return arr[arr.length - 1];
  }

  const EXPLODE = [
    [bed,       0,  430,   70],
    [battery,   0,  330,  250],
    [brain,     0,  330, -290],
    [loadcells, 0,  -85,    0],
    [tub,       0, -170,    0]
  ];

  function pose(p) {
    /* --- camera: a continuous ~200° orbit across the whole scroll --- */
    const az = THREE.MathUtils.degToRad(-28 - 200 * p);
    const pol = THREE.MathUtils.degToRad(keyed(K_POL, p));
    const ty = keyed(K_TY, p);
    let r = keyed(K_RAD, p);

    const asp = camera.aspect;
    if (asp < 1.3) r *= Math.pow(1.3 / asp, .9);       // keep it framed on narrow screens

    camera.position.set(
      r * Math.sin(pol) * Math.sin(az),
      r * Math.cos(pol) + ty,
      r * Math.sin(pol) * Math.cos(az)
    );
    camera.lookAt(0, ty, 0);

    /* --- stage 1: pods rock ±12° about their apex axles --- */
    const rockEnv = smooth(.20, .30, p) * (1 - smooth(.50, .58, p));
    PODS.forEach((pod, i) => {
      pod.rotation.x = THREE.MathUtils.degToRad(12 * rockEnv * Math.sin(p * 34 + i * 1.9));
    });

    /* --- stage 2: bed tilts to 43°, tailgate rises --- */
    const tilt = THREE.MathUtils.degToRad(43) * (smooth(.50, .66, p) - smooth(.72, .80, p));
    bed.rotation.x = -tilt;                              // front lifts, load leaves at the rear
    const open = 178 * (smooth(.55, .68, p) - smooth(.72, .79, p));
    gate.position.set(gateHome.x, gateHome.y + open, gateHome.z);

    /* --- stage 3: exploded view --- */
    const ex = smooth(.78, 1, p);

    EXPLODE.forEach(([obj, dx, dy, dz]) => {
      const h = obj === bed ? PIVOT : (obj.userData.home || (obj.userData.home = obj.position.clone()));
      obj.position.set(h.x + dx * ex, h.y + dy * ex, h.z + dz * ex);
    });

    PODS.forEach(pod => {
      const h = pod.userData.home;
      pod.position.set(
        h.x + pod.userData.side * 290 * ex,
        h.y - 95 * ex,
        h.z + Math.sign(pod.userData.z) * 70 * ex
      );
    });

    motors.forEach((m, i) => {
      const h = m.userData.home;
      m.position.set(h.x + (i ? 1 : -1) * 360 * ex, h.y + 60 * ex, h.z);
    });

    /* --- actuator: rigid, genuinely follows the bed as it tilts --- */
    _a.copy(ANCHOR);
    _b.copy(CLEVIS_LOCAL).applyAxisAngle(XAXIS, -tilt).add(PIVOT);
    _a.y += -30 * ex; _b.y += 250 * ex; _b.z += -40 * ex;
    aimRigid(actBodyGrp, _a, _b, .30);
    aimRigid(actRodGrp, _a, _b, .68);
  }

  /* ============ SCROLL DRIVE ============ */
  let target = 0, shown = 0, running = false, needs = true;

  const caps = [...host.querySelectorAll('[data-stage]')];
  const bar = host.querySelector('.m3-rail span');
  let stage = -1;

  function readScroll() {
    const r = host.getBoundingClientRect();
    const span = r.height - window.innerHeight;
    target = span > 0 ? clamp(-r.top / span, 0, 1) : 0;
  }

  function resize() {
    const w = host.clientWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needs = true;
    if (reduce) { pose(0.88); renderer.render(scene, camera); }
  }

  function setStage(p) {
    const s = p < .26 ? 0 : p < .50 ? 1 : p < .74 ? 2 : 3;
    if (s === stage) return;
    stage = s;
    caps.forEach((c, i) => c.classList.toggle('on', i === s));
  }

  function frame() {
    if (!running) return;
    readScroll();
    const d = target - shown;
    if (Math.abs(d) > 0.0004) { shown += d * 0.12; needs = true; }
    else if (shown !== target) { shown = target; needs = true; }

    if (needs) {
      pose(shown);
      renderer.render(scene, camera);
      setStage(shown);
      if (bar) bar.style.width = (shown * 100).toFixed(2) + '%';
      needs = false;
    }
    requestAnimationFrame(frame);
  }

  /* Only run the loop while the section is actually on screen. */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting && !running && !reduce) { running = true; requestAnimationFrame(frame); }
      else if (!e.isIntersecting) running = false;
    });
  }, { rootMargin: '120px' });

  window.addEventListener('resize', resize, { passive: true });
  resize();
  host.classList.remove('m3-loading');

  if (reduce) {
    /* No scroll-linked motion. One static, legible exploded three-quarter
       view, and every caption shown at once. */
    host.classList.add('m3-still');
    pose(0.88);
    renderer.render(scene, camera);
    caps.forEach(c => c.classList.add('on'));
  } else {
    io.observe(host);
    readScroll(); shown = target;
    pose(shown);
    renderer.render(scene, camera);
    setStage(shown);
  }
}
