import ELK from 'elkjs/lib/elk.bundled.js';
import type { RelationDefinition, TableDefinition, Positions } from '../types';

const elk = new ELK();

export const NODE_WIDTH = 324;
export const NODE_HEADER_HEIGHT = 82;
export const COLUMN_ROW_HEIGHT = 30;
export const NODE_FOOTER_HEIGHT = 34;

export function nodeHeight(table: TableDefinition): number {
  return NODE_HEADER_HEIGHT + table.columns.length * COLUMN_ROW_HEIGHT + NODE_FOOTER_HEIGHT;
}

export function createFallbackLayout(tables: TableDefinition[]): Positions {
  const columns = Math.min(3, Math.max(1, tables.length));
  const nextY = Array.from({ length: columns }, () => 44);

  return Object.fromEntries(
    tables.map((table, index) => {
      const column = index % columns;
      const point = {
        x: 44 + column * (NODE_WIDTH + 150),
        y: nextY[column],
      };
      nextY[column] += nodeHeight(table) + 72;
      return [table.id, point];
    }),
  );
}

export async function createElkLayout(
  tables: TableDefinition[],
  relations: RelationDefinition[],
): Promise<Positions> {
  const knownIds = new Set(tables.map((table) => table.id));
  const graph = {
    id: 'chaekbaki-schema',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '72',
      'elk.layered.spacing.nodeNodeBetweenLayers': '150',
      'elk.layered.spacing.edgeNodeBetweenLayers': '42',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.padding': '[top=44,left=44,bottom=44,right=44]',
    },
    children: tables.map((table) => ({
      id: table.id,
      width: NODE_WIDTH,
      height: nodeHeight(table),
    })),
    edges: relations
      .filter((relation) => knownIds.has(relation.source) && knownIds.has(relation.target))
      .map((relation) => ({
        id: relation.id,
        sources: [relation.source],
        targets: [relation.target],
      })),
  };

  const result = await elk.layout(graph);

  return Object.fromEntries(
    (result.children ?? []).map((node) => [
      node.id,
      { x: Math.round(node.x ?? 0), y: Math.round(node.y ?? 0) },
    ]),
  );
}
