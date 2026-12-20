import test from "node:test";
import assert from "node:assert/strict";
import { buildHistory, creationDate, reveal } from "../utils/graphHistory";
import dates from "../data/eip-graph-dates.json";
import graph from "../data/eip-graph-data.json";
import { Mesh, MeshLambertMaterial, PerspectiveCamera, Vector3 } from "three";
import { PlaybackClock, LinkFlashes, PlaybackOrbit, PlaybackView, setPlaybackView, zoomAroundTarget } from "../utils/graphPlayback";

test("creation dates must be real ISO calendar days", () => {
  assert.equal(creationDate("2024-02-29"), "2024-02-29");
  for (const value of [undefined, "", "2025-02-29", "2020-13-01", "2020-01-01T12:00Z"])
    assert.equal(creationDate(value), undefined);
});

test("groups ties regardless of ID, releases both link directions with the later endpoint, undated last", () => {
  const nodes = ["b", "u", "a", "c"].map(id => ({ id }));
  const links = [
    { source: "b", target: "a" },
    { source: "a", target: "b" },
    { source: "a", target: "c" },
    { source: "u", target: "a" },
  ];
  const history = buildHistory({ nodes, links }, {
    b: "2021-01-01", a: "2020-01-01", c: "2020-01-01",
  });
  assert.deepEqual(history.map(({ date, nodes, links }) => [date, nodes, links]), [
    ["2020-01-01", ["a", "c"], [2]],
    ["2021-01-01", ["b"], [0, 1]],
    [undefined, ["u"], [3]],
  ]);
});

test("pop and line growth settle exactly, reduced motion skips interpolation", () => {
  assert.equal(reveal(-1, true).scale, 0);
  assert.ok(reveal(120, false).scale > 1);
  assert.ok(reveal(120, false).length < 1);
  assert.deepEqual(reveal(0, true), { scale: 1, length: 1 });
  assert.deepEqual(reveal(500, false), { scale: 1, length: 1 });
});

test("bundled history covers the full graph once, including PRs without dates", () => {
  const history = buildHistory(graph, dates);
  assert.equal(history[0].date, "2015-10-27");
  assert.ok(history[0].nodes.includes("eip-1"));
  const seen = new Set<string>();
  const edges = new Set<number>();
  for (const group of history) {
    for (const id of group.nodes) {
      assert.ok(!seen.has(id));
      seen.add(id);
    }
    for (const index of group.links) {
      const { source, target } = graph.links[index];
      assert.ok(seen.has(source) && seen.has(target));
      assert.ok(!edges.has(index));
      edges.add(index);
    }
  }
  assert.equal(seen.size, graph.nodes.length);
  assert.equal(edges.size, graph.links.length);
});

test("rate changes only scale future history time, including changes while paused", () => {
  const clock = new PlaybackClock();
  clock.play(100);
  clock.update(200);
  assert.equal(clock.elapsed, 100);
  clock.setRate(2, 250);
  clock.update(350);
  assert.equal(clock.elapsed, 350);
  clock.pause(375);
  clock.setRate(3, 900);
  clock.update(1200);
  assert.equal(clock.elapsed, 400);
  assert.equal(clock.active, 275);
  clock.play(1400);
  clock.update(1500);
  assert.equal(clock.elapsed, 700);
  assert.equal(clock.active, 375);
});

test("a new line flashes independently of shared materials and fades on active time at 3×", () => {
  const clock = new PlaybackClock();
  clock.setRate(3, 0);
  clock.play(0);
  const flashes = new LinkFlashes();
  const original = new MeshLambertMaterial({ color: 0xffffff, opacity: 0.07, transparent: true });
  const line = new Mesh(undefined, original);
  const sibling = new Mesh(undefined, original);
  line.visible = false;
  flashes.show(line, 0, false);
  assert.equal(line.material.color.getHex(), 0xffff00);
  assert.equal(sibling.material.color.getHex(), 0xffffff);
  clock.pause(180);
  clock.update(2500);
  assert.ok(flashes.update(clock.active));
  assert.equal(line.material.color.getHex(), 0xffff00);
  clock.play(2500);
  clock.update(2760);
  assert.ok(flashes.update(clock.active));
  assert.ok(line.material.color.b > 0 && line.material.color.b < 1);
  assert.ok(line.material.opacity > original.opacity && line.material.opacity < 1);
  flashes.show(line, clock.active, false);
  assert.ok(line.material.color.b > 0, "redraw must not restart the highlight");
  assert.equal(flashes.update(900), false);
  assert.equal(line.material, original);
  assert.ok(line.visible);
  flashes.show(line, 950, false);
  assert.equal(line.material, original);
});

test("final edges delay completion, reset restores materials and reduced motion skips flashes", () => {
  const flashes = new LinkFlashes();
  const original = new MeshLambertMaterial();
  const line = new Mesh(undefined, original);
  line.visible = false;
  flashes.show(line, 47000, false);
  assert.ok(flashes.update(47400));
  flashes.clear();
  assert.equal(line.material, original);
  assert.equal(flashes.update(47401), false);
  line.visible = false;
  flashes.show(line, 0, true);
  assert.ok(line.visible);
  assert.equal(line.material, original);
  assert.equal(flashes.update(0), false);
});

test("anticlockwise graph orbit uses inverse world Y and real frame time at every speed", () => {
  for (const rate of [1, 2, 3] as const) {
    const camera = new PerspectiveCamera();
    const target = new Vector3(3, -2, 8);
    camera.position.copy(target).add(new Vector3(0, 4, 10));
    camera.up.set(1, 2, 0).normalize();
    const up = camera.up.clone();
    const orbit = new PlaybackOrbit();
    const clock = new PlaybackClock(rate);
    clock.play(0);
    for (const time of rate === 1 ? [0, 1000] : [0, 16, 110, 447, 1000]) {
      clock.update(time);
      orbit.tick(camera, target, clock.active);
    }
    const offset = camera.position.clone().sub(target);
    assert.ok(Math.abs(Math.atan2(offset.x, offset.z) + Math.PI / 45) < 1e-10);
    assert.ok(Math.abs(offset.lengthSq() - 116) < 1e-10);
    assert.equal(offset.y, 4);
    assert.ok(camera.up.distanceTo(up.applyAxisAngle(new Vector3(0, 1, 0), -Math.PI / 45)) < 1e-10);
    assert.deepEqual(target.toArray(), [3, -2, 8]);
  }
});

test("orbit waits for the last pointer and resumes from manual view without catching up", () => {
  const orbit = new PlaybackOrbit();
  const camera = new PerspectiveCamera();
  const target = new Vector3();
  orbit.tick(camera, target, 0);
  orbit.hold(1);
  orbit.hold(2);
  target.set(1, 2, 3);
  camera.position.set(6, 8, 3);
  orbit.release(1);
  orbit.tick(camera, target, 500);
  orbit.tick(camera, target, 2500);
  orbit.release(2);
  orbit.tick(camera, target, 5000);
  assert.deepEqual(camera.position.toArray(), [6, 8, 3]);
  orbit.tick(camera, target, 5100);
  assert.ok(Math.abs(camera.position.z - 3 - 5 * Math.sin(Math.PI / 450)) < 1e-10);
  const position = camera.position.clone();
  orbit.rebase();
  orbit.tick(camera, target, 9000);
  assert.deepEqual(camera.position, position);
});

test("play and replay restore the captured camera pose without changing viewport aspect", () => {
  const camera = new PerspectiveCamera(65, 0.6);
  const target = new Vector3(12, -30, 20);
  camera.zoom = 2;
  for (let i = 0; i < 2; i++) {
    setPlaybackView(camera, target);
    assert.deepEqual(target.toArray(), [0, 0, 0]);
    assert.equal(camera.position.distanceTo(target), 3142.0198858903564);
    assert.equal(camera.zoom, 1);
    assert.equal(camera.fov, 50);
    assert.equal(camera.aspect, 0.6);
    const expected = [0.19040686831645573, 0.40088838566151763, -0.08752739352497232, 0.8918366902759421];
    camera.quaternion.toArray().forEach((value, j) => assert.ok(Math.abs(value - expected[j]) < 1e-12));
    camera.position.set(1, 2, 3);
    camera.up.set(0, 1, 0);
    target.set(3, 5, 7);
  }
});

test("untouched playback uses preset, deliberate zoom and pan become the replay origin", () => {
  const view = new PlaybackView();
  const camera = new PerspectiveCamera(50, 1);
  const target = new Vector3();
  camera.position.z = 2000;
  view.enterStatic(camera, target);
  view.start(camera, target);
  assert.equal(camera.position.length(), 3142.0198858903564);

  view.enterStatic(camera, target);
  target.set(35, 18, -77);
  camera.position.set(6, 8, 90);
  camera.up.set(0.6, 0.8, 0);
  camera.lookAt(target);
  zoomAroundTarget(camera, target, 0.5);
  assert.deepEqual(camera.position.toArray(), [20.5, 13, 6.5]);
  const start = camera.clone();
  view.start(camera, target);
  assert.deepEqual(camera.position, start.position);
  assert.deepEqual(target.toArray(), [35, 18, -77]);
  camera.position.set(8, 9, 10);
  camera.up.set(0, 1, 0);
  target.set(0, 0, 0);
  view.start(camera, target);
  assert.deepEqual(camera.position, start.position);
  assert.deepEqual(camera.up, start.up);
  assert.deepEqual(target.toArray(), [35, 18, -77]);
});

test("zoom alone overrides the preset and a searched EIP stays at the center of rotation", () => {
  const view = new PlaybackView();
  const camera = new PerspectiveCamera();
  const target = new Vector3();
  camera.position.z = 2000;
  view.enterStatic(camera, target);
  camera.position.z = 1000;
  view.start(camera, target);
  assert.equal(camera.position.z, 1000);
  view.enterStatic(camera, target);
  const node = new Vector3(-120, 35, 40);
  target.copy(node);
  camera.lookAt(target);
  view.start(camera, target);
  const orbit = new PlaybackOrbit();
  orbit.tick(camera, target, 0);
  orbit.tick(camera, target, 1000);
  assert.deepEqual(target, node);
  camera.updateMatrixWorld();
  const projected = node.clone().project(camera);
  assert.ok(Math.hypot(projected.x, projected.y) < 1e-10);
});

test("starting during search lets the camera finish and replays from the selected proposal", () => {
  const view = new PlaybackView();
  const camera = new PerspectiveCamera();
  const target = new Vector3();
  camera.position.z = 1000;
  view.enterStatic(camera, target);
  const position = new Vector3(15, 30, 230);
  const node = new Vector3(10, 20, 30);
  view.focus(position, node, 2000);
  camera.position.z = 800;
  view.start(camera, target, 500);
  assert.equal(camera.position.z, 800);
  assert.equal(view.isFocusing(1500), true);
  assert.equal(view.isFocusing(2100), false);
  view.start(camera, target, 3000);
  assert.deepEqual(camera.position, position);
  assert.deepEqual(target, node);
});

test("the camera sees a growing yellow link from its first positive length", () => {
  const camera = new PerspectiveCamera();
  const flashes = new LinkFlashes();
  const original = new MeshLambertMaterial();
  const line = new Mesh(undefined, original);
  line.visible = false;
  line.layers.set(1);
  const draw = (age: number) => {
    const { length } = reveal(age, false);
    if (length > 0) flashes.show(line, age, false);
    line.scale.z = length;
    return line.visible && camera.layers.test(line.layers);
  };
  assert.equal(draw(80), false);
  assert.equal(draw(81), true);
  assert.ok(line.scale.z > 0 && line.scale.z < 1);
  assert.equal(line.material.emissive.getHex(), 0xffff00);
  assert.equal(line.material.opacity, 1);
  flashes.clear();
  assert.equal(line.material, original);
});

test("search rebases the orbit even when no frames run during focus", () => {
  for (const frames of [[500, 1500], []]) {
    const view = new PlaybackView();
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    camera.position.z = 100;
    const tick = (now: number) => {
      if (!view.isFocusing(now)) view.orbit.tick(camera, target, now);
    };
    tick(0);
    const position = new Vector3(10, 20, 230);
    const node = new Vector3(10, 20, 30);
    view.focus(position, node, 2100);
    frames.forEach(tick);
    camera.position.copy(position);
    target.copy(node);
    tick(2110);
    assert.deepEqual(camera.position, position);
    tick(3110);
    assert.ok(Math.abs(camera.position.x - (10 - 200 * Math.sin(Math.PI / 45))) < 1e-10);
  }
});
