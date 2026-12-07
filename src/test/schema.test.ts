import { describe, expect, it } from 'vitest';
import { publicTables, schemaSnapshot, tableById } from '../schema';
import { createFallbackLayout } from '../lib/layout';

describe('migration-defined schema snapshot', () => {
  it('contains exactly the nine public tables created by migrations 0001-0015', () => {
    expect(publicTables.map((table) => table.name).sort()).toEqual([
      'book_journeys',
      'books',
      'chat_messages',
      'chat_read_states',
      'exchange_requests',
      'neighborhoods',
      'notifications',
      'profiles',
      'user_books',
    ]);
  });

  it('contains all 71 public columns after the clean install', () => {
    const columnCount = publicTables.reduce(
      (count, table) => count + table.columns.length,
      0,
    );
    expect(columnCount).toBe(71);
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

  it('keeps every FK endpoint resolvable and exposes all 19 relationships', () => {
    expect(schemaSnapshot.relations).toHaveLength(19);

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

  it('documents the fourteen RPCs defined by migrations 0008-0015', () => {
    expect(schemaSnapshot.rpcs.map((rpc) => rpc.signature)).toEqual([
      'public.register_book(p_isbn text, p_title text, p_author text, p_publisher text, p_cover_url text, p_neighborhood_id text, p_condition_grade text, p_short_review text) → void',
      'public.accept_exchange_request(p_request_id uuid, p_selected_book_id uuid) → void',
      'public.reject_exchange_request(p_request_id uuid) → void',
      'public.complete_exchange(p_request_id uuid) → text',
      'public.withdraw_exchange_request(p_request_id uuid) → void',
      'public.cancel_exchange(p_request_id uuid) → void',
      'public.is_chat_room_member(p_exchange_request_id uuid) → boolean',
      'public.send_chat_message(p_exchange_request_id uuid, p_client_message_id uuid, p_body text) → public.chat_messages',
      'public.mark_chat_read(p_exchange_request_id uuid, p_message_id uuid) → void',
      'public.get_my_chat_room_activity() → table(exchange_request_id uuid, last_message_id uuid, last_client_message_id uuid, last_sender_user_id uuid, last_body text, last_created_at timestamptz, unread_count integer)',
      'public.insert_exchange_notification(p_exchange public.exchange_requests, p_recipient uuid, p_kind text, p_created_at timestamptz) → void',
      'public.notify_exchange_request_change() → trigger',
      'public.mark_notification_read(p_notification_id uuid) → void',
      'public.mark_all_notifications_read() → void',
    ]);
    expect(new Set(schemaSnapshot.rpcs.map((rpc) => rpc.id)).size).toBe(14);

    const internalRpcIds = [
      'public.insert_exchange_notification',
      'public.notify_exchange_request_change',
    ];

    for (const rpc of schemaSnapshot.rpcs) {
      const securityMode =
        rpc.id === 'public.get_my_chat_room_activity'
          ? 'SECURITY INVOKER, search_path를 빈 값으로 고정'
          : 'SECURITY DEFINER, search_path를 빈 값으로 고정';
      const executeNone = internalRpcIds.includes(rpc.id);

      expect(rpc.id, rpc.id).toBe(`public.${rpc.name}`);
      expect(rpc.security, rpc.id).toContain(securityMode);
      if (executeNone) {
        expect(rpc.security, rpc.id).toContain('EXECUTE 권한을 어떤 역할에도 주지 않음');
        expect(rpc.security, rpc.id).not.toContain('authenticated 역할만 EXECUTE 가능');
      } else {
        expect(rpc.security, rpc.id).toContain('authenticated 역할만 EXECUTE 가능');
        expect(rpc.security, rpc.id).not.toContain('EXECUTE 권한을 어떤 역할에도 주지 않음');
      }
      if (rpc.errorCodes.length > 0) {
        expect(rpc.errorCodes[0], rpc.id).toEqual({ sqlstate: '28000', meaning: '세션 없음' });
      }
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
    expect(codes('public.is_chat_room_member')).toEqual([]);
    expect(codes('public.send_chat_message')).toEqual(['28000', 'P0002', '55000', '22023']);
    expect(codes('public.mark_chat_read')).toEqual(['28000', 'P0002', '22023']);
    expect(codes('public.get_my_chat_room_activity')).toEqual([]);
    expect(codes('public.insert_exchange_notification')).toEqual([]);
    expect(codes('public.notify_exchange_request_change')).toEqual([]);
    expect(codes('public.mark_notification_read')).toEqual(['28000', 'P0002']);
    expect(codes('public.mark_all_notifications_read')).toEqual(['28000']);
  });

  it('describes two-sided completion from migration 0013', () => {
    const completeExchange = schemaSnapshot.rpcs.find((rpc) => rpc.id === 'public.complete_exchange');

    expect(completeExchange?.migrationFile).toContain('0013_exchange_two_sided_completion.sql');
    expect(completeExchange?.transactionSteps.join(' ')).toContain("'in_progress'를 반환");
    expect(completeExchange?.preconditions.join(' ')).toContain('exchanging');
    expect(completeExchange?.notes.join(' ')).toContain('exchange_reviews');
  });

  it('records the remote migration version without claiming object-level reconciliation', () => {
    expect(schemaSnapshot.migrationRange).toBe('0001–0015');
    expect(schemaSnapshot.generatedFrom).toHaveLength(15);
    expect(schemaSnapshot.generatedFrom.at(-1)).toBe('0015_in_app_notifications.sql');
    expect(schemaSnapshot.sourceCommit).toBe('2fe48f2');
    expect(schemaSnapshot.remote.latestMigration).toMatchObject({
      version: '20261207160000',
      name: 'in_app_notifications',
      checkedAt: '2026-12-07',
    });
    expect(schemaSnapshot.remote.latestMigration.checkedBy).toContain(
      '알림 함수 4개 본문의 md5',
    );
    expect(schemaSnapshot.remote.latestMigration.checkedBy).toContain('0014 이전 객체는 이때 대사하지 않았습니다');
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

  it('adds the chat tables from migration 0014 with their exchange relationships', () => {
    const chatMessages = tableById.get('public.chat_messages');
    const chatReadStates = tableById.get('public.chat_read_states');

    expect(chatMessages?.columns.map((column) => column.name)).toEqual([
      'id',
      'exchange_request_id',
      'sender_user_id',
      'client_message_id',
      'body',
      'created_at',
    ]);
    expect(chatReadStates?.columns.map((column) => column.name)).toEqual([
      'exchange_request_id',
      'user_id',
      'last_read_message_id',
      'last_read_created_at',
      'updated_at',
    ]);
    for (const table of [chatMessages, chatReadStates]) {
      expect(table?.columns.every((column) => !column.nullable), table?.id).toBe(true);
      expect(table?.migrationFiles, table?.id).toEqual(['0014_exchange_chat.sql']);
    }

    expect(chatMessages?.columns.find((column) => column.name === 'body')?.checks).toEqual([
      'char_length(body) between 1 and 1000',
    ]);
    expect(chatMessages?.checks).toEqual(['unique (sender_user_id, client_message_id)']);
    expect(chatMessages?.indexes).toEqual([
      'chat_messages_room_order_idx (exchange_request_id, created_at, id)',
    ]);
    expect(
      chatReadStates?.columns.filter((column) => column.primaryKey).map((column) => column.name),
    ).toEqual(['exchange_request_id', 'user_id']);

    const chatRelations = schemaSnapshot.relations
      .filter((relation) => relation.target.startsWith('public.chat_'))
      .map((relation) => `${relation.target}.${relation.targetColumn} -> ${relation.source}.${relation.sourceColumn} ${relation.onDelete}`)
      .sort();
    expect(chatRelations).toEqual([
      'public.chat_messages.exchange_request_id -> public.exchange_requests.id CASCADE',
      'public.chat_messages.sender_user_id -> public.profiles.id CASCADE',
      'public.chat_read_states.exchange_request_id -> public.exchange_requests.id CASCADE',
      'public.chat_read_states.last_read_message_id -> public.chat_messages.id CASCADE',
      'public.chat_read_states.user_id -> public.profiles.id CASCADE',
    ]);
  });

  it('shows the read-only client access and Realtime publication from migration 0014', () => {
    const chatMessagesAccess = tableById.get('public.chat_messages')?.access.join(' ');
    const chatReadStatesAccess = tableById.get('public.chat_read_states')?.access.join(' ');

    expect(chatMessagesAccess).toContain('방의 두 당사자만 SELECT');
    expect(chatMessagesAccess).toContain('직접 INSERT / UPDATE / DELETE 권한 없음');
    expect(chatMessagesAccess).toContain('supabase_realtime publication에 포함');
    expect(chatReadStatesAccess).toContain('본인 행만 SELECT');
    expect(chatReadStatesAccess).toContain('직접 INSERT / UPDATE / DELETE 권한 없음');
    expect(tableById.get('public.exchange_requests')?.migrationFiles).not.toContain(
      '0014_exchange_chat.sql',
    );
  });

  it('adds the notifications table from migration 0015', () => {
    const notifications = tableById.get('public.notifications');
    const kinds = [
      'exchange_requested',
      'exchange_accepted',
      'exchange_closed',
      'exchange_withdrawn',
      'exchange_canceled',
      'exchange_canceled_unknown_actor',
      'exchange_received_by_counterpart',
      'exchange_completed',
    ];

    expect(notifications?.migrationFiles).toEqual(['0015_in_app_notifications.sql']);
    expect(notifications?.columns.map((column) => column.name)).toEqual([
      'id',
      'recipient_user_id',
      'kind',
      'exchange_request_id',
      'counterpart_nickname',
      'book_title',
      'created_at',
      'read_at',
    ]);
    expect(
      notifications?.columns.filter((column) => column.nullable).map((column) => column.name),
    ).toEqual(['counterpart_nickname', 'book_title', 'read_at']);
    expect(notifications?.columns.find((column) => column.name === 'read_at')?.defaultValue).toBeUndefined();
    expect(notifications?.columns.find((column) => column.name === 'kind')?.checks).toEqual([
      `kind in (${kinds.map((kind) => `'${kind}'`).join(', ')})`,
    ]);
    expect(notifications?.checks).toEqual(['unique (exchange_request_id, kind, recipient_user_id)']);
    expect(notifications?.indexes).toEqual([
      'notifications_recipient_order_idx (recipient_user_id, created_at desc, id)',
      'notifications_recipient_unread_idx (recipient_user_id) where read_at is null',
    ]);

    const notificationRelations = schemaSnapshot.relations
      .filter((relation) => relation.target === 'public.notifications')
      .map((relation) => `${relation.target}.${relation.targetColumn} -> ${relation.source}.${relation.sourceColumn} ${relation.onDelete}`)
      .sort();
    expect(notificationRelations).toEqual([
      'public.notifications.exchange_request_id -> public.exchange_requests.id CASCADE',
      'public.notifications.recipient_user_id -> public.profiles.id CASCADE',
    ]);
  });

  it('shows the read-only client access, Realtime publication and trigger from migration 0015', () => {
    const notificationsAccess = tableById.get('public.notifications')?.access.join(' ');
    const exchangeRequests = tableById.get('public.exchange_requests');

    expect(notificationsAccess).toContain('받는 사람 본인 행만 SELECT');
    expect(notificationsAccess).toContain('직접 INSERT / UPDATE / DELETE 권한 없음');
    expect(notificationsAccess).toContain('supabase_realtime publication에 포함');
    expect(exchangeRequests?.migrationFiles).toContain('0015_in_app_notifications.sql');
    expect(exchangeRequests?.access.join(' ')).toContain('exchange_requests_notify');
  });
});
