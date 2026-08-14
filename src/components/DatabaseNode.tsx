import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { columnMatchesQuery } from '../lib/search';
import type { Point, TableDefinition } from '../types';

export interface DatabaseNodeData extends Record<string, unknown> {
  table: TableDefinition;
  query: string;
  active: boolean;
  dimmed: boolean;
  coordinate: Point;
  sourceColumns: string[];
}

export type DatabaseFlowNode = Node<DatabaseNodeData, 'database'>;

function KeyBadges({ table, columnName }: { table: TableDefinition; columnName: string }) {
  const column = table.columns.find((candidate) => candidate.name === columnName);
  if (!column || (!column.primaryKey && !column.foreignKey)) return null;

  return (
    <span className="column-badges" aria-label="키 정보">
      {column.primaryKey && <span className="key-badge pk">PK</span>}
      {column.foreignKey && <span className="key-badge fk">FK</span>}
    </span>
  );
}

export default function DatabaseNode({ data }: NodeProps<DatabaseFlowNode>) {
  const { table, query, active, dimmed, coordinate, sourceColumns } = data;

  return (
    <article
      className={`database-node domain-${table.domain}${active ? ' is-active' : ''}${
        dimmed ? ' is-dimmed' : ''
      }${table.kind === 'external' ? ' is-external' : ''}`}
      aria-label={`${table.logicalName} 테이블`}
    >
      <header className="node-header">
        <div className="node-title-row">
          <span className="schema-badge">{table.schema}</span>
          {table.kind === 'external' && <span className="external-badge">외부</span>}
        </div>
        <strong>{table.name}</strong>
        <span>{table.logicalName}</span>
      </header>

      <div className="node-columns">
        {table.columns.map((column) => (
          <div
            className={`node-column${column.primaryKey ? ' is-primary' : ''}${
              columnMatchesQuery(column, query) ? ' is-hit' : ''
            }`}
            key={column.name}
          >
            {column.foreignKey && (
              <Handle
                className="relation-handle column-handle target-handle"
                id={`target-${column.name}`}
                type="target"
                position={Position.Left}
              />
            )}
            <span className="column-name">
              <KeyBadges table={table} columnName={column.name} />
              {column.name}
            </span>
            <span className="column-type">
              {column.type}
              {column.nullable && <i title="NULL 허용">?</i>}
            </span>
            {sourceColumns.includes(column.name) && (
              <Handle
                className="relation-handle column-handle source-handle"
                id={`source-${column.name}`}
                type="source"
                position={Position.Right}
              />
            )}
          </div>
        ))}
      </div>

      <footer className="node-footer">
        <span>{table.columns.length} columns</span>
        <span className="coordinate">
          x {Math.round(coordinate.x)} · y {Math.round(coordinate.y)}
        </span>
      </footer>
    </article>
  );
}
