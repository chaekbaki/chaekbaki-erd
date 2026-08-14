import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type NodeChange,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createElkLayout, createFallbackLayout, NODE_WIDTH } from '../lib/layout';
import { tableMatchesQuery } from '../lib/search';
import {
  clearPersonalLayout,
  readPersonalLayout,
  writePersonalLayout,
} from '../lib/storage';
import type { Positions, SchemaSnapshot } from '../types';
import DatabaseNode, { type DatabaseFlowNode } from './DatabaseNode';

const nodeTypes = { database: DatabaseNode };

interface SchemaCanvasProps {
  snapshot: SchemaSnapshot;
  query: string;
  selectedTableId: string | null;
  focusSignal: number;
  onSelectTable: (tableId: string | null) => void;
  onPositionsChange: (positions: Positions) => void;
}

function CanvasInner({
  snapshot,
  query,
  selectedTableId,
  focusSignal,
  onSelectTable,
  onPositionsChange,
}: SchemaCanvasProps) {
  const [nodes, setNodes] = useState<DatabaseFlowNode[]>([]);
  const [busy, setBusy] = useState(true);
  const [layoutState, setLayoutState] = useState<'auto' | 'personal'>('auto');
  const [layoutWarning, setLayoutWarning] = useState(false);
  const initialized = useNodesInitialized();
  const fittedOnce = useRef(false);
  const queryRef = useRef(query);
  const selectedTableIdRef = useRef(selectedTableId);
  const { fitView, getNode, getNodes } = useReactFlow<DatabaseFlowNode>();

  queryRef.current = query;
  selectedTableIdRef.current = selectedTableId;

  const tableIds = useMemo(
    () => new Set(snapshot.tables.map((table) => table.id)),
    [snapshot.tables],
  );

  const sourceColumns = useMemo(() => {
    const byTable = new Map<string, Set<string>>();
    for (const relation of snapshot.relations) {
      const columns = byTable.get(relation.source) ?? new Set<string>();
      columns.add(relation.sourceColumn);
      byTable.set(relation.source, columns);
    }
    return new Map(
      [...byTable.entries()].map(([tableId, columns]) => [tableId, [...columns]]),
    );
  }, [snapshot.relations]);

  const makeNodes = useCallback(
    (positions: Positions): DatabaseFlowNode[] =>
      snapshot.tables.map((table) => {
        const currentQuery = queryRef.current;
        const currentSelection = selectedTableIdRef.current;
        return ({
        id: table.id,
        type: 'database',
        position: positions[table.id] ?? { x: 0, y: 0 },
        style: { width: NODE_WIDTH },
        draggable: true,
        selectable: true,
        connectable: false,
        data: {
          table,
          query: currentQuery,
          active: table.id === currentSelection,
          dimmed:
            currentQuery.trim().length > 0 && !tableMatchesQuery(table, currentQuery),
          coordinate: positions[table.id] ?? { x: 0, y: 0 },
          sourceColumns: sourceColumns.get(table.id) ?? [],
        },
      });
      }),
    [snapshot.tables, sourceColumns],
  );

  const applyPositions = useCallback(
    (positions: Positions, state: 'auto' | 'personal', persist: boolean) => {
      setNodes(makeNodes(positions));
      setLayoutState(state);
      onPositionsChange(positions);
      if (persist) writePersonalLayout(positions);
    },
    [makeNodes, onPositionsChange],
  );

  useEffect(() => {
    let alive = true;
    setBusy(true);

    void createElkLayout(snapshot.tables, snapshot.relations)
      .then((automatic) => {
        if (!alive) return;
        const saved = readPersonalLayout(tableIds);
        const positions = saved ? { ...automatic, ...saved } : automatic;
        applyPositions(positions, saved ? 'personal' : 'auto', false);
        setLayoutWarning(false);
      })
      .catch(() => {
        if (!alive) return;
        const fallback = createFallbackLayout(snapshot.tables);
        const saved = readPersonalLayout(tableIds);
        const positions = saved ? { ...fallback, ...saved } : fallback;
        applyPositions(positions, saved ? 'personal' : 'auto', false);
        setLayoutWarning(true);
      })
      .finally(() => {
        if (alive) setBusy(false);
      });

    return () => {
      alive = false;
    };
  }, [applyPositions, snapshot.relations, snapshot.tables, tableIds]);

  useEffect(() => {
    setNodes((current) =>
      current.map((node) => {
        const table = node.data.table;
        return {
          ...node,
          data: {
            ...node.data,
            query,
            active: table.id === selectedTableId,
            dimmed: query.trim().length > 0 && !tableMatchesQuery(table, query),
            coordinate: node.position,
          },
        };
      }),
    );
  }, [query, selectedTableId]);

  useEffect(() => {
    if (!initialized || nodes.length === 0 || fittedOnce.current) return;
    fittedOnce.current = true;
    void fitView({ padding: 0.16, duration: 450, maxZoom: 0.92 });
  }, [fitView, initialized, nodes.length]);

  useEffect(() => {
    if (!focusSignal || !selectedTableId) return;
    const selectedNode = getNode(selectedTableId);
    if (!selectedNode) return;
    void fitView({ nodes: [selectedNode], padding: 0.52, duration: 480, maxZoom: 1.05 });
  }, [fitView, focusSignal, getNode, initialized, nodes.length, selectedTableId]);

  const edges = useMemo<Edge[]>(() =>
    snapshot.relations.map((relation) => {
      const connected = selectedTableId
        ? relation.source === selectedTableId || relation.target === selectedTableId
        : false;

      return {
        id: relation.id,
        source: relation.source,
        target: relation.target,
        sourceHandle: `source-${relation.sourceColumn}`,
        targetHandle: `target-${relation.targetColumn}`,
        type: 'smoothstep',
        label: `${relation.sourceColumn} → ${relation.targetColumn}`,
        ariaLabel: `${relation.source}.${relation.sourceColumn}에서 ${relation.target}.${relation.targetColumn} 외래키`,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: connected ? '#efc66b' : '#607a77',
        },
        style: {
          stroke: connected ? '#efc66b' : '#607a77',
          strokeWidth: connected ? 2.2 : 1.35,
          opacity: selectedTableId && !connected ? 0.22 : 0.9,
        },
        labelStyle: {
          fill: connected ? '#f6d994' : '#91aaa6',
          fontSize: 10,
          fontWeight: connected ? 700 : 500,
        },
        labelBgStyle: {
          fill: '#122229',
          fillOpacity: 0.92,
        },
        labelBgPadding: [5, 3] as [number, number],
        labelBgBorderRadius: 4,
        selectable: false,
        focusable: false,
      };
    }),
  [selectedTableId, snapshot.relations]);

  const handleNodeChanges = useCallback((changes: NodeChange<DatabaseFlowNode>[]) => {
    setNodes((current) => applyNodeChanges(changes, current));
  }, []);

  const saveDraggedLayout = useCallback(() => {
    const current = getNodes();
    const positions = Object.fromEntries(
      current.map((node) => [node.id, { x: node.position.x, y: node.position.y }]),
    );

    setNodes((nodesAtCommit) =>
      nodesAtCommit.map((node) => ({
        ...node,
        data: { ...node.data, coordinate: node.position },
      })),
    );
    writePersonalLayout(positions);
    onPositionsChange(positions);
    setLayoutState('personal');
  }, [getNodes, onPositionsChange]);

  const runAutoLayout = useCallback(async (reset: boolean) => {
    setBusy(true);
    if (reset) clearPersonalLayout();
    let positions: Positions;
    try {
      positions = await createElkLayout(snapshot.tables, snapshot.relations);
      setLayoutWarning(false);
    } catch {
      positions = createFallbackLayout(snapshot.tables);
      setLayoutWarning(true);
    }
    applyPositions(positions, reset ? 'auto' : 'personal', !reset);
    setBusy(false);
    window.requestAnimationFrame(() => {
      void fitView({ padding: 0.16, duration: 450, maxZoom: 0.92 });
    });
  }, [applyPositions, fitView, snapshot.relations, snapshot.tables]);

  return (
    <div className="canvas-shell">
      <div className="canvas-toolbar" aria-label="캔버스 배치 도구">
        <div className="layout-state">
          <span className={`layout-dot ${layoutState}`} />
          {layoutState === 'personal' ? '이 브라우저의 개인 배치' : 'ELK 기본 배치'}
        </div>
        <button disabled={busy} onClick={() => void runAutoLayout(false)} type="button">
          <span aria-hidden="true">✦</span> 자동 정렬
        </button>
        <button disabled={busy} onClick={() => void runAutoLayout(true)} type="button">
          개인 배치 초기화
        </button>
      </div>

      {busy && (
        <div className="layout-loading" role="status">
          <span />
          ELK가 관계를 정렬하는 중…
        </div>
      )}

      {layoutWarning && (
        <div className="layout-warning" role="alert">
          ELK 정렬에 실패해 기본 격자 배치를 적용했습니다
        </div>
      )}

      <ReactFlow<DatabaseFlowNode>
        colorMode="dark"
        deleteKeyCode={null}
        edges={edges}
        edgesReconnectable={false}
        fitView={false}
        maxZoom={1.65}
        minZoom={0.18}
        nodeTypes={nodeTypes}
        nodes={nodes}
        nodesConnectable={false}
        onNodeClick={(_, node) => onSelectTable(node.id)}
        onNodeDragStop={saveDraggedLayout}
        onNodesChange={handleNodeChanges}
        onPaneClick={() => onSelectTable(null)}
        panOnScroll={false}
        proOptions={{ hideAttribution: true }}
        selectionOnDrag={false}
        snapGrid={[12, 12]}
        snapToGrid
        zoomOnScroll
      >
        <Background color="#294047" gap={22} size={1.15} variant={BackgroundVariant.Dots} />
        <Controls position="bottom-left" showInteractive={false} />
        <MiniMap
          className="schema-minimap"
          maskColor="rgba(7, 17, 21, 0.72)"
          nodeBorderRadius={5}
          nodeColor={(node) => {
            if (node.id === selectedTableId) return '#efc66b';
            if (node.id === 'auth.users') return '#8b9df4';
            return '#438c7e';
          }}
          pannable
          position="bottom-right"
          zoomable
        />
      </ReactFlow>

      <div className="canvas-hint">
        드래그한 x,y 좌표는 이 브라우저에만 저장됩니다
      </div>
    </div>
  );
}

export default function SchemaCanvas(props: SchemaCanvasProps) {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
}
