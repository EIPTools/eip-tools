import { Vector3, type Camera, type PerspectiveCamera, Color, MathUtils, type BufferGeometry, type Mesh, type MeshLambertMaterial } from "three";

export type Speed = 1 | 2 | 3;
export type HistoryLink = Mesh<BufferGeometry, MeshLambertMaterial>;

export class PlaybackClock {
  elapsed = 0;
  active = 0;
  private previous?: number;

  constructor(public rate: Speed = 1) {}

  play(now: number) {
    this.previous = now;
  }

  update(now: number) {
    // An event can run after the timestamp of the next animation frame.
    if (this.previous === undefined || now <= this.previous) return;
    const delta = now - this.previous;
    this.previous = now;
    this.active += delta;
    this.elapsed += delta * this.rate;
  }

  pause(now: number) {
    this.update(now);
    this.previous = undefined;
  }

  setRate(rate: Speed, now: number) {
    this.update(now);
    this.rate = rate;
  }
}

const yellow = new Color(0xffff00);
const holdMs = 220;
const fadeMs = 500;

type Flash = {
  start: number;
  original: MeshLambertMaterial;
  material: MeshLambertMaterial;
  lines: HistoryLink[];
};

export class LinkFlashes {
  private pending = new Set<Flash>();
  private latest?: Flash;

  show(line: HistoryLink, now: number, reduced: boolean) {
    if (line.visible) return;
    line.visible = true;
    line.layers.set(0);
    if (reduced) return;

    // ForceGraph shares materials. Share a temporary clone only among lines
    // appearing in this frame with the same original material.
    const original = line.material;
    if (this.latest?.start !== now || this.latest.original !== original) {
      const material = original.clone();
      material.color.copy(yellow);
      material.emissive.copy(yellow);
      material.opacity = 1;
      this.latest = { start: now, original, material, lines: [] };
      this.pending.add(this.latest);
    }
    this.latest.lines.push(line);
    line.material = this.latest.material;
  }

  update(now: number) {
    for (const flash of this.pending) {
      const { start, original, material, lines } = flash;
      const age = now - start;
      if (age < holdMs) continue;
      if (age >= holdMs + fadeMs) {
        for (const line of lines) line.material = original;
        material.dispose();
        this.pending.delete(flash);
        if (this.latest === flash) this.latest = undefined;
        continue;
      }
      const t = MathUtils.smoothstep(age, holdMs, holdMs + fadeMs);
      material.color.lerpColors(yellow, original.color, t);
      material.emissive.lerpColors(yellow, original.emissive, t);
      material.opacity = MathUtils.lerp(1, original.opacity, t);
    }
    return this.pending.size > 0;
  }

  clear() {
    this.update(Infinity);
  }
}

// Position, target and up reproduce the captured quaternion. ForceGraph
// owns the aspect ratio so the same view adapts to the current canvas.
export function setPlaybackView(camera: PerspectiveCamera, target: Vector3) {
  target.set(0, 0, 0);
  camera.position.set(2141.9850493050294, -1287.60318495204, 1904.2759910227144);
  camera.up.set(0.3870418647824899, 0.8574616772165099, 0.3390546666995421);
  camera.zoom = 1;
  camera.fov = 50;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

export function zoomAroundTarget(camera: Camera, target: Vector3, factor: number) {
  camera.position.sub(target).multiplyScalar(factor).add(target);
}

function captureView(camera: PerspectiveCamera, target: Vector3) {
  return {
    position: camera.position.clone(),
    up: camera.up.clone(),
    target: target.clone(),
    zoom: camera.zoom,
    fov: camera.fov,
  };
}

export class PlaybackView {
  readonly orbit = new PlaybackOrbit();
  private baseline?: ReturnType<typeof captureView>;
  private startingView?: ReturnType<typeof captureView>;

  private destination?: { position: Vector3; target: Vector3; until: number };

  focus(position: Vector3, target: Vector3, until: number) {
    this.orbit.rebase();
    this.destination = { position, target, until };
  }

  isFocusing(now: number) {
    return !!this.destination && now < this.destination.until;
  }

  // Compare only static views. Automatic orbit must never count as user input.
  enterStatic(camera: PerspectiveCamera, target: Vector3) {
    this.baseline = captureView(camera, target);
  }

  start(camera: PerspectiveCamera, target: Vector3, now = performance.now()) {
    const base = this.baseline;
    this.baseline = undefined;
    // A search tween can still be moving when Play is pressed. Leave it
    // running, but save its destination instead of an intermediate frame.
    if (this.destination && this.isFocusing(now)) {
      const { position, target: center } = this.destination;
      this.startingView = { ...captureView(camera, center), position: position.clone() };
      return;
    }
    if (base && (!base.position.equals(camera.position) || !base.target.equals(target) ||
        !base.up.equals(camera.up) || base.zoom !== camera.zoom || base.fov !== camera.fov)) {
      this.startingView = captureView(camera, target);
      return;
    }

    const saved = this.startingView;
    if (!saved) return setPlaybackView(camera, target);
    camera.position.copy(saved.position);
    camera.up.copy(saved.up);
    target.copy(saved.target);
    camera.zoom = saved.zoom;
    camera.fov = saved.fov;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }
}

const worldY = new Vector3(0, 1, 0);

export class PlaybackOrbit {
  private pointers = new Set<number>();
  private previous?: number;

  reset() {
    this.pointers.clear();
    this.rebase();
  }

  hold(id: number) {
    this.pointers.add(id);
    this.rebase();
  }

  release(id: number) {
    if (this.pointers.delete(id)) this.rebase();
  }

  rebase = () => {
    this.previous = undefined;
  };

  tick(camera: Camera, target: Vector3, active: number) {
    if (this.pointers.size) return;
    const previous = this.previous;
    this.previous = active;
    if (previous === undefined || active <= previous) return;

    // Inverse camera orbit makes the graph turn anticlockwise from +Y.
    // Rotate the trackball's up vector too, preserving manual tilt and roll.
    const angle = MathUtils.degToRad(-4) * (active - previous) / 1000;
    camera.position.sub(target).applyAxisAngle(worldY, angle).add(target);
    camera.up.applyAxisAngle(worldY, angle);
    camera.lookAt(target);
  }
}
