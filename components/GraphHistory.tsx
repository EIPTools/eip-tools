import { Box, Button, Flex, IconButton, Text, usePrefersReducedMotion } from "@chakra-ui/react";
import { RepeatIcon } from "@chakra-ui/icons";
import { FiPause, FiPlay } from "react-icons/fi";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ForceGraphMethods } from "react-force-graph-3d";
import type { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { PerspectiveCamera, type Object3D } from "three";
import { eipGraphData } from "@/data/eipGraphData";
import dates from "@/data/eip-graph-dates.json";
import { LinkFlashes, PlaybackClock, type PlaybackView, type HistoryLink, type Speed } from "@/utils/graphPlayback";
import { buildHistory, reveal, settleMs } from "@/utils/graphHistory";

export type HistoryScene = {
  nodes: Map<string, Object3D>;
  links: HistoryLink[];
  view: PlaybackView;
};

const stepMs = 45;
const firstHold = 800;
const startTime = (index: number) => index ? firstHold + index * stepMs : 0;

export function GraphHistory({ graphRef, scene, onActive }: {
  graphRef: React.RefObject<Pick<ForceGraphMethods, "camera" | "controls" | "renderer"> | undefined>;
  scene: HistoryScene;
  onActive: (active: boolean) => void;
}) {
  const reduced = usePrefersReducedMotion();
  const groups = useMemo(() => buildHistory(eipGraphData, dates), []);
  const last = groups.length - 1;
  const [mode, setMode] = useState<"full" | "playing" | "paused" | "done">("full");
  const [progress, setProgress] = useState({ index: 0, count: 0 });
  const [speed, setSpeed] = useState<Speed>(1);
  const [flashes] = useState(() => new LinkFlashes());
  const { view } = scene;
  const { orbit } = view;
  const clock = useRef(new PlaybackClock());
  const groupsShown = useRef({ next: 0, count: 0 });
  const lengths = useRef<number[]>([]);

  useLayoutEffect(() => {
    if (mode !== "full" && mode !== "done") return;
    const graph = graphRef.current;
    const camera = graph?.camera();
    if (graph && camera instanceof PerspectiveCamera) {
      view.enterStatic(camera, (graph.controls() as TrackballControls).target);
    }
  }, [graphRef, mode, view]);

  // The graph uses straight cylinders extending along local Z. Keep the same
  // meshes, camera and force coordinates throughout playback.
  function reset(play: boolean) {
    orbit.rebase();
    flashes.clear();
    if (play && (mode === "full" || mode === "done")) {
      lengths.current = scene.links.map(link => link.scale.z);
    }
    scene.nodes.forEach(node => {
      node.visible = !play;
      node.scale.setScalar(1);
      // Three's raycaster also intersects invisible descendants.
      node.children.forEach(child => child.layers.set(play ? 1 : 0));
    });
    scene.links.forEach((link, i) => {
      link.visible = !play;
      link.layers.set(play ? 1 : 0);
      if (!play && mode !== "done") link.scale.z = lengths.current[i];
    });
    groupsShown.current = { next: 0, count: 0 };
    clock.current = new PlaybackClock(play ? speed : 1);
    if (play) clock.current.play(performance.now());
    else setSpeed(1);
    setProgress({ index: 0, count: 0 });
    const graph = graphRef.current;
    const camera = graph?.camera();
    if (play && graph && camera instanceof PerspectiveCamera) {
      view.start(camera, (graph.controls() as TrackballControls).target);
    }
    onActive(play);
    setMode(play ? "playing" : "full");
  }

  function toggle() {
    if (mode === "done") return reset(true);
    if (mode === "playing") {
      clock.current.pause(performance.now());
      setMode("paused");
    } else {
      clock.current.play(performance.now());
      setMode("playing");
    }
  }

  useEffect(() => () => flashes.clear(), [flashes]);

  const orbitEnabled = !reduced && (mode === "playing" || mode === "paused");
  useEffect(() => {
    const graph = graphRef.current;
    if (!orbitEnabled || !graph) return;
    const canvas = graph.renderer().domElement;
    const controls = graph.controls() as TrackballControls;
    const damping = controls.dynamicDampingFactor;
    // Consume each drag delta in one frame, without trackball inertia.
    controls.dynamicDampingFactor = 1;
    const down = (event: PointerEvent) => orbit.hold(event.pointerId);
    const up = (event: PointerEvent) => orbit.release(event.pointerId);
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true };
    canvas.addEventListener("pointerdown", down, options);
    canvas.addEventListener("wheel", orbit.rebase, options);
    canvas.addEventListener("lostpointercapture", up, options);
    window.addEventListener("pointerup", up, options);
    window.addEventListener("pointercancel", up, options);
    return () => {
      listeners.abort();
      controls.dynamicDampingFactor = damping;
      orbit.reset();
    };
  }, [orbitEnabled, graphRef, orbit]);

  useEffect(() => {
    if (reduced) flashes.clear();
    if (mode !== "playing") return;
    orbit.rebase();
    const graph = graphRef.current;
    const controls = graph?.controls() as TrackballControls;
    let frame: number;
    const tick = (now: number) => {
      const cursor = groupsShown.current;
      clock.current.update(now);
      const { elapsed, active } = clock.current;
      if (!reduced && graph && !view.isFocusing(now)) orbit.tick(graph.camera(), controls.target, active);
      // Only touch newly revealed or still animating groups.
      for (let i = cursor.next; i <= last; i++) {
        const age = elapsed - startTime(i);
        if (age < 0) break;
        const group = groups[i];
        const { scale, length } = reveal(age, reduced);
        for (const id of group.nodes) {
          const node = scene.nodes.get(id)!;
          if (!node.visible) {
            cursor.count++;
            node.visible = true;
            node.children.forEach(child => child.layers.set(0));
          }
          node.scale.setScalar(scale);
        }
        for (const index of group.links) {
          const link = scene.links[index];
          if (length > 0) flashes.show(link, active, reduced);
          link.scale.z = lengths.current[index] * length;
        }
        if (length === 1) cursor.next = i + 1;
      }
      const index = Math.min(last, Math.max(0, Math.floor((elapsed - firstHold) / stepMs)));
      const count = cursor.count;
      setProgress(prev => prev.count === count ? prev : { index, count });
      const fading = flashes.update(active);
      if (!fading && elapsed >= startTime(last) + settleMs) {
        setMode("done");
        onActive(false);
      } else {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mode, groups, last, onActive, reduced, scene, flashes, graphRef, orbit, view]);

  if (mode === "full") return (
    <Button size="sm" variant="primary" leftIcon={<FiPlay />} onClick={() => reset(true)}>
      Play animation
    </Button>
  );

  const playing = mode === "playing";
  const done = mode === "done";
  return (
    <Box bg="bg.subtle" border="1px solid" borderColor="border.default" rounded="lg" p={2} w="18rem" minW={0}>
      <Flex align="center" justify="space-between" fontSize="sm" sx={{ fontVariantNumeric: "tabular-nums" }}>
        <Text fontWeight="semibold">{done ? "Complete" : groups[progress.index].date ?? "Date unknown"}</Text>
        <Text color="text.secondary">{progress.count} / {scene.nodes.size}</Text>
      </Flex>
      <Box role="progressbar" aria-label="Proposals shown" aria-valuenow={progress.count}
        aria-valuemax={scene.nodes.size} my={2} h="4px" rounded="full" bg="bg.emphasis" overflow="hidden">
        <Box h="full" bg="primary.400" w={`${100 * progress.count / scene.nodes.size}%`} />
      </Box>
      <Flex gap={1} align="center">
        <Button size="sm" variant="primary" minW="5.5rem" px={2}
          leftIcon={done ? <RepeatIcon /> : playing ? <FiPause /> : <FiPlay />}
          onClick={toggle}>
          {done ? "Replay" : playing ? "Pause" : "Resume"}
        </Button>
        {!done && <IconButton size="sm" aria-label="Replay" title="Replay" icon={<RepeatIcon />}
          onClick={() => reset(true)} />}
        <Button size="sm" ml="auto" px={2} variant="outline" onClick={() => reset(false)}>Full graph</Button>
      </Flex>
      <Flex mt={2} align="center" justify="space-between" role="group" aria-label="Playback speed"
        sx={{ "@media (max-width: 24rem)": { justifyContent: "flex-end", gap: 2 } }}>
        <Text fontSize="sm" color="text.secondary">Speed</Text>
        <Flex gap={1}>
          {([1, 2, 3] as const).map(rate => (
            <Button key={rate} size="sm" minW="2.75rem" aria-pressed={speed === rate}
              variant={speed === rate ? "primary" : "outline"}
              onClick={() => {
                clock.current.setRate(rate, performance.now());
                setSpeed(rate);
              }}>
              {rate}×
            </Button>
          ))}
        </Flex>
      </Flex>
    </Box>
  );
}
