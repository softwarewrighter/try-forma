// anim.html: the rigs moved by kinematics computed in X_eTaL.
//
// - The robot arm plays models/gen/arm_poses.anim.json (joint angles a
//   frame, baked by models/anim/arm_poses.xtl).
// - The goblin plays models/gen/goblin_patrol.anim.json (where it stands,
//   which way it faces and its walk cycle, baked by
//   models/anim/goblin_patrol.xtl) on castle_coast's wall walk; its head
//   (look-at) and right arm (two-bone IK) answer the pointer live, from
//   live/goblin.xtl run by X_eTaL compiled to WebAssembly (live/).
//
// A rig (models/gen/<name>.joints.json) turns each joint's group about the
// joint's axis through its pivot, by its angle minus its rest angle. The
// groups are nested as the joints are, so Three.js composes the forward
// kinematics; the page checks that against the pivots X_eTaL computed for
// the arm (arm_poses.anim.json "check"). window.anim holds the state for
// tools/test-pages.mjs.
import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/loaders/GLTFLoader.js";

const $ = (id) => document.getElementById(id);
const getJSON = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};
const loader = new GLTFLoader();
const loadGLB = (url) => new Promise((ok, fail) => loader.load(url, ok, undefined, fail));
const rad = THREE.MathUtils.degToRad;

// Sculta's glTF is y up and in metres: model (x, y, z) is (x, z, -y) times
// the table's glbScale (0.001 for a model in millimetres).
const toGlb = ([x, y, z], s = 1) => new THREE.Vector3(x * s, z * s, -y * s);
const fromGlb = (v, s = 1) => [v.x / s, -v.z / s, v.y / s];

// A group path ("goblin_rig/spine/neck") among the scene's non-mesh nodes.
function findGroup(scene, path) {
  let node = scene;
  for (const part of path.split("/")) {
    node = node.children.find((c) => c.name === part && !c.isMesh);
    if (!node) return null;
  }
  return node;
}

class Rig {
  constructor(gltf, table) {
    this.scene = gltf.scene;
    this.scale = table.glbScale ?? 1;
    this.names = table.joints.map((j) => j.name);
    this.joints = table.joints.map((j) => ({
      name: j.name,
      rest: j.rest,
      limits: j.limits,
      node: findGroup(gltf.scene, j.group),
      pivot: toGlb(j.pivot, this.scale),
      axis: toGlb(j.axis).normalize(),
    }));
    this.found = this.joints.filter((j) => j.node).length;
  }
  index(name) {
    return this.names.indexOf(name);
  }
  // Angles in degrees, in the table's order.
  pose(angles) {
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    this.joints.forEach((j, i) => {
      if (!j.node) return;
      q.setFromAxisAngle(j.axis, rad(angles[i] - j.rest));
      j.node.quaternion.copy(q);
      j.node.position.copy(j.pivot).sub(p.copy(j.pivot).applyQuaternion(q));
    });
  }
  // Each joint's pivot moved by its parent's transform, in model units, as
  // X_eTaL's k:f_orward gives it (a joint's own turn leaves its pivot).
  pivots() {
    this.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.scene.matrixWorld).invert();
    return this.joints.map((j) => {
      const m = new THREE.Matrix4().multiplyMatrices(inv, j.node.parent.matrixWorld);
      return fromGlb(j.pivot.clone().applyMatrix4(m), this.scale);
    });
  }
}

// Linear between frames f and f + 1 (wrapping), for a track of rows.
function sample(rows, f, from = 0) {
  const n = rows.length;
  const i = ((Math.floor(f) % n) + n) % n;
  const k = (i + 1) % n;
  const t = f - Math.floor(f);
  return rows[i].slice(from).map((a, c) => a + (rows[k][from + c] - a) * t);
}

// A camera turning about a target: drag to turn, wheel to zoom. A press
// that moves less than a few pixels is a click (onClick).
class Orbit {
  constructor(camera, dom, { target, distance, azimuth = 30, elevation = 18, onClick }) {
    Object.assign(this, { camera, target: target.clone(), distance, azimuth, elevation });
    let down = null;
    dom.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY, az: this.azimuth, el: this.elevation, moved: false };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 4) down.moved = true;
      if (down.moved) {
        this.azimuth = down.az - dx * 0.3;
        this.elevation = Math.max(-10, Math.min(85, down.el + dy * 0.3));
      }
    });
    dom.addEventListener("pointerup", (e) => {
      if (down && !down.moved && onClick) onClick(e);
      down = null;
    });
    dom.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.distance = Math.max(0.2, Math.min(400, this.distance * Math.exp(e.deltaY * 0.001)));
    }, { passive: false });
  }
  update() {
    const a = rad(this.azimuth), e = rad(this.elevation);
    const off = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    this.camera.position.copy(this.target).addScaledVector(off, this.distance);
    this.camera.lookAt(this.target);
  }
}

function view(canvas, background) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x6b5f4a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(30, 60, 20);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 2000);
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  };
  return { renderer, scene, camera, fit, render: () => { fit(); renderer.render(scene, camera); } };
}

const state = { arm: null, goblin: null, errors: [] };
window.anim = state;

// --- The robot arm --------------------------------------------------------

async function setupArm() {
  const [gltf, table, track] = await Promise.all([
    loadGLB("files/robot_arm_rig.glb"),
    getJSON("models/gen/robot_arm_rig.joints.json"),
    getJSON("models/gen/arm_poses.anim.json"),
  ]);
  const rig = new Rig(gltf, table);
  const v = view($("arm-view"), 0xe9edf3);
  v.scene.add(gltf.scene);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.45, 48), new THREE.MeshStandardMaterial({ color: 0xc9ced6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.0005;
  v.scene.add(floor);
  const orbit = new Orbit(v.camera, $("arm-view"), { target: new THREE.Vector3(0.06, 0.16, 0), distance: 0.95, azimuth: 35, elevation: 22 });

  // The check: the pose X_eTaL's FK was computed in, against the scene.
  rig.pose(track.angles[track.check.frame]);
  const got = rig.pivots();
  const err = Math.max(...got.flatMap((p, i) => p.map((c, k) => Math.abs(c - track.check.pivots[i][k]))));
  const units = table.units ?? "";
  $("arm-check").textContent = `FK check: Three.js puts the ${got.length} pivots where X_eTaL does, to ${err.toFixed(4)} ${units}`;

  const s = {
    frames: track.frames, fps: track.fps, joints: track.joints, tableJoints: rig.names, found: rig.found,
    columns: track.angles[0].length, time: 0, playing: true, check: { err, units }, frame: 0,
    keyframes: track.frames / (track.check.frame || 1),
  };
  state.arm = s;
  const slider = $("arm-time");
  slider.max = String(track.frames - 1);
  $("arm-play").addEventListener("click", () => {
    s.playing = !s.playing;
    $("arm-play").textContent = s.playing ? "Pause" : "Play";
  });
  slider.addEventListener("input", () => {
    s.playing = false;
    $("arm-play").textContent = "Play";
    s.time = Number(slider.value) / s.fps;
  });
  const per = track.check.frame;
  return (dt) => {
    if (s.playing) s.time = (s.time + dt) % (s.frames / s.fps);
    s.frame = s.time * s.fps;
    rig.pose(sample(track.angles, s.frame));
    if (s.playing) slider.value = String(Math.floor(s.frame));
    const k = Math.floor(s.frame / per);
    $("arm-pose").textContent = `frame ${Math.floor(s.frame)} of ${s.frames}: from keyframe ${k + 1} to ${(k + 1) % (s.frames / per) + 1}`;
    orbit.update();
    v.render();
  };
}

// --- The goblin on the wall walk -------------------------------------------

async function startLive() {
  const mod = await import("./live/try_sculta_live.js");
  await mod.default();
  const t0 = performance.now();
  const hello = mod.start().trim();
  if (hello !== "ready") throw new Error(hello);
  return { ask: mod.ask, startMs: performance.now() - t0 };
}

async function setupGoblin() {
  const [castle, gltf, table, track] = await Promise.all([
    loadGLB("files/castle_coast.glb"),
    loadGLB("files/goblin_rig.glb"),
    getJSON("models/gen/goblin_rig.joints.json"),
    getJSON("models/gen/goblin_patrol.anim.json"),
  ]);
  const rig = new Rig(gltf, table);
  const v = view($("goblin-view"), 0xb9d3ea);
  v.scene.add(castle.scene);
  const body = new THREE.Group();
  body.add(gltf.scene);
  v.scene.add(body);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffc928, emissive: 0x6a4a00 }));
  marker.visible = false;
  v.scene.add(marker);

  const J = (n) => rig.index(n);
  const live = { neck: J("neck"), head: J("head"), shoulder: J("shoulder_r"), elbow: J("elbow_r") };
  const s = {
    frames: track.frames, fps: track.fps, joints: track.joints, tableJoints: rig.names, found: rig.found,
    columns: track.track[0].length, time: 0, playing: true, follow: true, looking: true,
    look: { neck: 0, head: 0 }, reach: { shoulder: 0, elbow: 0, weight: 0, target: null, until: 0 },
    live: "starting", asks: 0, askMs: 0, lastAnswer: "", position: [0, 0, 0], yaw: 0,
    pointer: null, liveJoints: Object.keys(live),
  };
  state.goblin = s;

  let ask = null;
  startLive().then((l) => {
    ask = l.ask;
    // For tools/test-pages.mjs: a line straight to the program.
    s.ask = (line) => l.ask(line).trim();
    s.live = "ready";
    s.startMs = l.startMs;
  }).catch((e) => {
    s.live = "error: " + e.message;
    state.errors.push("live: " + e.message);
  });
  const answer = (line) => {
    const t0 = performance.now();
    const out = ask(line).trim();
    s.askMs += performance.now() - t0;
    s.asks++;
    s.lastAnswer = out;
    const m = out.match(/^(look|reach) (\S+) (\S+)$/);
    if (!m) throw new Error(`live: ${line} -> ${out}`);
    return [Number(m[2]), Number(m[3])];
  };

  // Where the pointer or a click points: the castle under it, else the
  // point on its ray as far away as the goblin.
  const ray = new THREE.Raycaster();
  const pick = (e) => {
    const r = v.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, v.camera);
    const hit = ray.intersectObject(castle.scene, true)[0];
    if (hit) return hit.point.clone();
    return ray.ray.at(v.camera.position.distanceTo(body.position), new THREE.Vector3());
  };
  const canvas = $("goblin-view");
  canvas.addEventListener("pointermove", (e) => { s.pointer = pick(e); });
  canvas.addEventListener("pointerleave", () => { s.pointer = null; });
  const orbit = new Orbit(v.camera, canvas, {
    target: new THREE.Vector3(), distance: 4.2, azimuth: 160, elevation: 16,
    onClick: (e) => {
      const p = pick(e);
      s.reach.target = p;
      s.reach.until = performance.now() + 4000;
      marker.position.copy(p);
      marker.visible = true;
    },
  });

  $("goblin-play").addEventListener("click", () => {
    s.playing = !s.playing;
    $("goblin-play").textContent = s.playing ? "Pause" : "Play";
  });
  $("goblin-follow").addEventListener("change", (e) => { s.follow = e.target.checked; });
  $("goblin-look").addEventListener("change", (e) => { s.looking = e.target.checked; });
  $("goblin-drop").addEventListener("click", () => { s.reach.until = 0; });

  // For tools/test-pages.mjs: look at or reach for a point given in the
  // goblin's own frame, and where a point a joint carries (given at rest) is now, in it.
  s.reachAt = (p) => {
    s.reach.target = body.localToWorld(toGlb(p));
    s.reach.until = performance.now() + 60000;
  };
  s.lookAtLocal = (p) => { s.pointer = body.localToWorld(toGlb(p)); };
  s.carried = (joint, p) => {
    v.scene.updateMatrixWorld(true);
    const node = rig.joints[rig.index(joint)].node;
    return fromGlb(body.worldToLocal(toGlb(p).applyMatrix4(node.matrixWorld)));
  };

  // A world point in the goblin's own frame (model coordinates, metres).
  const local = (p) => fromGlb(body.worldToLocal(p.clone())).map((c) => c.toFixed(3)).join(" ");
  const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-rate * dt));

  return (dt) => {
    if (s.playing) s.time = (s.time + dt) % (s.frames / s.fps);
    const f = s.time * s.fps;
    const row = sample(track.track, f);
    // The yaw unwraps through the loop: take the shorter way between frames.
    const i = Math.floor(f) % s.frames, k = (i + 1) % s.frames;
    let dy = track.track[k][3] - track.track[i][3];
    dy -= 360 * Math.round(dy / 360);
    s.yaw = track.track[i][3] + dy * (f - Math.floor(f));
    s.position = row.slice(0, 3);
    body.position.copy(toGlb(s.position));
    body.rotation.y = rad(s.yaw);
    body.updateMatrixWorld(true);
    const angles = row.slice(4);

    // Live: the head toward the pointer, the right hand toward the click.
    const now = performance.now();
    let neck = 0, head = 0;
    if (ask && s.looking && s.pointer) [neck, head] = answer(`look ${local(s.pointer)}`);
    s.look.neck = ease(s.look.neck, neck, dt, 8);
    s.look.head = ease(s.look.head, head, dt, 8);
    const reaching = ask && s.reach.target && now < s.reach.until;
    if (reaching) [s.reach.shoulder, s.reach.elbow] = answer(`reach ${local(s.reach.target)}`);
    else if (now >= s.reach.until) marker.visible = false;
    s.reach.weight = ease(s.reach.weight, reaching ? 1 : 0, dt, 6);
    angles[live.neck] += s.look.neck;
    angles[live.head] += s.look.head;
    const w = s.reach.weight;
    angles[live.shoulder] += (s.reach.shoulder - angles[live.shoulder]) * w;
    angles[live.elbow] += (s.reach.elbow - angles[live.elbow]) * w;
    s.angles = angles;
    rig.pose(angles);

    if (s.follow) orbit.target.copy(body.position).add(new THREE.Vector3(0, 0.6, 0));
    orbit.update();
    v.render();
    $("goblin-live").textContent = s.live === "ready"
      ? `X_eTaL (WebAssembly): ready in ${s.startMs.toFixed(0)} ms; ${s.asks} answers, ${(s.askMs / Math.max(1, s.asks)).toFixed(2)} ms each`
      : `X_eTaL (WebAssembly): ${s.live}`;
    $("goblin-answer").textContent = s.lastAnswer;
  };
}

// --- Run ------------------------------------------------------------------

const fail = (where) => (e) => {
  state.errors.push(`${where}: ${e.message ?? e}`);
  const p = $("anim-error");
  p.hidden = false;
  p.textContent = state.errors.join("\n");
  return null;
};
state.ready = Promise.all([setupArm().catch(fail("arm")), setupGoblin().catch(fail("goblin"))]).then((steps) => {
  let last = performance.now();
  const frame = (now) => {
    // (The first frame's time can come before the setup's clock reading.)
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    steps.forEach((step, i) => {
      if (!step) return;
      // A step that fails stops (and says why once).
      try { step(dt); } catch (e) { steps[i] = null; fail(i ? "goblin" : "arm")(e); }
    });
    state.frames = (state.frames ?? 0) + 1;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return state.errors.length === 0;
});
