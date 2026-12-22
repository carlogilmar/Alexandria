<script lang="ts">
  // Sprint 86: the Blueprint connection. Same bezier as xyflow's default edge;
  // the label slot also carries the presenter STEP badge. Line style (dashes,
  // arrows, animation) comes in through the edge's style / markers / class,
  // set by toFlowEdge in BlueprintEditor.
  import { BaseEdge, EdgeLabel, getBezierPath, type EdgeProps } from "@xyflow/svelte";

  let {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerStart,
    markerEnd,
    style,
    label,
    data,
    interactionWidth,
  }: EdgeProps = $props();

  let [path, labelX, labelY] = $derived(
    getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }),
  );
  let step = $derived((data?.step as number | null | undefined) ?? null);
  // Presenter step playback: labels live in a separate layer, so they dim here.
  let focus = $derived((data?.focus as "hot" | "dim" | null | undefined) ?? null);
  let onLabelClick = $derived(
    data?.onLabelClick as ((edgeId: string, e: MouseEvent) => void) | undefined,
  );
</script>

<BaseEdge {path} {markerStart} {markerEnd} {style} {interactionWidth} />

{#if label || step}
  <EdgeLabel x={labelX} y={labelY} transparent class="bp-edge-label-host">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span class="bp-edge-label-row" class:bp-label-dim={focus === "dim"} class:bp-label-hot={focus === "hot"} onclick={(e) => onLabelClick?.(id, e)}>
      {#if step}<span class="bp-step-badge">{step}</span>{/if}
      {#if label}<span class="bp-edge-chip">{label}</span>{/if}
    </span>
  </EdgeLabel>
{/if}
