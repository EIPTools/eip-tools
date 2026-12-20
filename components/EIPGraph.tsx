"use client";

import React, { useState, useCallback, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import ForceGraph3D from "react-force-graph-3d";
import {
  Box,
  Stack,
  Text,
  Heading,
  Flex,
  Circle,
  Card,
  CardBody,
  IconButton,
  HStack,
  InputGroup,
  Input,
  InputRightElement,
  Button,
  List,
  ListItem,
  Spacer,
  Badge,
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@chakra-ui/react";
import { AddIcon, MinusIcon, SearchIcon, RepeatIcon } from "@chakra-ui/icons";
import { ForceGraphMethods } from "react-force-graph-3d";
import SpriteText from "three-spritetext";
import * as THREE from "three";
import { GraphNode } from "@/types";
import { eipGraphData } from "@/data/eipGraphData";
import { EIPStatus, STATUS_COLORS } from "@/utils";
import type { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { PlaybackView, zoomAroundTarget, type HistoryLink } from "@/utils/graphPlayback";
import { GraphHistory, HistoryScene } from "./GraphHistory";
import { inter } from "@/app/fonts";

const linkColor = () => "rgba(255,255,255,0.35)";

const EIPGraph = ({
  isEmbedded = false,
  isPlayer = false,
  height,
  width,
}: {
  isEmbedded?: boolean;
  isPlayer?: boolean;
  height?: number;
  width?: number;
}) => {
  // ForceGraph mutates nodes and resolves link endpoints to node objects.
  // Keep those mutations isolated so other pages can safely use the imported data.
  const graphData = useMemo(
    () => ({
      nodes: eipGraphData.nodes.map((node) => ({ ...node })),
      links: eipGraphData.links.map((link, index) => ({ ...link, index })),
    }),
    []
  );

  const scene = useMemo<HistoryScene>(() => ({ nodes: new Map(), links: [], view: new PlaybackView() }), []);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [highlightNodes, setHighlightNodes] = useState(new Set());

  const [hoverNode, setHoverNode] = useState<GraphNode | null>(null);
  const graphRef = useRef<ForceGraphMethods<GraphNode, any> | undefined>(undefined);
  const [searchInput, setSearchInput] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState<Array<GraphNode>>(
    []
  );
  const [hideSuggestions, setHideSuggestions] = useState(false);
  const [searchSelectedIndex, setSearchSelectedIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchSuggestionsListRef = useRef<HTMLUListElement>(null);

  const [showResetZoom, setShowResetZoom] = useState(false);

  useLayoutEffect(() => {
    const graph = graphRef.current;
    if (isEmbedded || !graph) return;

    // ForceGraph defers its camera and drawing-buffer resize to a timer.
    // Yield the render loop so expensive frames cannot starve that update.
    graph.pauseAnimation();
    const resume = window.setTimeout(() => graph.resumeAnimation(), 1);
    return () => window.clearTimeout(resume);
  }, [height, width, isEmbedded]);

  const handlePlayback = useCallback((playing: boolean) => {
    // ForceGraph applies particle count changes asynchronously. Hide existing
    // particle groups immediately so they cannot trace still-hidden links.
    for (const link of graphData.links) {
      if ("__photonsObj" in link && link.__photonsObj instanceof THREE.Object3D) {
        link.__photonsObj.visible = !playing;
      }
    }
    setActive(playing);
    setSearchSuggestions([]);
    setHideSuggestions(true);
  }, [graphData]);

  const tooltipBg = "bg.subtle";
  const textColor = "text.secondary";
  const subTextColor = "text.tertiary";

  const handleNodeClick = useCallback((node: GraphNode) => {
    // Using dynamic imports to ensure this only runs on client side
    const openLink = () => {
      window.open(`https://eip.tools/eip/${node.eipNo}`, "_blank");
    };

    // Only execute if we're in the browser
    if (typeof window !== "undefined") {
      openLink();
    }
  }, []);

  const getNodeColor = useCallback(
    (node: GraphNode) => {
      if (highlightNodes.has(node)) return "#ff6b6b";

      switch (node.status.toLowerCase()) {
        case "final":
          return STATUS_COLORS.Final;
        case "draft":
          return STATUS_COLORS.Draft;
        case "review":
          return STATUS_COLORS.Review;
        case "last call":
          return STATUS_COLORS["Last Call"];
        case "withdrawn":
          return STATUS_COLORS.Withdrawn;
        case "stagnant":
          return STATUS_COLORS.Stagnant;
        default:
          return STATUS_COLORS.Draft;
      }
    },
    [highlightNodes]
  );

  const statusColors = {
    Final: STATUS_COLORS.Final,
    Draft: STATUS_COLORS.Draft,
    Review: STATUS_COLORS.Review,
    "Last Call": STATUS_COLORS["Last Call"],
    Withdrawn: STATUS_COLORS.Withdrawn,
    Stagnant: STATUS_COLORS.Stagnant,
  };

  const zoomBy = (factor: number) => {
    const graph = graphRef.current;
    if (graph) zoomAroundTarget(graph.camera(), (graph.controls() as TrackballControls).target, factor);
  };

  // ForceGraph replaces link IDs with node objects. Count once before simulation.
  const connections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { source, target } of eipGraphData.links) {
      counts.set(source, (counts.get(source) ?? 0) + 1);
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    return (node: GraphNode) => counts.get(node.id) ?? 0;
  }, []);

  const createNodeObject = useCallback(
    (node: GraphNode) => {
      const group = new THREE.Group();

      // Adjust sizes for embedded view
      const scale = isEmbedded && !isPlayer ? 0.5 : 1; // Scale down nodes when embedded

      // Create sphere with adjusted size
      const geometry = new THREE.SphereGeometry(8 * scale, isPlayer ? 8 : 32, isPlayer ? 6 : 16);
      const material = new THREE.MeshLambertMaterial({
        color: getNodeColor(node),
        transparent: true,
        opacity: 0.9,
      });
      const sphere = new THREE.Mesh(geometry, material);
      group.add(sphere);

      // Create text sprite with adjusted size
      const sprite = new SpriteText(`${node.eipNo}`);
      sprite.color = "white";
      const textSize = Math.min(10 + connections(node) * 0.5, 30) * scale;
      sprite.textHeight = textSize;
      sprite.fontWeight = "bold";
      sprite.fontFace = inter.style.fontFamily;
      sprite.renderOrder = 1;
      sprite.material.depthTest = false;
      sprite.material.depthWrite = false;
      sprite.position.set(0, 0, 0);
      group.add(sprite);

      if (!isEmbedded) scene.nodes.set(node.id, group);
      return group;
    },
    [getNodeColor, connections, isEmbedded, isPlayer, scene]
  );

  const filterSuggestions = (query: string): GraphNode[] => {
    if (!query) return [];

    const lowerQuery = query.toLowerCase();
    let results = graphData.nodes.filter(
      (node) =>
        (!active || scene.nodes.get(node.id)?.visible) &&
        (node.eipNo.toString().includes(lowerQuery) ||
          node.title.toLowerCase().includes(lowerQuery))
    );

    // Prioritize exact number matches
    results.sort((a, b) => {
      if (a.eipNo.toString() === query) return -1;
      if (b.eipNo.toString() === query) return 1;
      return 0;
    });

    return results.slice(0, 10); // Limit to 10 suggestions
  };

  const selectSuggestion = (index: number) => {
    const node = searchSuggestions[index] ?? searchSuggestions[0];
    if (!node) return;
    focusNode(node);
    setSearchInput("");
    setSearchSuggestions([]);
    setHideSuggestions(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      setSearchSelectedIndex((prevIndex) => {
        const newIndex = (prevIndex + 1) % searchSuggestions.length;
        scrollToItem(newIndex);
        return newIndex;
      });
    } else if (e.key === "ArrowUp") {
      setSearchSelectedIndex((prevIndex) => {
        const newIndex =
          prevIndex === 0 ? searchSuggestions.length - 1 : prevIndex - 1;
        scrollToItem(newIndex);
        return newIndex;
      });
    } else if (e.key === "Enter") {
      selectSuggestion(searchSelectedIndex);
    }
  };

  const scrollToItem = (index: number) => {
    if (searchSuggestionsListRef.current) {
      const item = searchSuggestionsListRef.current.children[
        index
      ] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
  };

  const focusNode = useCallback((node: GraphNode) => {
    if (!graphRef.current) return;

    const _node = node as unknown as { x: number; y: number; z: number };

    const duration = 2000;
    const position = new THREE.Vector3(_node.x * 1.5, _node.y * 1.5, _node.z + 200);
    const target = new THREE.Vector3(_node.x, _node.y, _node.z);
    setShowResetZoom(true);
    graphRef.current.cameraPosition(position, target, duration);
    scene.view.focus(position, target, performance.now() + duration);
  }, [scene]);

  useEffect(() => {
    setSearchSelectedIndex(-1); // Reset selected index when search suggestions change
  }, [searchSuggestions]);

  const searchOuterRadius = "12px";
  const searchInset = "4px";
  const searchInnerRadius = `calc(${searchOuterRadius} - ${searchInset})`;

  const compact = !isEmbedded && ((width ?? 0) < 640 || (height ?? 0) < 360);
  const showNavInfo = !isPlayer && (isEmbedded || (!compact && (width ?? 0) >= 1100));
  const zoomVariant = isEmbedded ? "secondary" : "dark";
  const resetZoom = () => {
    setShowResetZoom(false);
    graphRef.current?.zoomToFit(1000);
  };
  const legend = (
    <Box display="grid" gridTemplateColumns={compact ? "repeat(2, auto)" : "auto"} gap={1} columnGap={3}>
      {Object.entries(statusColors).map(([status, color]) => (
        <Flex key={status} align="center" gap={2}>
          <Circle size="12px" bg={color} />
          <Text fontSize="xs" fontWeight="bold">{status}</Text>
        </Flex>
      ))}
    </Box>
  );

  return (
    <Box
      position="relative"
      h="100%"
      // Disposing node drag controls resets the canvas to touch-action: auto.
      // Keep trackball gestures on the canvas while node dragging is disabled.
      sx={active ? { "& canvas": { touchAction: "none !important" } } : undefined}
    >
      {!isEmbedded && (
        <Box position="absolute" top={compact ? 2 : 4} right={compact ? 2 : 4} zIndex={12}>
          {compact ? (
            <Popover placement="bottom-end" isLazy>
              <PopoverTrigger>
                <Button size="sm" h="40px" variant="outline" bg={tooltipBg}>Status</Button>
              </PopoverTrigger>
              <PopoverContent w="fit-content" p={3} bg={tooltipBg}>
                {legend}
              </PopoverContent>
            </Popover>
          ) : (
            <Card size="sm" bg={tooltipBg} boxShadow="md">
              <CardBody>
                <Text fontWeight="semibold" mb={2} fontSize="sm">Status</Text>
                {legend}
              </CardBody>
            </Card>
          )}
        </Box>
      )}

      {/* Search Box */}
      <Box position="absolute" top={compact ? 2 : 4} left={compact ? 2 : 4} zIndex={11} ref={searchRef}>
        <InputGroup
          w={{ base: isEmbedded ? "18rem" : "24rem", md: "24rem" }}
          maxW={compact ? "calc(100vw - 6rem)" : "calc(100vw - 2rem)"}
        >
          <Input
            borderRadius={searchOuterRadius}
            aria-label="Search EIP/ERC number or title"
            placeholder={compact ? "Search EIP/ERC" : "Search EIP/ERC number or title"}
            bg="bg.subtle"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setSearchSuggestions(filterSuggestions(e.target.value));
              setHideSuggestions(false);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              setSearchSuggestions(filterSuggestions(searchInput));
              setHideSuggestions(false);
            }}
          />
          <InputRightElement
            h="100%"
            w="4rem"
            justifyContent="flex-end"
            pr={searchInset}
          >
            <Button
              h="2rem"
              w="3.5rem"
              minW="3.5rem"
              p={0}
              size="sm"
              variant="primary"
              borderRadius={searchInnerRadius}
              aria-label="Search graph"
              onClick={() => selectSuggestion(searchSelectedIndex)}
            >
              <SearchIcon />
            </Button>
          </InputRightElement>
        </InputGroup>

        {searchSuggestions.length > 0 && !hideSuggestions && (
          <List
            mt={2}
            border="1px solid"
            borderColor="border.default"
            borderRadius="lg"
            bg="bg.subtle"
            zIndex={9999}
            position="absolute"
            width="100%"
            maxHeight={isEmbedded ? "min(20rem, calc(100vh - 4.5rem))" : `min(20rem, ${(height ?? 0) - 72}px)`}
            overscrollBehavior="contain"
            overflowY="auto"
            sx={{
              "::-webkit-scrollbar": {
                h: "12px",
              },
              "::-webkit-scrollbar-track ": {
                bg: "bg.muted",
                rounded: "md",
              },
              "::-webkit-scrollbar-thumb": {
                bg: "border.strong",
                rounded: "md",
              },
            }}
            display={hideSuggestions ? "none" : "block"}
          >
            {searchSuggestions.map((node, index) => (
              <ListItem
                key={index}
                px={4}
                py={3}
                _hover={{ bg: "bg.emphasis" }}
                bg={searchSelectedIndex === index ? "bg.muted" : "transparent"}
                cursor="pointer"
                borderBottom="1px solid"
                borderColor="border.subtle"
                _last={{ borderBottom: 0 }}
                onClick={() => selectSuggestion(index)}
              >
                <HStack>
                  <Text>
                    {node.isERC ? "ERC" : "EIP"}-{node.eipNo}: {node.title}
                  </Text>
                  <Spacer />
                  {node.status && (
                    <Badge
                      px={2.5}
                      py={1}
                      bg={EIPStatus[node.status]?.bg ?? "cyan.500"}
                      color="white"
                      fontWeight={700}
                      rounded="md"
                    >
                      {EIPStatus[node.status]?.prefix} {node.status}
                    </Badge>
                  )}
                </HStack>
              </ListItem>
            ))}
          </List>
        )}
      </Box>

      {/* Hover Tooltip */}
      {hoverNode && (
        <Card
          position="absolute"
          top={4}
          left={4}
          zIndex={10}
          maxW="md"
          bg={tooltipBg}
          boxShadow="md"
        >
          <CardBody>
            <Heading size="md">
              {hoverNode.isERC ? "ERC" : "EIP"}-{hoverNode.eipNo}
            </Heading>
            <Text color={textColor} fontSize="sm" mt={1}>
              {hoverNode.title}
            </Text>
            <Text color={subTextColor} fontSize="xs" mt={1}>
              {hoverNode.type}{" "}
              {hoverNode.category ? `• ${hoverNode.category}` : ""} •{" "}
              {hoverNode.status}
            </Text>
          </CardBody>
        </Card>
      )}

      <Flex
        position="absolute"
        bottom={compact ? 2 : showNavInfo && !isEmbedded ? 6 : 4}
        mb={isEmbedded ? 0 : "env(safe-area-inset-bottom)"}
        right={compact ? 2 : 4}
        maxW="calc(100% - 1rem)"
        zIndex={10}
        align="end"
        gap={2}
      >
        {!isEmbedded && ready && <GraphHistory graphRef={graphRef} scene={scene} onActive={handlePlayback} />}
        <Stack spacing={2} direction={isPlayer ? "row" : "column"}>
          {!showResetZoom && (
            <>
              <IconButton aria-label="Zoom in" icon={<AddIcon />} onClick={() => zoomBy(0.5)} size="sm" variant={zoomVariant} />
              <IconButton aria-label="Zoom out" icon={<MinusIcon />} onClick={() => zoomBy(2)} size="sm" variant={zoomVariant} />
            </>
          )}
          {compact ? (
            <IconButton aria-label="Reset" title="Reset zoom" icon={<RepeatIcon />} size="sm" variant="dark" onClick={resetZoom} />
          ) : (
            <Button
              leftIcon={<RepeatIcon />}
              onClick={resetZoom}
              size={isEmbedded && !showResetZoom ? "xs" : "sm"}
              variant={zoomVariant}
            >
              Reset
            </Button>
          )}
        </Stack>
      </Flex>

      <ForceGraph3D
        ref={graphRef}
        backgroundColor="#0A0A0B"
        graphData={graphData}
        nodeId="id"
        nodeLabel={(node) =>
          `${node.isERC ? "ERC" : "EIP"}-${node.eipNo}: ${node.title}`
        }
        nodeThreeObject={createNodeObject}
        linkColor={linkColor}
        // Keep the current material when ForceGraph refreshes particles.
        linkMaterial={isEmbedded ? undefined : link => scene.links[link.index]?.material ?? null}
        showNavInfo={showNavInfo}
        // A new width accessor would recreate every link mesh on replay.
        linkWidth={isPlayer ? 0 : 1}
        onNodeClick={handleNodeClick}
        linkPositionUpdate={isEmbedded ? undefined : (object, _, link) => {
          if ("index" in link && typeof link.index === "number") scene.links[link.index] = object as HistoryLink;
          return active;
        }}
        enableNodeDrag={!active}
        linkDirectionalParticles={isPlayer || active ? 0 : 2}
        linkDirectionalParticleWidth={2}
        height={height}
        width={width}
        // Use d3 force simulation engine
        forceEngine="d3"
        // Controls how quickly node velocities decay (0-1)
        d3VelocityDecay={0.3}
        // Controls how quickly the simulation stabilizes (0-1)
        d3AlphaDecay={0.02}
        // Quality of node geometries (higher is better but slower)
        nodeResolution={32}
        // Initial simulation iterations before rendering
        warmupTicks={isPlayer ? 30 : 100}
        // Maximum simulation iterations after user interaction
        cooldownTicks={active ? 0 : 1000}
        onEngineStop={() => { if (!isEmbedded && !ready) setReady(true); }}
        onEngineTick={() => {
          if (!graphRef.current) return;
          const fg = graphRef.current;
          if (!isEmbedded && !ready) setReady(true);

          // Set repulsive force between nodes
          fg.d3Force("charge")?.strength(-150);
          // Set minimum distance between nodes to prevent overlap
          fg.d3Force("collision")?.distance(10);
          // Dynamically adjust link distances based on node connections
          fg.d3Force("link")?.distance((link: any) => {
            return 10 + Math.max(connections(link.source), connections(link.target)) * 2;
          });
        }}
      />
    </Box>
  );
};

export default EIPGraph;
