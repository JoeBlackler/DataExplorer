import { useState, useRef, useCallback, useMemo } from 'react';
import type { WorkerOutMessage, WorkerResult, GraphEdge, GraphData } from './lib/types';

import DropZone from './components/DropZone/index';
import ProgressOverlay from './components/ProgressOverlay/index';
import Toolbar from './components/Toolbar/index';
import GraphCanvas from './components/GraphCanvas/index';
import DetailPanel from './components/DetailPanel/index';
import SidePanel from './components/SidePanel/index';

import DataWorker from './workers/dataWorker?worker';
import ValidationPanel from './components/ValidationPanel/index';
import './App.css';

type AppState = 'idle' | 'loading' | 'ready' | 'error';

export default function App() {
  const [appState, setAppState] = useState<AppState>('idle');
  const [progress, setProgress] = useState({ pct: 0, label: '' });
  const [filename, setFilename] = useState('');
  const [result, setResult] = useState<WorkerResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [groupingMode, setGroupingMode] = useState<'individual' | 'grouped'>('grouped');
  const [filter, setFilter] = useState('');
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);
  const [highlightNodeId, setHighlightNodeId] = useState<string | null>(null);
  const [validationDismissed, setValidationDismissed] = useState(false);

  const workerRef = useRef<Worker | null>(null);

  const handleFile = useCallback((file: File) => {
    setFilename(file.name);
    setAppState('loading');
    setProgress({ pct: 0, label: 'Starting…' });
    setResult(null);
    setSelectedEdge(null);
    setHighlightNodeId(null);
    setValidationDismissed(false);

    if (workerRef.current) workerRef.current.terminate();

    const worker = new DataWorker();
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
      const msg = e.data;
      if (msg.type === 'progress') {
        setProgress({ pct: msg.pct, label: msg.label });
      } else if (msg.type === 'done') {
        setProgress({ pct: 100, label: 'Rendering graph…' });
        // Yield to the browser so the progress UI paints before React re-renders
        setTimeout(() => {
          setResult(msg.result);
          setAppState('ready');
        }, 50);
        worker.terminate();
        workerRef.current = null;
      } else if (msg.type === 'error') {
        setErrorMsg(msg.message);
        setAppState('error');
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.onerror = (err) => {
      setErrorMsg(err.message);
      setAppState('error');
      worker.terminate();
      workerRef.current = null;
    };

    worker.postMessage({ type: 'parse', file });
  }, []);

  const activeGraph = useMemo((): GraphData => {
    if (!result) return { nodes: [], edges: [] };
    const base = groupingMode === 'grouped' ? result.groupedGraph : result.individualGraph;
    if (!filter.trim()) return base;

    const q = filter.toLowerCase();
    const matchedNodeIds = new Set(
      base.nodes
        .filter(
          (n) =>
            n.label.toLowerCase().includes(q) ||
            n.identifierIDs.some((id) => {
              const info = result.identifiers[id];
              return (
                info?.display.toLowerCase().includes(q) ||
                info?.typeName?.toLowerCase().includes(q)
              );
            })
        )
        .map((n) => n.id)
    );

    return {
      nodes: base.nodes.filter((n) => matchedNodeIds.has(n.id)),
      edges: base.edges.filter(
        (e) => matchedNodeIds.has(e.sourceId) && matchedNodeIds.has(e.targetId)
      ),
    };
  }, [result, groupingMode, filter]);

  const handleFocusIdentifier = useCallback((identifierID: string) => {
    if (!result) return;
    const base = groupingMode === 'grouped' ? result.groupedGraph : result.individualGraph;
    const node = base.nodes.find((n) => n.identifierIDs.includes(identifierID));
    if (node) setHighlightNodeId(node.id);
  }, [result, groupingMode]);

  const handleResetLayout = useCallback(() => {
    setFilter('');
    setHighlightNodeId(null);
    setSelectedEdge(null);
  }, []);

  if (appState === 'idle') return <DropZone onFile={handleFile} />;

  if (appState === 'loading')
    return <ProgressOverlay pct={progress.pct} label={progress.label} filename={filename} />;

  if (appState === 'error')
    return (
      <div className="error-screen">
        <h2>Failed to parse file</h2>
        <pre>{errorMsg}</pre>
        <button onClick={() => setAppState('idle')}>Try again</button>
      </div>
    );

  if (!result) return null;

  return (
    <div className="app">
      <Toolbar
        meta={result.meta}
        groupingMode={groupingMode}
        onGroupingChange={(m) => { setGroupingMode(m); setSelectedEdge(null); }}
        filter={filter}
        onFilterChange={setFilter}
        onResetLayout={handleResetLayout}
        onNewFile={() => setAppState('idle')}
      />
      {!validationDismissed && result.validation.issues.length > 0 && (
        <ValidationPanel
          report={result.validation}
          filename={filename}
          onDismiss={() => setValidationDismissed(true)}
        />
      )}
      <div className="app__body">
        <SidePanel
          stats={result.stats}
          locations={result.locations}
          onFocusIdentifier={handleFocusIdentifier}
        />
        <GraphCanvas
          graph={activeGraph}
          onEdgeClick={setSelectedEdge}
          onNodeClick={(id) => setHighlightNodeId(id)}
          highlightNodeId={highlightNodeId}
        />
        <DetailPanel
          edge={selectedEdge}
          identifiers={result.identifiers}
          locations={result.locations}
          onClose={() => setSelectedEdge(null)}
        />
      </div>
    </div>
  );
}


