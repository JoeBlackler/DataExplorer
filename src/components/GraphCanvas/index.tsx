import { useEffect, useRef, useCallback, useState } from 'react';
import cytoscape, { type Core, type NodeSingular } from 'cytoscape';
// @ts-expect-error — no types for cose-bilkent
import coseBilkent from 'cytoscape-cose-bilkent';
import type { GraphData, GraphEdge } from '../../lib/types';
import './GraphCanvas.css';

cytoscape.use(coseBilkent);

// Colour palette keyed by identifier type name
const TYPE_COLOURS: Record<string, string> = {
  MSISDN: '#6366f1',
  IMEI: '#f59e0b',
  IMSI: '#10b981',
  IMEI_SV: '#f59e0b',
  'IP Address': '#06b6d4',
  'Email Address': '#ec4899',
  ICCID: '#8b5cf6',
  Default: '#94a3b8',
};

function nodeColour(typeName?: string): string {
  if (!typeName) return TYPE_COLOURS.Default;
  for (const key of Object.keys(TYPE_COLOURS)) {
    if (typeName.toUpperCase().includes(key.toUpperCase())) return TYPE_COLOURS[key as keyof typeof TYPE_COLOURS];
  }
  return TYPE_COLOURS.Default;
}

interface Props {
  graph: GraphData;
  onEdgeClick: (edge: GraphEdge) => void;
  onNodeClick: (nodeId: string) => void;
  highlightNodeId?: string | null;
}

const MAX_NODES_WITHOUT_WARN = 500;

export default function GraphCanvas({
  graph,
  onEdgeClick,
  onNodeClick,
  highlightNodeId,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const rafRef = useRef<number>(0);
  const [rendering, setRendering] = useState(false);

  const maxEdgeCount = Math.max(...graph.edges.map((e) => e.callCount), 1);
  const maxNodeCount = Math.max(...graph.nodes.map((n) => n.eventCount), 1);

  // Build Cytoscape elements from graph data
  const buildElements = useCallback(() => {
    const elements: cytoscape.ElementDefinition[] = [];

    for (const node of graph.nodes) {
      const size = 24 + (node.eventCount / maxNodeCount) * 48;
      elements.push({
        data: {
          id: node.id,
          label: node.label,
          typeName: node.typeName,
          eventCount: node.eventCount,
          size,
          colour: nodeColour(node.typeName),
        },
      });
    }

    for (const edge of graph.edges) {
      const width = 1 + (edge.callCount / maxEdgeCount) * 8;
      elements.push({
        data: {
          id: edge.id,
          source: edge.sourceId,
          target: edge.targetId,
          callCount: edge.callCount,
          label: String(edge.callCount),
          width,
          edgeData: edge,
        },
      });
    }

    return elements;
  }, [graph, maxEdgeCount, maxNodeCount]);

  useEffect(() => {
    // Cancel any pending frame from a previous render
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    if (cyRef.current) {
      cyRef.current.destroy();
      cyRef.current = null;
    }

    if (graph.nodes.length === 0) return;

    setRendering(true);

    rafRef.current = requestAnimationFrame(() => {
      if (!containerRef.current) { setRendering(false); return; }

      const tooLarge = graph.nodes.length > MAX_NODES_WITHOUT_WARN;

      const cy = cytoscape({
        container: containerRef.current,
        elements: buildElements(),
        style: [
          {
            selector: 'node',
            style: {
              'background-color': 'data(colour)',
              width: 'data(size)',
              height: 'data(size)',
              label: 'data(label)',
              'font-size': '10px',
              color: '#e2e8f0',
              'text-valign': 'bottom',
              'text-halign': 'center',
              'text-margin-y': 4,
              'text-max-width': '120px',
              'text-wrap': 'ellipsis',
              'border-width': 2,
              'border-color': '#1e293b',
            },
          },
          {
            selector: 'node:selected',
            style: { 'border-width': 3, 'border-color': '#f1f5f9' },
          },
          {
            selector: 'edge',
            style: {
              width: 'data(width)',
              'line-color': '#334155',
              'curve-style': 'bezier',
              'target-arrow-color': '#334155',
              'target-arrow-shape': 'triangle',
              label: 'data(label)',
              'font-size': '9px',
              color: '#64748b',
              'text-rotation': 'autorotate',
              'text-background-color': '#0f1117',
              'text-background-opacity': 0.7,
              'text-background-padding': '2px',
            },
          },
          {
            selector: 'edge:selected',
            style: { 'line-color': '#6366f1', 'target-arrow-color': '#6366f1', color: '#a5b4fc' },
          },
          { selector: '.faded', style: { opacity: 0.15 } },
          {
            selector: '.highlighted',
            style: { 'line-color': '#6366f1', 'target-arrow-color': '#6366f1' },
          },
        ],
        layout: tooLarge
          ? { name: 'random' }
          : {
              name: 'cose-bilkent',
              animate: false,
              randomize: true,
              nodeRepulsion: 8000,
              idealEdgeLength: 120,
              edgeElasticity: 0.1,
              nestingFactor: 0.1,
              gravity: 0.25,
              numIter: 2500,
              tile: true,
            } as Parameters<Core['layout']>[0],
      });

      cyRef.current = cy;

      // Force Cytoscape to re-measure its container and fit content after layout
      cy.ready(() => {
        cy.resize();
        cy.fit(undefined, 32);
        setRendering(false);
      });

      cy.on('tap', 'edge', (evt) => {
        const edgeData: GraphEdge = evt.target.data('edgeData');
        if (edgeData) onEdgeClick(edgeData);
      });

      cy.on('tap', 'node', (evt) => {
        const node: NodeSingular = evt.target;
        onNodeClick(node.id());
        cy.elements().addClass('faded');
        node.removeClass('faded');
        node.connectedEdges().removeClass('faded').addClass('highlighted');
        node.connectedEdges().connectedNodes().removeClass('faded');
      });

      cy.on('tap', (evt) => {
        if (evt.target === cy) {
          cy.elements().removeClass('faded').removeClass('highlighted');
        }
      });
    });

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (cyRef.current) { cyRef.current.destroy(); cyRef.current = null; }
    };
  }, [graph, buildElements, onEdgeClick, onNodeClick]);

  // Pan/zoom to highlighted node when changed externally
  useEffect(() => {
    if (!cyRef.current || !highlightNodeId) return;
    const node = cyRef.current.getElementById(highlightNodeId);
    if (node.length > 0) {
      cyRef.current.animate({
        center: { eles: node },
        zoom: Math.max(cyRef.current.zoom(), 1.2),
        duration: 400,
        easing: 'ease-in-out-cubic',
      });
      cyRef.current.elements().addClass('faded');
      node.removeClass('faded');
      node.connectedEdges().removeClass('faded').addClass('highlighted');
      node.connectedEdges().connectedNodes().removeClass('faded');
    }
  }, [highlightNodeId]);

  return (
    <div className="graph-canvas-wrap">
      <div ref={containerRef} className="graph-canvas" />

      {/* Rendering spinner */}
      {rendering && (
        <div className="graph-overlay">
          <div className="graph-overlay__spinner" />
          <span className="graph-overlay__label">Laying out graph…</span>
        </div>
      )}

      {/* Empty state */}
      {!rendering && graph.nodes.length === 0 && (
        <div className="graph-overlay">
          <span className="graph-overlay__label">No connections to display — try adjusting the filter</span>
        </div>
      )}

      {/* Status bar */}
      {graph.nodes.length > 0 && (
        <div className="graph-status">
          {graph.nodes.length} nodes · {graph.edges.length} edges
          {graph.nodes.length > MAX_NODES_WITHOUT_WARN && ' · Large graph — use filter to narrow down'}
        </div>
      )}
    </div>
  );
}
