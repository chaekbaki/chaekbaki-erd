import type { SearchMatch } from '../lib/search';
import type { SchemaSnapshot } from '../types';

interface SidebarProps {
  snapshot: SchemaSnapshot;
  query: string;
  matches: SearchMatch[];
  selectedTableId: string | null;
  rpcSelected: boolean;
  onQueryChange: (query: string) => void;
  onSelectTable: (tableId: string) => void;
  onSelectRpc: () => void;
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}
export default function Sidebar({
  snapshot,
  query,
  matches,
  selectedTableId,
  rpcSelected,
  onQueryChange,
  onSelectTable,
  onSelectRpc,
}: SidebarProps) {
  const publicMatches = matches.filter(({ table }) => table.kind === 'public');
  const externalMatches = matches.filter(({ table }) => table.kind === 'external');

  const renderMatch = ({ table, columns, tableMatched }: SearchMatch) => (
    <button
      className={`table-link${selectedTableId === table.id ? ' is-active' : ''}`}
      key={table.id}
      onClick={() => onSelectTable(table.id)}
      type="button"
    >
      <span className={`table-dot domain-${table.domain}`} />
      <span className="table-link-copy">
        <strong>{table.name}</strong>
        <small>{table.logicalName}</small>
        {query && !tableMatched && columns.length > 0 && (
          <em>{columns.map((column) => column.name).join(', ')}</em>
        )}
      </span>
      <span className="column-count">{table.columns.length}</span>
    </button>
  );

  return (
    <aside className="sidebar" aria-label="스키마 탐색">
      <div className="search-box">
        <SearchIcon />
        <input
          aria-label="테이블 및 컬럼 검색"
          autoComplete="off"
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="테이블 · 컬럼 검색"
          spellCheck={false}
          type="search"
          value={query}
        />
        <kbd>/</kbd>
      </div>

      <div className="sidebar-scroll">
        <section className="nav-section">
          <div className="nav-heading">
            <span>Public tables</span>
            <b>{query ? publicMatches.length : 6}</b>
          </div>
          <div className="table-links">
            {publicMatches.map(renderMatch)}
            {query && publicMatches.length === 0 && (
              <p className="empty-result">일치하는 public 테이블이 없습니다.</p>
            )}
          </div>
        </section>

        {(externalMatches.length > 0 || !query) && (
          <section className="nav-section">
            <div className="nav-heading">
              <span>External reference</span>
              <b>{externalMatches.length}</b>
            </div>
            <div className="table-links">{externalMatches.map(renderMatch)}</div>
          </section>
        )}

        {!query && (
          <section className="nav-section rpc-section">
            <div className="nav-heading">
              <span>Database function</span>
              <b>{snapshot.rpcs.length}</b>
            </div>
            <button
              className={`rpc-link${rpcSelected ? ' is-active' : ''}`}
              onClick={onSelectRpc}
              type="button"
            >
              <span className="rpc-symbol">ƒ</span>
              <span>
                <strong>complete_exchange</strong>
                <small>원자적 교환 완료 RPC</small>
              </span>
              <span className="arrow">→</span>
            </button>
          </section>
        )}
      </div>

      <footer className="sidebar-footer">
        <span className="status-light" />
        <span>
          <strong>정적 스냅샷</strong>
          <small>Supabase 연결 없음</small>
        </span>
      </footer>
    </aside>
  );
}
