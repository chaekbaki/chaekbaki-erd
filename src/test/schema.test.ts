import { describe, expect, it } from 'vitest';
import { publicTables, schemaSnapshot, tableById } from '../schema';
import { createFallbackLayout } from '../lib/layout';

describe('migration-defined schema snapshot', () => {
  it('contains exactly the six public tables created by migrations 0001-0010', () => {
    expect(publicTables.map((table) => table.name).sort()).toEqual([
      'book_journeys',
      'books',
      'exchange_requests',
      'neighborhoods',
      'profiles',
      'user_books',
    ]);
  });

  it('contains all 50 public columns after the clean install', () => {
    const columnCount = publicTables.reduce(
      (count, table) => count + table.columns.length,
      0,
    );
    expect(columnCount).toBe(50);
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

  it('documents complete_exchange as the only current RPC', () => {
    expect(schemaSnapshot.rpcs).toHaveLength(1);
    expect(schemaSnapshot.rpcs[0].signature).toBe(
      'public.complete_exchange(p_request_id uuid) → void',
    );
    expect(schemaSnapshot.rpcs[0].notes.join(' ')).toContain('exchange_reviews');
    expect(schemaSnapshot.rpcs[0].security.join(' ')).toContain('현재 소유자');
    expect(schemaSnapshot.rpcs[0].risks).toHaveLength(2);
  });

  it('records the one-off remote verification of migration 0010', () => {
    expect(schemaSnapshot.migrationRange).toBe('0001–0010');
    expect(schemaSnapshot.generatedFrom).toHaveLength(10);
    expect(schemaSnapshot.remoteVerified).toBe(true);
    expect(schemaSnapshot.remoteVerifiedAt).toBe('2026-08-14');
    expect(schemaSnapshot.remoteMigrationVersion).toBe('20260814075500');
    expect(schemaSnapshot.sourceCommit).toBe('1c1c592');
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
