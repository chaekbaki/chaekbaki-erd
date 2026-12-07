import type {
  Point,
  RelationDefinition,
  RpcDefinition,
  SchemaSnapshot,
  TableDefinition,
} from '../types';

interface DetailPanelProps {
  snapshot: SchemaSnapshot;
  table: TableDefinition | null;
  selectedRpcId: string | null;
  open: boolean;
  position?: Point;
  onClose: () => void;
  onSelectTable: (tableId: string) => void;
}

function SectionTitle({ children, count }: { children: string; count?: number }) {
  return (
    <h3 className="detail-section-title">
      {children}
      {count !== undefined && <span>{count}</span>}
    </h3>
  );
}

function Overview({ snapshot }: { snapshot: SchemaSnapshot }) {
  const publicCount = snapshot.tables.filter((table) => table.kind === 'public').length;
  const columnCount = snapshot.tables
    .filter((table) => table.kind === 'public')
    .reduce((count, table) => count + table.columns.length, 0);

  return (
    <div className="detail-content overview-detail">
      <span className="eyebrow">SCHEMA SNAPSHOT</span>
      <h2>{snapshot.title}</h2>
      <p className="lead">
        저장소 마이그레이션을 처음부터 순서대로 적용했을 때의 구조를 한 화면에 펼칩니다.
      </p>

      <div className="metric-grid">
        <div><strong>{publicCount}</strong><span>public tables</span></div>
        <div><strong>{columnCount}</strong><span>columns</span></div>
        <div><strong>{snapshot.relations.length}</strong><span>foreign keys</span></div>
        <div><strong>{snapshot.rpcs.length}</strong><span>RPC</span></div>
      </div>

      <div className="scope-card">
        <span className="scope-icon">{snapshot.remote.objectsReconciled ? '✓' : '!'}</span>
        <div>
          <strong>원격 적용 확인, 전체 객체 대사 전</strong>
          <p>
            이 화면의 기준은 <code>{snapshot.sourcePath}</code>의 {snapshot.migrationRange}
            (커밋 <code>{snapshot.sourceCommit}</code>)입니다.
            원격 Production main의 <code>schema_migrations</code> 최신 행은{' '}
            {snapshot.remote.latestMigration.checkedAt} 기준 version{' '}
            <code>{snapshot.remote.latestMigration.version}</code>
            (<code>{snapshot.remote.latestMigration.name}</code>)입니다.{' '}
            {snapshot.remote.latestMigration.checkedBy}
          </p>
          <p>
            {snapshot.remote.objectsReconciled
              ? '컬럼·정책·함수 권한까지 원격과 대사했습니다.'
              : `이 스냅샷 전체를 컬럼·정책·함수 권한 단위로 원격과 대사하지는 않았습니다. 마지막 전체 대사는 ${snapshot.remote.lastObjectReconciliation.verifiedAt}에 ${snapshot.remote.lastObjectReconciliation.migrationRange} 기준으로 했습니다.`}
          </p>
        </div>
      </div>

      <SectionTitle>이 화면에서 가능한 것</SectionTitle>
      <ul className="plain-list">
        <li>테이블·컬럼·설명 검색</li>
        <li>관계 탐색과 FK 제약 확인</li>
        <li>ELK 자동 정렬과 개인별 노드 배치 저장</li>
        <li>이동·확대·축소·미니맵 탐색</li>
      </ul>

      <SectionTitle>의도적으로 없는 것</SectionTitle>
      <ul className="plain-list muted">
        <li>스키마 또는 데이터 편집</li>
        <li>서버 API와 Supabase 키</li>
        <li>실시간 원격 DB introspection</li>
        <li>팀 공용 좌표 저장</li>
      </ul>
    </div>
  );
}

function RpcDetail({ rpc }: { rpc: RpcDefinition }) {
  return (
    <div className="detail-content rpc-detail">
      <span className="eyebrow">DATABASE FUNCTION</span>
      <h2 className="code-title">{rpc.name}</h2>
      <code className="signature">{rpc.signature}</code>
      <p className="lead">{rpc.description}</p>
      <span className="source-chip">{rpc.migrationFile}</span>

      <SectionTitle>호출 조건</SectionTitle>
      <ol className="step-list compact">
        {rpc.preconditions.map((item) => <li key={item}>{item}</li>)}
      </ol>

      <SectionTitle>단일 트랜잭션</SectionTitle>
      <ol className="step-list">
        {rpc.transactionSteps.map((item) => <li key={item}>{item}</li>)}
      </ol>

      <SectionTitle>보안 경계</SectionTitle>
      <ul className="plain-list">
        {rpc.security.map((item) => <li key={item}>{item}</li>)}
      </ul>

      <SectionTitle>SQLSTATE</SectionTitle>
      {rpc.errorCodes.length > 0 ? (
        <dl className="error-code-list">
          {rpc.errorCodes.map((error) => (
            <div key={error.sqlstate}>
              <dt><code>{error.sqlstate}</code></dt>
              <dd>{error.meaning}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="empty-result">함수가 직접 내는 SQLSTATE가 없습니다.</p>
      )}

      {rpc.risks.length > 0 && (
        <>
          <SectionTitle>남은 위험</SectionTitle>
          <ul className="plain-list risk-list">
            {rpc.risks.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      )}

      <SectionTitle>현재 범위</SectionTitle>
      <ul className="plain-list muted">
        {rpc.notes.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

function RelationRow({
  relation,
  table,
  snapshot,
  onSelectTable,
}: {
  relation: RelationDefinition;
  table: TableDefinition;
  snapshot: SchemaSnapshot;
  onSelectTable: (tableId: string) => void;
}) {
  const isChild = relation.target === table.id;
  const otherId = isChild ? relation.source : relation.target;
  const other = snapshot.tables.find((candidate) => candidate.id === otherId);
  if (!other) return null;

  return (
    <button className="relation-row" onClick={() => onSelectTable(other.id)} type="button">
      <span className={`relation-direction ${isChild ? 'parent' : 'child'}`}>
        {isChild ? '참조' : '참조됨'}
      </span>
      <span className="relation-copy">
        <strong>{other.name}</strong>
        <code>
          {isChild
            ? `${relation.targetColumn} → ${relation.sourceColumn}`
            : `${relation.sourceColumn} ← ${relation.targetColumn}`}
        </code>
        <small>
          {relation.nullable ? 'NULL 허용 · ' : 'NOT NULL · '}
          ON DELETE {relation.onDelete}
          {!relation.validated && ' · NOT VALID'}
        </small>
      </span>
      <span className="arrow">→</span>
    </button>
  );
}

function TableDetail({
  table,
  snapshot,
  position,
  onSelectTable,
}: {
  table: TableDefinition;
  snapshot: SchemaSnapshot;
  position?: Point;
  onSelectTable: (tableId: string) => void;
}) {
  const relations = snapshot.relations.filter(
    (relation) => relation.source === table.id || relation.target === table.id,
  );

  return (
    <div className="detail-content table-detail">
      <div className="detail-title-row">
        <span className={`domain-orb domain-${table.domain}`} />
        <div>
          <span className="eyebrow">{table.schema} · {table.kind === 'external' ? 'EXTERNAL' : 'TABLE'}</span>
          <h2 className="code-title">{table.name}</h2>
          <p className="logical-title">{table.logicalName}</p>
        </div>
      </div>

      <p className="lead">{table.description}</p>

      {position && (
        <div className="position-card" title="브라우저 localStorage에 저장되는 개인 배치 좌표">
          <span>개인 배치 좌표</span>
          <code>x {Math.round(position.x)}</code>
          <code>y {Math.round(position.y)}</code>
        </div>
      )}

      {table.migrationFiles.length > 0 ? (
        <div className="source-chips">
          {table.migrationFiles.map((file) => <span className="source-chip" key={file}>{file}</span>)}
        </div>
      ) : (
        <span className="source-chip external">Supabase Auth managed</span>
      )}

      <SectionTitle count={table.columns.length}>Columns</SectionTitle>
      <div className="column-details">
        {table.columns.map((column) => (
          <article className="column-detail" key={column.name}>
            <div className="column-detail-title">
              <code>{column.name}</code>
              <span className="type-pill">{column.type}</span>
            </div>
            <div className="constraint-chips">
              {column.primaryKey && <span className="constraint-chip pk">PRIMARY KEY</span>}
              {column.foreignKey && <span className="constraint-chip fk">FOREIGN KEY</span>}
              <span className={`constraint-chip ${column.nullable ? 'nullable' : 'required'}`}>
                {column.nullable ? 'NULL' : 'NOT NULL'}
              </span>
              {column.unique && <span className="constraint-chip">UNIQUE</span>}
              {column.defaultValue !== undefined && (
                <span className="constraint-chip default">DEFAULT {column.defaultValue}</span>
              )}
            </div>
            <p>{column.description}</p>
            {column.foreignKey && (
              <button
                className="fk-target"
                onClick={() => onSelectTable(column.foreignKey!.table)}
                type="button"
              >
                <span>↗</span>
                <code>{column.foreignKey.table}.{column.foreignKey.column}</code>
                <small>
                  ON DELETE {column.foreignKey.onDelete}
                  {column.foreignKey.validated === false && ' · NOT VALID'}
                </small>
              </button>
            )}
            {column.checks?.map((check) => (
              <code className="check-line" key={check}>CHECK ({check})</code>
            ))}
          </article>
        ))}
      </div>

      <SectionTitle count={relations.length}>Relationships</SectionTitle>
      <div className="relation-list">
        {relations.map((relation) => (
          <RelationRow
            key={relation.id}
            onSelectTable={onSelectTable}
            relation={relation}
            snapshot={snapshot}
            table={table}
          />
        ))}
        {relations.length === 0 && <p className="empty-result">연결된 외래키가 없습니다.</p>}
      </div>

      {table.checks && table.checks.length > 0 && (
        <>
          <SectionTitle>Table constraints</SectionTitle>
          <div className="code-list">
            {table.checks.map((check) => <code key={check}>{check}</code>)}
          </div>
        </>
      )}

      {table.indexes && table.indexes.length > 0 && (
        <>
          <SectionTitle>Indexes</SectionTitle>
          <div className="code-list">
            {table.indexes.map((index) => <code key={index}>{index}</code>)}
          </div>
        </>
      )}

      <SectionTitle>Access / RLS</SectionTitle>
      <ul className="plain-list compact-list">
        {table.access.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

export default function DetailPanel({
  snapshot,
  table,
  selectedRpcId,
  open,
  position,
  onClose,
  onSelectTable,
}: DetailPanelProps) {
  const selectedRpc = snapshot.rpcs.find((rpc) => rpc.id === selectedRpcId);

  return (
    <aside
      aria-label="선택 항목 상세"
      aria-live="polite"
      className={`detail-panel${open ? ' is-open' : ''}`}
    >
      <button
        aria-label="상세 패널 닫기"
        className="detail-close"
        onClick={onClose}
        type="button"
      >
        ×
      </button>
      {table ? (
        <TableDetail
          onSelectTable={onSelectTable}
          position={position}
          snapshot={snapshot}
          table={table}
        />
      ) : selectedRpc ? (
        <RpcDetail rpc={selectedRpc} />
      ) : (
        <Overview snapshot={snapshot} />
      )}
    </aside>
  );
}
