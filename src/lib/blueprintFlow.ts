// The Blueprint canvas mapping: a stored node / edge row → an xyflow element.
// Shared by BlueprintEditor and the read-only canvas in split view
// (BlueprintReadonlyCanvas, Sprint 86), so both draw a blueprint the same way.
// Anything interactive comes in through `FlowCallbacks` (the read-only canvas
// passes no-ops). Keep the functions here stable: the editor's identity caches
// compare the results with sameNode / sameEdge — a new data field must be
// compared there too, or refs go stale.
import { MarkerType, type Edge, type EdgeTypes, type Node, type NodeTypes } from "@xyflow/svelte";
import type { BlueprintEdge, BlueprintNode } from "$lib/ipc";
import { shapeDef } from "$lib/blueprintElements";
import { cardAccent, darkCardFill, isDarkCard } from "$lib/cardColors";
import BlueprintCardNode from "$lib/components/BlueprintCardNode.svelte";
import BlueprintFrameNode from "$lib/components/BlueprintFrameNode.svelte";
import BlueprintShapeNode from "$lib/components/BlueprintShapeNode.svelte";
import BlueprintIconNode from "$lib/components/BlueprintIconNode.svelte";
import BlueprintLinkedNode from "$lib/components/BlueprintLinkedNode.svelte";
import BlueprintEdgeLine from "$lib/components/BlueprintEdgeLine.svelte";
import MapTextNode from "$lib/components/MapTextNode.svelte";
import MapCommentNode from "$lib/components/MapCommentNode.svelte";
import MapTitleNode from "$lib/components/MapTitleNode.svelte";

export type FlowCallbacks = {
  commitNodeContent: (nodeId: number, content: string) => unknown;
  persistResize: (nodeId: number, width: number, height: number) => unknown;
  onPickIcon: (nodeId: number, anchor: DOMRect) => void;
  onEdgeLabelClick: (edgeId: string, e: MouseEvent) => void;
};

export function toFlowNode(n: BlueprintNode, cb: FlowCallbacks): Node {
  // Sprint 86 card variants: same row kind ('card'), drawn by their own node
  // component. Order matters: a shape, then an icon node, then a link.
  if (n.kind === "card" && n.shape) {
    const def = shapeDef(n.shape);
    return {
      id: String(n.id),
      type: "bpShape",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      width: n.width ?? def.w,
      height: n.height ?? def.h,
      data: { nodeId: n.id, title: n.title, color: n.color, shape: n.shape },
    };
  }
  if (n.kind === "card" && n.icon !== null && n.icon !== undefined) {
    return {
      id: String(n.id),
      type: "bpIcon",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      width: n.width ?? 128,
      data: {
        nodeId: n.id,
        title: n.title,
        icon: n.icon,
        color: n.color,
        onPickIcon: cb.onPickIcon,
      },
    };
  }
  if (n.kind === "card" && n.refKind && n.refId !== null) {
    return {
      id: String(n.id),
      type: "bpLinked",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      width: n.width ?? 240,
      data: { nodeId: n.id, title: n.title, refKind: n.refKind, refId: n.refId },
    };
  }
  if (n.kind === "card") {
    return {
      id: String(n.id),
      type: "bpCard",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      width: n.width ?? 240,
      // No default height: the card auto-sizes to its text. A persisted
      // height (after a manual NodeResizer drag) still wins.
      height: n.height ?? undefined,
      data: {
        nodeId: n.id,
        title: n.title,
        description: n.description,
        color: n.color,
        imageUrl: n.imageUrl,
      },
    };
  }
  if (n.kind === "text") {
    return {
      id: String(n.id),
      type: "textNote",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      width: n.width ?? 220,
      height: n.height ?? 90,
      data: {
        mapNodeId: n.id,
        content: n.content ?? "",
        onCommitContent: cb.commitNodeContent,
        onResizeEnd: cb.persistResize,
      },
    };
  }
  if (n.kind === "comment") {
    return {
      id: String(n.id),
      type: "comment",
      zIndex: 1,
      position: { x: n.x, y: n.y },
      data: {
        mapNodeId: n.id,
        content: n.content ?? "",
        onCommitContent: cb.commitNodeContent,
      },
    };
  }
  if (n.kind === "frame") {
    // zIndex 0 keeps frames BEHIND every other node (which are zIndex 1),
    // regardless of creation order, so a frame added later doesn't cover
    // existing cards.
    return {
      id: String(n.id),
      type: "bpFrame",
      zIndex: 0,
      position: { x: n.x, y: n.y },
      width: n.width ?? 420,
      height: n.height ?? 300,
      data: {
        nodeId: n.id,
        content: n.content ?? "",
        color: n.color,
        onCommitContent: cb.commitNodeContent,
        onResizeEnd: cb.persistResize,
      },
    };
  }
  return {
    id: String(n.id),
    type: "title",
    zIndex: 1,
    position: { x: n.x, y: n.y },
    data: {
      mapNodeId: n.id,
      content: n.content ?? "",
      onCommitContent: cb.commitNodeContent,
    },
  };
}

// Connection line styles (Sprint 86). null = the original marching dashes
// with no arrow heads (the motion already conveys direction); the others
// are static lines with closed arrows.
const ARROW = { type: MarkerType.ArrowClosed, width: 16, height: 16 };
export function toFlowEdge(
  e: BlueprintEdge,
  focus: "hot" | "dim" | null,
  cb: FlowCallbacks,
): Edge {
  const st = e.style;
  return {
    id: String(e.id),
    type: "bpEdge",
    source: String(e.sourceId),
    target: String(e.targetId),
    sourceHandle: e.sourceHandle ?? undefined,
    targetHandle: e.targetHandle ?? undefined,
    label: e.label ?? undefined,
    animated: !st,
    style: !st
      ? "stroke-dasharray: 6 4;"
      : st === "dotted"
        ? "stroke-dasharray: 1.5 5; stroke-linecap: round; stroke-width: 2;"
        : undefined,
    markerEnd: st && st !== "plain" ? ARROW : undefined,
    markerStart: st === "both" ? ARROW : undefined,
    class: focus ? `bp-step-${focus}` : undefined,
    data: { step: e.step, focus, onLabelClick: cb.onEdgeLabelClick },
  };
}

export const blueprintNodeTypes: NodeTypes = {
  bpCard: BlueprintCardNode as unknown as NodeTypes[string],
  bpFrame: BlueprintFrameNode as unknown as NodeTypes[string],
  textNote: MapTextNode as unknown as NodeTypes[string],
  comment: MapCommentNode as unknown as NodeTypes[string],
  title: MapTitleNode as unknown as NodeTypes[string],
  bpShape: BlueprintShapeNode as unknown as NodeTypes[string],
  bpIcon: BlueprintIconNode as unknown as NodeTypes[string],
  bpLinked: BlueprintLinkedNode as unknown as NodeTypes[string],
};
export const blueprintEdgeTypes: EdgeTypes = {
  bpEdge: BlueprintEdgeLine as unknown as EdgeTypes[string],
};

export function sameNode(a: Node, b: Node): boolean {
  if (a.id !== b.id) return false;
  if (a.type !== b.type) return false;
  if (a.position.x !== b.position.x || a.position.y !== b.position.y) return false;
  if (a.width !== b.width || a.height !== b.height) return false;
  const ad = a.data as Record<string, unknown>;
  const bd = b.data as Record<string, unknown>;
  if (ad.content !== bd.content) return false;
  if (ad.title !== bd.title) return false;
  if (ad.description !== bd.description) return false;
  if (ad.color !== bd.color) return false;
  if (ad.imageUrl !== bd.imageUrl) return false;
  if (ad.shape !== bd.shape) return false;
  if (ad.icon !== bd.icon) return false;
  if (ad.refKind !== bd.refKind || ad.refId !== bd.refId) return false;
  if (a.class !== b.class) return false;
  return true;
}
export function sameEdge(a: Edge, b: Edge): boolean {
  return (
    a.id === b.id &&
    a.source === b.source &&
    a.target === b.target &&
    a.sourceHandle === b.sourceHandle &&
    a.targetHandle === b.targetHandle &&
    a.label === b.label &&
    a.style === b.style &&
    a.animated === b.animated &&
    a.class === b.class &&
    (a.markerEnd === undefined) === (b.markerEnd === undefined) &&
    (a.markerStart === undefined) === (b.markerStart === undefined) &&
    (a.data as { step?: unknown })?.step === (b.data as { step?: unknown })?.step
  );
}

// Minimap (Sprint 86): elements in their own colours so areas are easy to spot;
// frames as outlines. Shared by the editor and the split-view canvas.
export function miniNodeColor(n: Node, dark: boolean): string {
  const d = n.data as { color?: string | null };
  if (n.type === "bpFrame") return "transparent";
  if (n.type === "textNote" || n.type === "comment" || n.type === "title") return "rgba(148,163,184,0.55)";
  if (n.type === "bpLinked") return "#94a3b8";
  if (isDarkCard(d.color)) return darkCardFill(d.color) ?? "#334155";
  return cardAccent(d.color ?? null) ?? (dark ? "#52525b" : "#cbd5e1");
}
export function miniNodeStroke(n: Node): string {
  return n.type === "bpFrame" ? "#94a3b8" : "transparent";
}
