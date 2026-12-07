import { describe, expect, it } from 'vitest';
import { publicTables, schemaSnapshot, tableById } from '../schema';
import { createFallbackLayout } from '../lib/layout';

describe('migration-defined schema snapshot', () => {
  it('contains exactly the six public tables created by migrations 0001-0013', () => {
    expect(publicTables.map((table) => table.name).sort()).toEqual([
      'book_journeys',
      'books',
      'exchange_requests',
      'neighborhoods',
      'profiles',
      'user_books',
    ]);
  });

  it('contains all 52 public columns after the clean install', () => {
    const columnCount = publicTables.reduce(
      (count, table) => count + table.columns.length,
      0,
    );
    expect(columnCount).toBe(52);
  });

  it('shows auth.users only as an external reference', () => {
    const externalTables = schemaSnapshot.tables.filter((table) => table.kind === 'external');
    expect(externalTables).toHaveLength(1);
    expect(externalTables[0].id).toBe('auth.users');
    expect(externalTables[0].migrationFiles).toEqual([]);
  });

  it('does not claim that exchange_reviews exists', () => {
    expect(tableById.has('public.exchange_reviews')).toBe(false);
    expect(schemaSnapshot.tables.some((table) => table.name === 'exchange_reviews')).toBe(false);
  });

  it('includes the migration 0009 soft-delete column', () => {
    const userBooks = tableById.get('public.user_books');
    const isVisible = userBooks?.columns.find((column) => column.name === 'is_visible');

    expect(isVisible).toMatchObject({
      type: 'boolean',
      nullable: false,
      defaultValue: 'true',
    });
  });

  it('keeps every FK endpoint resolvable and exposes all 12 relationships', () => {
    expect(schemaSnapshot.relations).toHaveLength(12);

    for (const relation of schemaSnapshot.relations) {
      const source = tableById.get(relation.source);
      const target = tableById.get(relation.target);
      expect(source, `${relation.id}: source table`).toBeDefined();
      expect(target, `${relation.id}: target table`).toBeDefined();
      expect(
        source?.columns.some((column) => column.name === relation.sourceColumn),
        `${relation.id}: source column`,
      ).toBe(true);
      expect(
        target?.columns.some((column) => column.name === relation.targetColumn),
        `${relation.id}: target column`,
      ).toBe(true);
    }
  });

  it('captures nullable and NOT VALID migration details that are easy to lose', () => {
    const profiles = tableById.get('public.profiles');
    const neighborhoods = tableById.get('public.neighborhoods');
    const userBooks = tableById.get('public.user_books');

    expect(profiles?.columns.find((column) => column.name === 'neighborhood_id')?.nullable).toBe(true);
    expect(neighborhoods?.columns.find((column) => column.name === 'created_at')?.nullable).toBe(true);
    expect(
      userBooks?.columns.find((column) => column.name === 'neighborhood_id')?.foreignKey?.validated,
    ).toBe(false);
    expect(profiles?.indexes).toContain('profiles_neighborhood_id_idx (neighborhood_id)');
  });

  it('can place every table without ELK so the viewer never stays blank', () => {
    const fallback = createFallbackLayout(schemaSnapshot.tables);

    expect(Object.keys(fallback)).toHaveLength(schemaSnapshot.tables.length);
    for (const table of schemaSnapshot.tables) {
      expect(Number.isFinite(fallback[table.id]?.x)).toBe(true);
      expect(Number.isFinite(fallback[table.id]?.y)).toBe(true);
    }
  });

  it('documents the six RPCs defined by migrations 0008-0013', () => {
    expect(schemaSnapshot.rpcs.map((rpc) => rpc.signature)).toEqual([
      'public.register_book(p_isbn text, p_title text, p_author text, p_publisher text, p_cover_url text, p_neighborhood_id text, p_condition_grade text, p_short_review text) → void',
      'public.accept_exchange_request(p_request_id uuid, p_selected_book_id uuid) → void',
      'public.reject_exchange_request(p_request_id uuid) → void',
      'public.complete_exchange(p_request_id uuid) → text',
      'public.withdraw_exchange_request(p_request_id uuid) → void',
      'public.cancel_exchange(p_request_id uuid) → void',
    ]);
    expect(new Set(schemaSnapshot.rpcs.map((rpc) => rpc.id)).size).toBe(6);

    for (const rpc of schemaSnapshot.rpcs) {
      expect(rpc.id, rpc.id).toBe(`public.${rpc.name}`);
      expect(rpc.security, rpc.id).toContain('SECURITY DEFINER, search_path를 빈 값으로 고정');
      expect(rpc.security, rpc.id).toContain('authenticated 역할만 EXECUTE 가능');
      expect(rpc.errorCodes[0], rpc.id).toEqual({ sqlstate: '28000', meaning: '세션 없음' });
      expect(rpc.preconditions.length, rpc.id).toBeGreaterThan(0);
      expect(rpc.transactionSteps.length, rpc.id).toBeGreaterThan(0);
    }
  });

  it('uses the SQLSTATE meanings declared in each migration', () => {
    const codes = (rpcId: string) =>
      schemaSnapshot.rpcs
        .find((rpc) => rpc.id === rpcId)
        ?.errorCodes.map((error) => error.sqlstate);

    expect(codes('public.register_book')).toEqual(['28000', '22023']);
    expect(codes('public.accept_exchange_request')).toEqual(['28000', 'P0002', '55000', '55006', '40001']);
    expect(codes('public.reject_exchange_request')).toEqual(['28000', 'P0002']);
    expect(codes('public.complete_exchange')).toEqual(['28000', 'P0002', '55000', '23000', '40001']);
    expect(codes('public.withdraw_exchange_request')).toEqual(['28000', 'P0002', '55000']);
    expect(codes('public.cancel_exchange')).toEqual(['28000', 'P0002', '55000', '23000']);
  });

  it('describes two-sided completion from migration 0013', () => {
    const completeExchange = schemaSnapshot.rpcs.find((rpc) => rpc.id === 'public.complete_exchange');

    expect(completeExchange?.migrationFile).toContain('0013_exchange_two_sided_completion.sql');
    expect(completeExchange?.transactionSteps.join(' ')).toContain("'in_progress'를 반환");
    expect(completeExchange?.preconditions.join(' ')).toContain('exchanging');
    expect(completeExchange?.notes.join(' ')).toContain('exchange_reviews');
  });

  it('records the remote migration version without claiming object-level reconciliation', () => {
    expect(schemaSnapshot.migrationRange).toBe('0001–0013');
    expect(schemaSnapshot.generatedFrom).toHaveLength(13);
    expect(schemaSnapshot.generatedFrom.at(-1)).toBe('0013_exchange_two_sided_completion.sql');
    expect(schemaSnapshot.sourceCommit).toBe('64da2de');
    expect(schemaSnapshot.remote.latestMigration).toMatchObject({
      version: '20261207120000',
      name: 'exchange_two_sided_completion',
      checkedAt: '2026-12-07',
    });
    expect(schemaSnapshot.remote.objectsReconciled).toBe(false);
    expect(schemaSnapshot.remote.lastObjectReconciliation).toEqual({
      verifiedAt: '2026-08-14',
      migrationRange: '0001–0010',
      remoteMigrationVersion: '20260814075500',
      sourceCommit: '1c1c592',
    });
  });

  it('reflects the exchange state and completion columns from migration 0013', () => {
    const exchangeRequests = tableById.get('public.exchange_requests');
    const column = (name: string) =>
      exchangeRequests?.columns.find((candidate) => candidate.name === name);

    expect(column('status')?.checks).toEqual([
      "status in ('requested', 'in_progress', 'completed', 'rejected', 'canceled')",
    ]);
    for (const name of ['requester_completed_at', 'receiver_completed_at']) {
      expect(column(name), name).toMatchObject({ type: 'timestamptz', nullable: true });
      expect(column(name)?.defaultValue, name).toBeUndefined();
    }
    expect(exchangeRequests?.checks).toContain(
      "status not in ('in_progress', 'completed') or selected_book_id is not null",
    );
    expect(exchangeRequests?.checks?.some((check) => check.startsWith('completion_marks:'))).toBe(true);
    expect(exchangeRequests?.migrationFiles).toContain('0013_exchange_two_sided_completion.sql');
  });

  it('adds the exchanging book status from migration 0012', () => {
    const userBooks = tableById.get('public.user_books');

    expect(userBooks?.columns.find((column) => column.name === 'status')?.checks).toEqual([
      "status in ('traveling', 'exchanging', 'resting', 'ended')",
    ]);
    expect(userBooks?.migrationFiles).toContain('0012_accept_reject_exchange_rpc.sql');
  });

  it('shows the least-privilege changes from migration 0010', () => {
    expect(tableById.get('public.exchange_requests')?.access.join(' ')).toContain('직접 UPDATE / DELETE 권한 없음');
    expect(tableById.get('public.user_books')?.access.join(' ')).toContain('직접 UPDATE / DELETE 권한 없음');
    expect(tableById.get('public.profiles')?.access.join(' ')).toContain('직접 INSERT / UPDATE 불가');
    expect(tableById.get('public.book_journeys')?.access.join(' ')).toContain('직접 INSERT / UPDATE / DELETE 없음');

    for (const tableId of [
      'public.neighborhoods',
      'public.books',
      'public.book_journeys',
    ]) {
      expect(tableById.get(tableId)?.migrationFiles).toContain(
        '0010_harden_sensitive_mutations.sql',
      );
    }
  });
});
