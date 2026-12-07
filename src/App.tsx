import { useCallback, useEffect, useMemo, useState } from 'react';
import DetailPanel from './components/DetailPanel';
import SchemaCanvas from './components/SchemaCanvas';
import Sidebar from './components/Sidebar';
import { searchTables } from './lib/search';
import { publicTables, schemaSnapshot, tableById } from './schema';
import type { Positions } from './types';

function GithubIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.69c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.35 1.09 2.92.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02A9.57 9.57 0 0 1 12 6.7c.85 0 1.71.11 2.51.34 1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.86V21c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
    </svg>
  );
}

export default function App() {
  const [query, setQuery] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedRpcId, setSelectedRpcId] = useState<string | null>(null);
  const [positions, setPositions] = useState<Positions>({});
  const [focusSignal, setFocusSignal] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);

  const matches = useMemo(
    () => searchTables(schemaSnapshot.tables, query),
    [query],
  );
  const selectedTable = selectedTableId ? tableById.get(selectedTableId) ?? null : null;

  const selectTable = useCallback((tableId: string | null, focus = false) => {
    setSelectedTableId(tableId);
    setSelectedRpcId(null);
    setDetailOpen(tableId !== null);
    if (tableId && focus) setFocusSignal((value) => value + 1);
  }, []);

  const selectRpc = useCallback((rpcId: string) => {
    setSelectedTableId(null);
    setSelectedRpcId(rpcId);
    setDetailOpen(true);
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('.search-box input')?.focus();
      }

      if (event.key === 'Escape' && query) {
        setQuery('');
        document.querySelector<HTMLInputElement>('.search-box input')?.blur();
      }
    };

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [query]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          aria-label="ERD 개요 보기"
          className="brand"
          onClick={() => {
            setSelectedTableId(null);
            setSelectedRpcId(null);
            setDetailOpen(true);
          }}
          type="button"
        >
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
          </span>
          <span className="brand-copy">
            <strong>책바퀴 ERD</strong>
            <small>Database map</small>
          </span>
        </button>

        <div className="snapshot-badge">
          <span>Migration snapshot</span>
          <strong>{schemaSnapshot.migrationRange}</strong>
        </div>

        <div className="header-stats" aria-label="스키마 통계">
          <span><b>{publicTables.length}</b> tables</span>
          <span><b>{schemaSnapshot.relations.length}</b> foreign keys</span>
          <span><b>{schemaSnapshot.rpcs.length}</b> RPC</span>
        </div>

        <span className="readonly-badge"><i /> READ ONLY</span>
        <a
          aria-label="GitHub 저장소 열기"
          className="github-link"
          href="https://github.com/chaekbaki/chaekbaki-erd"
          rel="noreferrer"
          target="_blank"
        >
          <GithubIcon />
          <span>GitHub</span>
        </a>
      </header>

      <div className="source-notice" role="note">
        <span aria-hidden="true">i</span>
        <p>
          <strong>저장소 마이그레이션 기준</strong>
          <code>supabase/migrations/{schemaSnapshot.migrationRange}.sql</code> clean-install 결과입니다.
          원격 Production main의 최신 migration은 version {schemaSnapshot.remote.latestMigration.version}({schemaSnapshot.remote.latestMigration.checkedAt} 확인)입니다.
          컬럼·정책 단위 전체 대사는 {schemaSnapshot.remote.lastObjectReconciliation.verifiedAt}에 {schemaSnapshot.remote.lastObjectReconciliation.migrationRange} 기준으로 한 것이 마지막입니다.
        </p>
      </div>

      <div className="workspace">
        <Sidebar
          matches={matches}
          onQueryChange={setQuery}
          onSelectRpc={selectRpc}
          onSelectTable={(tableId) => selectTable(tableId, true)}
          query={query}
          selectedRpcId={selectedRpcId}
          selectedTableId={selectedTableId}
          snapshot={schemaSnapshot}
        />

        <SchemaCanvas
          focusSignal={focusSignal}
          onPositionsChange={setPositions}
          onSelectTable={(tableId) => selectTable(tableId)}
          query={query}
          selectedTableId={selectedTableId}
          snapshot={schemaSnapshot}
        />

        <DetailPanel
          onClose={() => setDetailOpen(false)}
          onSelectTable={(tableId) => selectTable(tableId, true)}
          open={detailOpen}
          position={selectedTableId ? positions[selectedTableId] : undefined}
          selectedRpcId={selectedRpcId}
          snapshot={schemaSnapshot}
          table={selectedTable}
        />
      </div>
    </div>
  );
}
