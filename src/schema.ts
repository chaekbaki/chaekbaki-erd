import type {
  RelationDefinition,
  SchemaSnapshot,
  TableDefinition,
} from './types';

const migrationFiles = [
  '0001_user_profiles.sql',
  '0002_profiles_neighborhood_optional.sql',
  '0003_books.sql',
  '0004_profiles_neighborhood_id.sql',
  '0005_user_books_neighborhood_id.sql',
  '0006_exchange_requests.sql',
  '0007_book_journeys.sql',
  '0008_complete_exchange_rpc.sql',
  '0009_user_books_is_visible.sql',
  '0010_harden_sensitive_mutations.sql',
  '0011_register_book_rpc.sql',
  '0012_accept_reject_exchange_rpc.sql',
  '0013_exchange_two_sided_completion.sql',
  '0014_exchange_chat.sql',
  '0015_in_app_notifications.sql',
] as const;

export const tables: TableDefinition[] = [
  {
    id: 'auth.users',
    schema: 'auth',
    name: 'users',
    logicalName: 'Supabase 인증 사용자',
    kind: 'external',
    domain: 'identity',
    description:
      'Supabase Auth가 관리하는 외부 테이블입니다. public.profiles의 식별자 관계를 설명하기 위해 참조 컬럼만 표시합니다.',
    migrationFiles: [],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        description: 'Supabase Auth 사용자 식별자. 로컬 public 마이그레이션이 생성하지 않습니다.',
      },
    ],
    access: ['Supabase Auth 관리 영역', '이 뷰어는 auth 스키마 전체를 모델링하지 않음'],
  },
  {
    id: 'public.neighborhoods',
    schema: 'public',
    name: 'neighborhoods',
    logicalName: '동네 카탈로그',
    kind: 'public',
    domain: 'place',
    description:
      '위치 제공자별 행정동 식별자와 표시 이름, 대표 좌표를 보관하는 공용 카탈로그입니다.',
    migrationFiles: [
      '0004_profiles_neighborhood_id.sql',
      '0010_harden_sensitive_mutations.sql',
    ],
    columns: [
      {
        name: 'id',
        type: 'text',
        nullable: false,
        primaryKey: true,
        description: '네임스페이스가 포함된 안정 식별자. 예: kakao:{행정동 코드}.',
      },
      {
        name: 'provider_code',
        type: 'text',
        nullable: true,
        description: '위치 제공자가 부여한 원본 지역 코드.',
      },
      {
        name: 'name',
        type: 'text',
        nullable: false,
        description: '사용자에게 표시하는 동네 이름.',
      },
      {
        name: 'district',
        type: 'text',
        nullable: true,
        description: '상위 행정구역 이름.',
      },
      {
        name: 'latitude',
        type: 'double precision',
        nullable: true,
        description: '동네 대표 위도.',
      },
      {
        name: 'longitude',
        type: 'double precision',
        nullable: true,
        description: '동네 대표 경도.',
      },
      {
        name: 'provider',
        type: 'text',
        nullable: false,
        defaultValue: "'kakao'",
        description: '위치 데이터 제공자.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: true,
        defaultValue: 'now()',
        description: '카탈로그 행 생성 시각. 마이그레이션상 NOT NULL 제약은 없습니다.',
      },
      {
        name: 'updated_at',
        type: 'timestamptz',
        nullable: true,
        defaultValue: 'now()',
        description: '수정 시 trg_neighborhoods_updated_at 트리거가 현재 시각으로 갱신합니다.',
      },
    ],
    indexes: ['neighborhoods_name_idx (name)', 'neighborhoods_district_idx (district)'],
    access: [
      'authenticated: SELECT / INSERT / UPDATE',
      'DELETE 정책 없음',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.profiles',
    schema: 'public',
    name: 'profiles',
    logicalName: '사용자 프로필',
    kind: 'public',
    domain: 'identity',
    description:
      '인증 사용자와 1:1로 연결되는 공개 프로필과 현재 선택 동네, 신뢰도 집계 필드를 저장합니다.',
    migrationFiles: [
      '0001_user_profiles.sql',
      '0002_profiles_neighborhood_optional.sql',
      '0004_profiles_neighborhood_id.sql',
      '0010_harden_sensitive_mutations.sql',
    ],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        foreignKey: { table: 'auth.users', column: 'id', onDelete: 'CASCADE' },
        description: 'auth.users.id와 같은 프로필 식별자. 온보딩 시 프로필 행을 만듭니다.',
      },
      {
        name: 'nickname',
        type: 'text',
        nullable: false,
        unique: true,
        checks: ['char_length(nickname) between 1 and 20'],
        description: '1~20자의 고유 닉네임.',
      },
      {
        name: 'profile_image_url',
        type: 'text',
        nullable: true,
        description: '프로필 이미지 URL.',
      },
      {
        name: 'review_count',
        type: 'integer',
        nullable: false,
        defaultValue: '0',
        description: '후기 수 집계 예약 필드. 현재 마이그레이션에는 이를 갱신하는 후기 트리거가 없습니다.',
      },
      {
        name: 'manner_score',
        type: 'numeric(2,1)',
        nullable: true,
        checks: ['manner_score between 1.0 and 5.0'],
        description: '첫 후기 전에는 NULL인 매너 점수 집계 예약 필드.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '프로필 생성 시각.',
      },
      {
        name: 'updated_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '수정 시 trg_profiles_updated_at 트리거가 현재 시각으로 갱신합니다.',
      },
      {
        name: 'neighborhood_id',
        type: 'text',
        nullable: true,
        foreignKey: {
          table: 'public.neighborhoods',
          column: 'id',
          onDelete: 'SET NULL',
        },
        description: '현재 선택한 동네. 온보딩 직후에는 비어 있을 수 있습니다.',
      },
    ],
    indexes: ['profiles_neighborhood_id_idx (neighborhood_id)'],
    access: [
      'authenticated: 모든 프로필 SELECT',
      'authenticated: 자신의 사용자 입력 컬럼만 INSERT / UPDATE',
      'review_count, manner_score는 anon/authenticated 직접 INSERT / UPDATE 불가',
      'authenticated 직접 DELETE 불가; auth.users 관리자 삭제의 FK cascade는 별도',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.books',
    schema: 'public',
    name: 'books',
    logicalName: '도서 카탈로그',
    kind: 'public',
    domain: 'catalog',
    description:
      'ISBN을 기준으로 여러 사용자 등록분이 공유하는 제목, 저자, 출판사, 표지 메타데이터입니다.',
    migrationFiles: ['0003_books.sql', '0010_harden_sensitive_mutations.sql'],
    columns: [
      {
        name: 'isbn',
        type: 'text',
        nullable: false,
        primaryKey: true,
        description: '정규화된 단일 ISBN. 보통 ISBN-13을 사용합니다.',
      },
      {
        name: 'title',
        type: 'text',
        nullable: false,
        description: '책 제목.',
      },
      {
        name: 'author',
        type: 'text',
        nullable: false,
        defaultValue: "''",
        description: '저자 표시 문자열.',
      },
      {
        name: 'publisher',
        type: 'text',
        nullable: false,
        defaultValue: "''",
        description: '출판사 표시 문자열.',
      },
      {
        name: 'cover_url',
        type: 'text',
        nullable: false,
        defaultValue: "''",
        description: '표지 이미지 URL.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '카탈로그 행 생성 시각.',
      },
    ],
    access: [
      'authenticated: SELECT / INSERT',
      'authenticated: 직접 UPDATE / DELETE 없음',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.user_books',
    schema: 'public',
    name: 'user_books',
    logicalName: '사용자 보유 도서',
    kind: 'public',
    domain: 'catalog',
    description:
      '사용자가 등록한 개별 책의 현재 소유자, 노출 동네, 상태와 소프트 삭제 여부를 저장합니다.',
    migrationFiles: [
      '0003_books.sql',
      '0005_user_books_neighborhood_id.sql',
      '0009_user_books_is_visible.sql',
      '0010_harden_sensitive_mutations.sql',
      '0012_accept_reject_exchange_rpc.sql',
    ],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        defaultValue: 'gen_random_uuid()',
        description: '교환과 여정이 참조하는 개별 책 등록 식별자.',
      },
      {
        name: 'isbn',
        type: 'text',
        nullable: false,
        foreignKey: { table: 'public.books', column: 'isbn', onDelete: 'NO ACTION' },
        description: '공유 도서 카탈로그의 ISBN.',
      },
      {
        name: 'owner_user_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'CASCADE' },
        description: '현재 소유자. 양쪽이 모두 완료하면 complete_exchange가 두 책의 값을 맞바꿉니다.',
      },
      {
        name: 'neighborhood_id',
        type: 'text',
        nullable: false,
        foreignKey: {
          table: 'public.neighborhoods',
          column: 'id',
          onDelete: 'RESTRICT',
          validated: false,
        },
        description: '현재 책이 노출되는 동네. FK는 NOT VALID로 추가되어 기존 행만 미검증입니다.',
      },
      {
        name: 'condition_grade',
        type: 'text',
        nullable: false,
        checks: ["condition_grade in ('a', 'b', 'c', 'd', 'x')"],
        description: '책 상태 등급. x는 교환 불가 상태입니다.',
      },
      {
        name: 'short_review',
        type: 'text',
        nullable: false,
        defaultValue: "''",
        description: '등록자가 남긴 한줄평.',
      },
      {
        name: 'status',
        type: 'text',
        nullable: false,
        defaultValue: "'traveling'",
        checks: ["status in ('traveling', 'exchanging', 'resting', 'ended')"],
        description:
          '책의 현재 여정 상태. 수락하면 두 책이 exchanging이 되고, 완료나 취소 때 traveling으로 돌아옵니다. exchanging 책에는 새 교환 요청을 넣을 수 없습니다.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '개별 책 등록 시각.',
      },
      {
        name: 'updated_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '수정 시 trg_user_books_updated_at 트리거가 현재 시각으로 갱신합니다.',
      },
      {
        name: 'is_visible',
        type: 'boolean',
        nullable: false,
        defaultValue: 'true',
        description: '소프트 삭제 플래그. false면 목록에서 제외하되 교환·여정 이력은 보존합니다.',
      },
    ],
    checks: ["condition_grade <> 'x' or status = 'ended'"],
    indexes: [
      'user_books_owner_idx (owner_user_id)',
      'user_books_neighborhood_id_idx (neighborhood_id)',
    ],
    access: [
      'authenticated: 전체 SELECT',
      'authenticated: 자신의 책 INSERT. 앱 등록 경로는 register_book RPC',
      '직접 INSERT 정책이 남아 있어 registered 여정 없이 등록하거나 status를 임의 값으로 넣을 수 있음',
      'authenticated: 직접 UPDATE / DELETE 권한 없음. status 변경은 교환 RPC 전용, 소프트 삭제는 후속 서버 작업 필요',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.exchange_requests',
    schema: 'public',
    name: 'exchange_requests',
    logicalName: '교환 요청',
    kind: 'public',
    domain: 'exchange',
    description:
      '두 사용자와 두 개별 책을 연결하고 교환 신청의 상태 전이와 사람별 완료 시각을 기록합니다.',
    migrationFiles: [
      '0006_exchange_requests.sql',
      '0010_harden_sensitive_mutations.sql',
      '0013_exchange_two_sided_completion.sql',
      '0015_in_app_notifications.sql',
    ],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        defaultValue: 'gen_random_uuid()',
        description: '교환 요청 식별자.',
      },
      {
        name: 'requester_user_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'CASCADE' },
        description: '교환을 신청한 사용자.',
      },
      {
        name: 'receiver_user_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'CASCADE' },
        description: '요청받은 책의 현재 소유자.',
      },
      {
        name: 'requested_book_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.user_books', column: 'id', onDelete: 'CASCADE' },
        description: '요청자가 받고 싶은 수신자 소유 책.',
      },
      {
        name: 'selected_book_id',
        type: 'uuid',
        nullable: true,
        foreignKey: { table: 'public.user_books', column: 'id', onDelete: 'NO ACTION' },
        description: '수신자가 수락하며 고른 요청자 소유 책. 요청 단계에는 NULL입니다.',
      },
      {
        name: 'message',
        type: 'text',
        nullable: false,
        defaultValue: "''",
        description: '교환 신청 메시지.',
      },
      {
        name: 'status',
        type: 'text',
        nullable: false,
        defaultValue: "'requested'",
        checks: [
          "status in ('requested', 'in_progress', 'completed', 'rejected', 'canceled')",
        ],
        description:
          '교환 요청 상태. requested → in_progress → completed로 진행하고 rejected나 canceled로 끝납니다. 수락하면 바로 in_progress가 됩니다.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '요청 생성 시각.',
      },
      {
        name: 'completed_at',
        type: 'timestamptz',
        nullable: true,
        description: '두 사람이 모두 완료해 교환이 끝난 시각. completed 상태일 때만 존재합니다.',
      },
      {
        name: 'requester_completed_at',
        type: 'timestamptz',
        nullable: true,
        description:
          '요청자가 완료를 누른 시각. complete_exchange가 기록하며, 한쪽만 누른 뒤 취소된 교환에도 남습니다.',
      },
      {
        name: 'receiver_completed_at',
        type: 'timestamptz',
        nullable: true,
        description:
          '수신자가 완료를 누른 시각. complete_exchange가 기록하며, 한쪽만 누른 뒤 취소된 교환에도 남습니다.',
      },
    ],
    checks: [
      'requester_user_id <> receiver_user_id',
      "status <> 'requested' or selected_book_id is null",
      "status not in ('in_progress', 'completed') or selected_book_id is not null",
      "(status = 'completed') = (completed_at is not null)",
      'completion_marks: completed면 두 완료 시각 모두 NOT NULL, requested·rejected면 모두 NULL',
    ],
    indexes: [
      'exchange_requests_requester_idx (requester_user_id)',
      'exchange_requests_receiver_idx (receiver_user_id)',
      'exchange_requests_requested_book_idx (requested_book_id)',
      "exchange_requests_pending_unique (requester_user_id, requested_book_id) where status = 'requested'",
    ],
    access: [
      '교환 당사자만 SELECT',
      'authenticated: 정상 앱의 네 입력 컬럼만 INSERT. 완료 기록 두 열은 INSERT 권한 밖',
      "INSERT는 requested·선택 없음·완료 시각 없음과 요청 책의 소유자·traveling·visible을 검증",
      'authenticated: 직접 UPDATE / DELETE 권한 없음. 상태 전이는 수락·거절·완료·거두기·취소 RPC 전용',
      'AFTER INSERT OR UPDATE 트리거 exchange_requests_notify가 요청 생성과 상태 변화 때 같은 트랜잭션에서 상대방 몫 알림을 만듦. 알림을 못 만들면 교환 변경도 취소됨',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.book_journeys',
    schema: 'public',
    name: 'book_journeys',
    logicalName: '책 여정 이벤트',
    kind: 'public',
    domain: 'journey',
    description:
      '책 한 권의 과거 소유자와 동네를 이벤트 시점 값으로 보존하는 append-only 여정 로그입니다.',
    migrationFiles: [
      '0007_book_journeys.sql',
      '0010_harden_sensitive_mutations.sql',
    ],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        defaultValue: 'gen_random_uuid()',
        description: '여정 이벤트 식별자.',
      },
      {
        name: 'book_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.user_books', column: 'id', onDelete: 'CASCADE' },
        description: '여정을 기록하는 개별 책.',
      },
      {
        name: 'user_id',
        type: 'uuid',
        nullable: true,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'SET NULL' },
        description: '이벤트 시점 사용자. 탈퇴한 사용자의 이벤트는 NULL로 남습니다.',
      },
      {
        name: 'neighborhood_id',
        type: 'text',
        nullable: false,
        foreignKey: { table: 'public.neighborhoods', column: 'id', onDelete: 'RESTRICT' },
        description: '이벤트 시점 동네 스냅샷.',
      },
      {
        name: 'order_index',
        type: 'integer',
        nullable: false,
        checks: ['order_index >= 1'],
        description: '책별 1부터 시작하는 순번. insert 전에 서버 트리거가 채웁니다.',
      },
      {
        name: 'event_type',
        type: 'text',
        nullable: false,
        checks: ["event_type in ('registered', 'exchanged', 'resting', 'ended')"],
        description: '책 여정에서 일어난 이벤트 종류.',
      },
      {
        name: 'note',
        type: 'text',
        nullable: false,
        defaultValue: "''",
        description: '이벤트에 덧붙이는 설명.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '이벤트 기록 시각.',
      },
    ],
    checks: ['unique (book_id, order_index)', "책별 event_type = 'registered'는 최대 1건"],
    indexes: [
      'book_journeys_user_idx (user_id)',
      "book_journeys_registered_once (book_id) where event_type = 'registered'",
    ],
    access: [
      'authenticated: 전체 SELECT',
      'authenticated: 직접 INSERT / UPDATE / DELETE 없음',
      'append 경로는 register_book의 registered, complete_exchange의 exchanged 두 가지',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.chat_messages',
    schema: 'public',
    name: 'chat_messages',
    logicalName: '채팅 메시지',
    kind: 'public',
    domain: 'chat',
    description:
      '교환 하나를 방으로 삼아 두 당사자가 주고받은 메시지를 보관합니다. 방은 따로 저장하지 않고, 수락된 적 있는 교환(selected_book_id가 있는 교환)이 곧 방입니다.',
    migrationFiles: ['0014_exchange_chat.sql'],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        defaultValue: 'gen_random_uuid()',
        description: '메시지 식별자. 같은 방 안의 순서는 (created_at, id)로 정합니다.',
      },
      {
        name: 'exchange_request_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.exchange_requests', column: 'id', onDelete: 'CASCADE' },
        description: '메시지가 속한 방, 곧 수락된 교환.',
      },
      {
        name: 'sender_user_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'CASCADE' },
        description: '보낸 사람. send_chat_message가 auth.uid()로 채웁니다.',
      },
      {
        name: 'client_message_id',
        type: 'uuid',
        nullable: false,
        description:
          '앱이 메시지마다 만드는 고유 값. 응답을 못 받고 다시 보내도 메시지가 한 건만 남게 합니다.',
      },
      {
        name: 'body',
        type: 'text',
        nullable: false,
        checks: ['char_length(body) between 1 and 1000'],
        description:
          '메시지 본문. 앞뒤 공백을 뺀 값을 저장하고, 글자 수는 앱과 같게 코드 포인트로 셉니다.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '저장 시각. 트랜잭션 시작 시각이라 커밋 순서와 드물게 다를 수 있습니다.',
      },
    ],
    checks: ['unique (sender_user_id, client_message_id)'],
    indexes: ['chat_messages_room_order_idx (exchange_request_id, created_at, id)'],
    access: [
      '방의 두 당사자만 SELECT. 끝난 방(completed, 수락 뒤 canceled)도 계속 읽음',
      'authenticated: 직접 INSERT / UPDATE / DELETE 권한 없음. 보내기는 send_chat_message 전용',
      'supabase_realtime publication에 포함. Realtime INSERT 이벤트도 같은 SELECT 정책을 따름',
      'Realtime DELETE 이벤트에는 RLS가 적용되지 않아 지워진 행의 id가 다른 구독자에게 갈 수 있음. 메시지는 교환이 지워질 때 cascade로만 지워짐',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.chat_read_states',
    schema: 'public',
    name: 'chat_read_states',
    logicalName: '채팅 읽음 위치',
    kind: 'public',
    domain: 'chat',
    description:
      '사용자가 방마다 어디까지 읽었는지 기록합니다. 방과 사용자 쌍마다 한 행이며, 읽지 않은 수를 세는 기준입니다.',
    migrationFiles: ['0014_exchange_chat.sql'],
    columns: [
      {
        name: 'exchange_request_id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        foreignKey: { table: 'public.exchange_requests', column: 'id', onDelete: 'CASCADE' },
        description: '읽음 위치를 기록한 방.',
      },
      {
        name: 'user_id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'CASCADE' },
        description: '읽은 사람. mark_chat_read가 auth.uid()로 채웁니다.',
      },
      {
        name: 'last_read_message_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.chat_messages', column: 'id', onDelete: 'CASCADE' },
        description: '마지막으로 읽은 메시지.',
      },
      {
        name: 'last_read_created_at',
        type: 'timestamptz',
        nullable: false,
        description:
          '마지막으로 읽은 메시지의 created_at. (last_read_created_at, last_read_message_id)로 메시지 순서와 비교합니다.',
      },
      {
        name: 'updated_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '읽음 위치를 마지막으로 옮긴 시각.',
      },
    ],
    checks: ['primary key (exchange_request_id, user_id)'],
    access: [
      'authenticated: 본인 행만 SELECT',
      'authenticated: 직접 INSERT / UPDATE / DELETE 권한 없음. 기록은 mark_chat_read 전용',
      'RLS 활성화',
    ],
  },
  {
    id: 'public.notifications',
    schema: 'public',
    name: 'notifications',
    logicalName: '앱 안 알림',
    kind: 'public',
    domain: 'notification',
    description:
      '교환 요청이 생기거나 상태가 바뀔 때 exchange_requests_notify 트리거가 같은 트랜잭션에서 상대방 몫으로 쌓는 알림입니다. 0015를 적용할 때 대기 중(requested)인 요청마다 exchange_requested 알림 한 건을 백필했습니다.',
    migrationFiles: ['0015_in_app_notifications.sql'],
    columns: [
      {
        name: 'id',
        type: 'uuid',
        nullable: false,
        primaryKey: true,
        defaultValue: 'gen_random_uuid()',
        description: '알림 식별자.',
      },
      {
        name: 'recipient_user_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.profiles', column: 'id', onDelete: 'CASCADE' },
        description: '알림을 받는 사용자.',
      },
      {
        name: 'kind',
        type: 'text',
        nullable: false,
        checks: [
          "kind in ('exchange_requested', 'exchange_accepted', 'exchange_closed', 'exchange_withdrawn', 'exchange_canceled', 'exchange_canceled_unknown_actor', 'exchange_received_by_counterpart', 'exchange_completed')",
        ],
        description: '알림 종류. 문구는 앱이 kind와 두 저장 값(상대 닉네임, 책 제목)으로 만듭니다.',
      },
      {
        name: 'exchange_request_id',
        type: 'uuid',
        nullable: false,
        foreignKey: { table: 'public.exchange_requests', column: 'id', onDelete: 'CASCADE' },
        description: '알림을 만든 교환.',
      },
      {
        name: 'counterpart_nickname',
        type: 'text',
        nullable: true,
        description: '알림이 생길 때 받는 사람이 본 교환 상대의 닉네임. 이후 바뀌어도 그대로입니다.',
      },
      {
        name: 'book_title',
        type: 'text',
        nullable: true,
        description: '알림이 생길 때의 요청된 책 제목.',
      },
      {
        name: 'created_at',
        type: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        description: '알림이 생긴 시각. 0015 백필로 만든 행은 요청 시각입니다.',
      },
      {
        name: 'read_at',
        type: 'timestamptz',
        nullable: true,
        description: '읽은 시각. NULL이면 안 읽음이며, 안 읽음으로 되돌리는 방법은 없습니다.',
      },
    ],
    checks: ['unique (exchange_request_id, kind, recipient_user_id)'],
    indexes: [
      'notifications_recipient_order_idx (recipient_user_id, created_at desc, id)',
      'notifications_recipient_unread_idx (recipient_user_id) where read_at is null',
    ],
    access: [
      '받는 사람 본인 행만 SELECT',
      'authenticated: 직접 INSERT / UPDATE / DELETE 권한 없음. 행은 exchange_requests_notify 트리거가 만들고, 읽음은 mark_notification_read·mark_all_notifications_read 전용',
      'supabase_realtime publication에 포함. 앱은 받는 사람 조건으로 INSERT 이벤트만 구독',
      'RLS 활성화',
    ],
  },
];

export function deriveRelations(sourceTables: TableDefinition[]): RelationDefinition[] {
  return sourceTables.flatMap((table) =>
    table.columns.flatMap((column) => {
      const foreignKey = column.foreignKey;
      if (!foreignKey) return [];

      return [
        {
          id: `${table.id}.${column.name}->${foreignKey.table}.${foreignKey.column}`,
          source: foreignKey.table,
          target: table.id,
          sourceColumn: foreignKey.column,
          targetColumn: column.name,
          nullable: column.nullable,
          onDelete: foreignKey.onDelete,
          validated: foreignKey.validated !== false,
        },
      ];
    }),
  );
}

const rpcExecuteAuthenticated = 'authenticated 역할만 EXECUTE 가능';
const rpcExecuteNone = 'EXECUTE 권한을 어떤 역할에도 주지 않음';
const rpcSecurityInvoker = 'SECURITY INVOKER, search_path를 빈 값으로 고정';

const rpcSecurityBase = [
  'SECURITY DEFINER, search_path를 빈 값으로 고정',
  rpcExecuteAuthenticated,
];

export const schemaSnapshot: SchemaSnapshot = {
  title: '책바퀴 데이터베이스',
  migrationRange: '0001–0015',
  sourcePath: 'chaekbaki/supabase/migrations',
  generatedFrom: [...migrationFiles],
  sourceCommit: '2fe48f2',
  remote: {
    latestMigration: {
      version: '20261207160000',
      name: 'in_app_notifications',
      checkedAt: '2026-12-07',
      checkedBy:
        '사용자가 SQL Editor에서 0015 파일을 적용하고 마이그레이션 기록을 넣었습니다. 적용 뒤 chaekbaki 워커가 원격을 읽어 0015 객체를 저장소 파일과 맞춰 봤습니다. notifications의 컬럼·제약·인덱스·RLS 정책·권한, exchange_requests_notify 트리거, 알림 함수 4개 본문의 md5, publication, schema_migrations 행이 파일과 같았습니다. 0014 이전 객체는 이때 대사하지 않았습니다.',
    },
    objectsReconciled: false,
    lastObjectReconciliation: {
      verifiedAt: '2026-08-14',
      migrationRange: '0001–0010',
      remoteMigrationVersion: '20260814075500',
      sourceCommit: '1c1c592',
    },
  },
  tables,
  relations: deriveRelations(tables),
  rpcs: [
    {
      id: 'public.register_book',
      name: 'register_book',
      label: '책 등록과 registered 여정',
      signature:
        'public.register_book(p_isbn text, p_title text, p_author text, p_publisher text, p_cover_url text, p_neighborhood_id text, p_condition_grade text, p_short_review text) → void',
      migrationFile: '0011_register_book_rpc.sql',
      description:
        '도서 카탈로그, 개별 책, registered 여정 이벤트를 한 트랜잭션에서 함께 기록합니다. 등록 중간에 실패해도 여정 없는 책이 남지 않습니다.',
      security: [
        ...rpcSecurityBase,
        '소유자를 인자로 받지 않고 auth.uid()로 정함',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        "p_condition_grade가 'a', 'b', 'c', 'd', 'x' 중 하나",
        'p_neighborhood_id가 neighborhoods에 있는 동네',
      ],
      transactionSteps: [
        "등급이 x면 status = 'ended', 아니면 'traveling'으로 정함",
        'books에 ISBN 행을 넣고, 같은 ISBN이 있으면 기존 행을 그대로 씀',
        '호출자 소유의 user_books 행을 만듦',
        "새 책에 event_type = 'registered' 여정 이벤트를 append",
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: '22023', meaning: '허용하지 않는 상태 등급' },
      ],
      notes: [
        '같은 ISBN이 이미 있으면 넘긴 제목·저자·출판사·표지는 반영하지 않음',
        '그 밖의 FK·NOT NULL 위반은 PostgreSQL 기본 SQLSTATE로 실패함',
      ],
      risks: [
        'user_books 직접 INSERT 정책이 남아 있어 이 RPC를 거치지 않는 등록 경로가 열려 있음',
      ],
    },
    {
      id: 'public.accept_exchange_request',
      name: 'accept_exchange_request',
      label: '교환 수락, 바로 진행',
      signature:
        'public.accept_exchange_request(p_request_id uuid, p_selected_book_id uuid) → void',
      migrationFile: '0012_accept_reject_exchange_rpc.sql · 0013_exchange_two_sided_completion.sql',
      description:
        '수신자가 요청자의 책 한 권을 골라 교환을 수락합니다. 요청은 바로 in_progress가 되고, 두 책은 exchanging으로 묶입니다.',
      security: [
        ...rpcSecurityBase,
        '수신자만 호출 가능. 요청자는 자기 요청을 수락할 수 없음',
        '잠근 두 책의 현재 소유자·상태·노출 여부를 함수 내부에서 재검증',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        'p_selected_book_id가 NULL이 아님',
        '요청이 존재하고 호출자가 receiver임',
        "status = 'requested'",
        '고른 책이 요청된 책과 다른 행',
        '요청된 책은 호출자, 고른 책은 requester의 현재 소유',
        '두 책 모두 traveling이며 visible',
      ],
      transactionSteps: [
        '대상 요청과 두 책에 걸린 대기 요청을 id 순서로 함께 잠금',
        '두 책을 UUID 순서로 잠그고 소유자·상태·노출 여부를 재검증',
        "요청을 status = 'in_progress', selected_book_id = 고른 책으로 갱신",
        "두 책을 status = 'exchanging'으로 갱신",
        '요청된 책에 수락자 앞으로 온 대기 요청과 고른 책에 요청자 앞으로 온 대기 요청을 rejected로 마감',
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '요청이 끝남. 없는 요청, 수신자 아님, requested 아님, 요청된 책이 더는 내 책이 아님' },
        { sqlstate: '55000', meaning: '고른 책을 쓸 수 없음. 비었거나 요청된 책과 같거나 교환 불가' },
        { sqlstate: '55006', meaning: '요청된 책(내 책)이 지금 교환 불가' },
        { sqlstate: '40001', meaning: '두 책 예약 실패' },
      ],
      notes: [
        '요청자 최종 확인 단계는 없음',
        '0012 SQLSTATE 규약을 따르며, 같은 코드라도 0013 규약의 세 RPC와 뜻이 다름',
      ],
      risks: [
        '요청 INSERT의 RLS 검사는 책을 잠그지 않아 수락 커밋 직전에 들어온 요청은 마감을 비껴갈 수 있음. 완료 때 한 번 더 마감함',
      ],
    },
    {
      id: 'public.reject_exchange_request',
      name: 'reject_exchange_request',
      label: '받은 요청 거절',
      signature: 'public.reject_exchange_request(p_request_id uuid) → void',
      migrationFile: '0012_accept_reject_exchange_rpc.sql',
      description:
        '수신자가 대기 중인 요청을 거절합니다. 책 상태는 확인하지도 바꾸지도 않습니다.',
      security: [...rpcSecurityBase, '수신자만 호출 가능'],
      preconditions: [
        '호출자가 인증되어 있음',
        '요청이 존재하고 호출자가 receiver임',
        "status = 'requested'",
      ],
      transactionSteps: [
        '요청 행을 잠금',
        "요청을 status = 'rejected'로 갱신",
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '요청이 끝남. 없는 요청, 수신자 아님, requested 아님' },
      ],
      notes: [
        '대상 책이 내려가도 거절할 수 있도록 책 가용성을 검사하지 않음',
        '0012 SQLSTATE 규약을 따름',
      ],
      risks: [],
    },
    {
      id: 'public.complete_exchange',
      name: 'complete_exchange',
      label: '양쪽 완료, 원자적 소유권 교환',
      signature: 'public.complete_exchange(p_request_id uuid) → text',
      migrationFile:
        '0008_complete_exchange_rpc.sql · 0010_harden_sensitive_mutations.sql · 0012_accept_reject_exchange_rpc.sql · 0013_exchange_two_sided_completion.sql',
      description:
        "두 당사자가 각자 부릅니다. 첫 호출은 호출자의 완료 시각만 남기고 'in_progress'를 돌려줍니다. 두 번째 호출이 소유권 교환, 여정 기록, 완료 처리를 한 트랜잭션에서 마치고 'completed'를 돌려줍니다.",
      security: [
        ...rpcSecurityBase,
        'RLS 우회에 대비해 함수 내부에서 호출자가 교환 당사자인지 재검증',
        '잠근 두 책의 현재 소유자·상태·노출 여부를 함수 내부에서 재검증',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        '요청이 존재하고 호출자가 requester 또는 receiver임',
        "status = 'in_progress'. completed면 바꾸지 않고 'completed' 반환",
        '두 번째 호출 시 selected_book_id가 있고 requested_book과 다른 행',
        '두 번째 호출 시 requested 책은 receiver, selected 책은 requester의 현재 소유',
        '두 번째 호출 시 두 책 모두 exchanging이며 visible',
      ],
      transactionSteps: [
        '요청 행을 잠가 두 사람의 동시 호출을 줄 세움',
        '호출자 쪽 완료 시각(requester_completed_at 또는 receiver_completed_at)이 비어 있으면 기록',
        "한쪽만 기록됐으면 'in_progress'를 반환하고 끝냄",
        '두 사람 모두 기록됐으면 두 책에 걸린 대기 요청과 두 책을 차례로 잠금',
        "두 책의 owner_user_id를 맞바꾸고 status = 'traveling'으로 되돌림",
        '두 책의 이전 주인 앞으로 남은 대기 요청을 rejected로 마감',
        "두 책에 교환 전 동네로 event_type = 'exchanged' 여정 이벤트를 append",
        "요청을 status = 'completed', completed_at = now()로 갱신하고 'completed' 반환",
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '찾을 수 없음. 없는 요청 또는 당사자 아님' },
        { sqlstate: '55000', meaning: 'in_progress 아님' },
        { sqlstate: '23000', meaning: '책 소유·상태 정합성 깨짐' },
        { sqlstate: '40001', meaning: '완료 갱신 중 요청 상태가 바뀜' },
      ],
      notes: [
        '같은 사람이 다시 눌러도 완료 시각을 바꾸지 않음',
        'user_books.neighborhood_id는 교환 완료 시 변경하지 않음',
        '0013에서 반환형이 void에서 text로 바뀌어 함수를 삭제 후 다시 만듦',
        'exchange_reviews 테이블은 현재 마이그레이션에 없음',
        "후기 화면 개방 조건은 exchange_requests.status = 'completed'",
      ],
      risks: [],
    },
    {
      id: 'public.withdraw_exchange_request',
      name: 'withdraw_exchange_request',
      label: '보낸 요청 거두기',
      signature: 'public.withdraw_exchange_request(p_request_id uuid) → void',
      migrationFile: '0013_exchange_two_sided_completion.sql',
      description:
        '요청자가 수락 전의 요청을 거둡니다. 수락 전이라 묶인 책이 없으므로 책 상태는 바꾸지 않습니다.',
      security: [
        ...rpcSecurityBase,
        '요청자만 호출 가능. 수신자에게도 찾을 수 없는 요청으로 응답',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        '요청이 존재하고 호출자가 requester임',
        "status = 'requested'",
      ],
      transactionSteps: [
        '요청 행을 잠금',
        "요청을 status = 'canceled'로 갱신",
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '찾을 수 없음. 없는 요청 또는 요청자 아님' },
        { sqlstate: '55000', meaning: 'requested 아님' },
      ],
      notes: ['수신자의 경로는 reject_exchange_request'],
      risks: [],
    },
    {
      id: 'public.cancel_exchange',
      name: 'cancel_exchange',
      label: '진행 중 교환 취소',
      signature: 'public.cancel_exchange(p_request_id uuid) → void',
      migrationFile: '0013_exchange_two_sided_completion.sql',
      description:
        '당사자 누구나 진행 중인 교환을 취소합니다. 요청을 canceled로 바꾸고 수락 때 묶은 두 책을 traveling으로 되돌립니다.',
      security: [
        ...rpcSecurityBase,
        '당사자만 호출 가능. 당사자가 아니면 찾을 수 없는 요청으로 응답',
        '수락 때 묶은 두 책의 소유자·exchanging 상태가 맞을 때만 되돌림',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        '요청이 존재하고 호출자가 requester 또는 receiver임',
        "status = 'in_progress'. 한쪽이 이미 완료를 눌렀어도 취소 가능",
      ],
      transactionSteps: [
        '요청 행을 잠그고 두 책을 UUID 순서로 잠금',
        "요청을 status = 'canceled'로 갱신",
        "requested 책(receiver 소유)과 selected 책(requester 소유)을 exchanging에서 traveling으로 되돌림",
        '두 책 중 하나라도 조건이 어긋나면 전체를 되돌림',
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '찾을 수 없음. 없는 요청 또는 당사자 아님' },
        { sqlstate: '55000', meaning: 'in_progress 아님' },
        { sqlstate: '23000', meaning: '책 소유·상태 정합성 깨짐' },
      ],
      notes: [
        '이미 남긴 완료 시각은 지우지 않음',
        '수락 때 마감한 다른 요청은 되살리지 않음',
      ],
      risks: [],
    },
    {
      id: 'public.is_chat_room_member',
      name: 'is_chat_room_member',
      label: '채팅방 당사자 판정',
      signature: 'public.is_chat_room_member(p_exchange_request_id uuid) → boolean',
      migrationFile: '0014_exchange_chat.sql',
      description:
        '교환이 채팅방인지와 호출자가 그 방의 당사자인지 함께 판정합니다. 메시지 SELECT 정책과 mark_chat_read가 이 함수를 부릅니다.',
      security: [
        ...rpcSecurityBase,
        '사용자를 인자로 받지 않고 auth.uid()로 판정',
        '메시지 SELECT 정책이 호출자 권한으로 부르므로 authenticated에 EXECUTE가 필요함',
      ],
      preconditions: [
        '오류를 내지 않고 조건이 맞으면 true, 아니면 false를 반환',
        '교환이 존재하고 selected_book_id가 NOT NULL',
        'auth.uid()가 requester 또는 receiver',
      ],
      transactionSteps: [
        'exchange_requests에서 p_exchange_request_id 행을 찾음',
        'selected_book_id가 있고 호출자가 당사자면 true, 아니면 false를 반환',
      ],
      errorCodes: [],
      notes: [
        '교환 상태는 보지 않음. completed, 수락 뒤 canceled 방도 당사자에게는 true',
        'send_chat_message는 이 함수를 부르지 않고 같은 조건을 교환 행을 잠근 채 직접 검사함',
        '직접 호출해도 호출자 자신이 당사자인지만 알 수 있음',
      ],
      risks: [],
    },
    {
      id: 'public.send_chat_message',
      name: 'send_chat_message',
      label: '채팅 메시지 보내기',
      signature:
        'public.send_chat_message(p_exchange_request_id uuid, p_client_message_id uuid, p_body text) → public.chat_messages',
      migrationFile: '0014_exchange_chat.sql',
      description:
        '진행 중인 교환의 당사자가 메시지를 보내고, 저장한 메시지 행을 돌려받습니다. 같은 client_message_id로 다시 보내면 새로 저장하지 않고 앞서 저장한 메시지를 돌려줍니다.',
      security: [
        ...rpcSecurityBase,
        '보낸 사람을 인자로 받지 않고 auth.uid()로 정함. 저장 시각도 함수가 정함',
        'chat_messages에 클라이언트 직접 INSERT 권한이 없어 보내기는 이 함수 전용',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        'p_exchange_request_id와 p_client_message_id가 NULL이 아님',
        '교환이 존재하고 selected_book_id가 있으며 호출자가 requester 또는 receiver임',
        "status = 'in_progress'. 다시 보낸 메시지면 이 검사 전에 저장된 메시지를 반환",
        '앞뒤 공백을 뺀 본문이 1~1,000자',
      ],
      transactionSteps: [
        '(호출자, p_client_message_id)로 저장된 메시지가 있으면 같은 방인지 확인하고 그대로 반환',
        '교환 행을 FOR SHARE로 잠가 취소·완료 RPC와 순서를 맞춤',
        '방·당사자 여부와 in_progress 상태를 검사',
        '본문 앞뒤 공백을 빼고 길이를 검사',
        'chat_messages에 INSERT. (sender_user_id, client_message_id)가 겹치면 건너뜀',
        '동시에 들어온 같은 요청이 먼저 저장했으면 그 행을 다시 읽어 같은 방인지 확인하고 반환',
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '찾을 수 없음. 없는 교환, 수락 전 교환, 당사자 아님' },
        { sqlstate: '55000', meaning: 'in_progress 아님. 완료나 취소로 끝난 방' },
        {
          sqlstate: '22023',
          meaning: '잘못된 입력. 교환·client_message_id 누락, 빈 글, 1,000자 초과, 다른 방에서 쓴 client_message_id',
        },
      ],
      notes: [
        '끝난 방에는 보낼 수 없지만 당사자는 계속 읽음',
        '메시지 순서는 (created_at, id)',
      ],
      risks: [
        'created_at은 트랜잭션 시작 시각이라, 교환 행 잠금을 기다리는 사이 상대 메시지가 먼저 저장되면 순서가 뒤바뀜. 상대가 이미 뒤쪽 메시지까지 읽었다면 그 메시지는 읽지 않은 수에 들지 않음',
      ],
    },
    {
      id: 'public.mark_chat_read',
      name: 'mark_chat_read',
      label: '읽음 위치 기록',
      signature: 'public.mark_chat_read(p_exchange_request_id uuid, p_message_id uuid) → void',
      migrationFile: '0014_exchange_chat.sql',
      description:
        '호출자가 방에서 어디까지 읽었는지 기록합니다. 본인 행만 쓰고, 읽음 위치는 (created_at, id) 순서로 앞으로만 옮깁니다.',
      security: [
        ...rpcSecurityBase,
        '사용자를 인자로 받지 않고 auth.uid() 행만 씀',
        'chat_read_states에 클라이언트 직접 쓰기 권한이 없어 읽음 기록은 이 함수 전용',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        'is_chat_room_member(p_exchange_request_id)가 true',
        'p_message_id가 같은 방의 메시지',
      ],
      transactionSteps: [
        'is_chat_room_member로 방·당사자 여부를 검사',
        '메시지의 created_at을 읽으며 같은 방 메시지인지 확인',
        'chat_read_states에 (방, 호출자) 행을 INSERT',
        '행이 이미 있으면 새 위치가 (created_at, id) 기준으로 더 뒤일 때만 last_read_*와 updated_at을 갱신',
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '찾을 수 없음. 방이 아니거나 당사자 아님' },
        { sqlstate: '22023', meaning: '잘못된 입력. 없는 메시지 또는 다른 방의 메시지' },
      ],
      notes: [
        '앞선 메시지를 넘기면 오류 없이 기존 위치를 유지',
        '끝난 방에서도 기록할 수 있음',
      ],
      risks: [],
    },
    {
      id: 'public.get_my_chat_room_activity',
      name: 'get_my_chat_room_activity',
      label: '내 채팅방 마지막 메시지와 안 읽은 수',
      signature:
        'public.get_my_chat_room_activity() → table(exchange_request_id uuid, last_message_id uuid, last_client_message_id uuid, last_sender_user_id uuid, last_body text, last_created_at timestamptz, unread_count integer)',
      migrationFile: '0014_exchange_chat.sql',
      description:
        '메시지가 하나라도 있는 내 방마다 마지막 메시지와 읽지 않은 수를 돌려줍니다. 호출자 권한으로 돌기 때문에 메시지 SELECT 정책이 범위를 당사자인 방으로 좁힙니다.',
      security: [
        rpcSecurityInvoker,
        rpcExecuteAuthenticated,
        '범위는 함수가 아니라 chat_messages·chat_read_states의 SELECT 정책이 정함',
      ],
      preconditions: [
        'authenticated 역할로 호출. anon에는 EXECUTE 권한이 없음',
      ],
      transactionSteps: [
        '정책이 허락한 메시지 중 방마다 (created_at, id)가 가장 뒤인 메시지를 고름',
        '방마다 상대가 보냈고 내 읽음 위치보다 뒤인 메시지를 셈. 읽음 기록이 없으면 상대 메시지 전부',
        '두 결과를 방 기준으로 합치고, 읽지 않은 메시지가 없으면 0을 반환',
      ],
      errorCodes: [],
      notes: [
        '메시지가 없는 방은 결과에 없음',
        '읽기만 하는 STABLE SQL 함수',
      ],
      risks: [
        '메시지 SELECT 정책이 행마다 is_chat_room_member를 불러 chat_messages 전체를 훑음. 메시지가 많아지면 내 방을 먼저 고르는 형태로 바꿔야 함',
      ],
    },
    {
      id: 'public.insert_exchange_notification',
      name: 'insert_exchange_notification',
      label: '알림 한 건 넣기',
      signature:
        'public.insert_exchange_notification(p_exchange public.exchange_requests, p_recipient uuid, p_kind text, p_created_at timestamptz) → void',
      migrationFile: '0015_in_app_notifications.sql',
      description:
        '받는 사람 몫 알림 한 건을 notifications에 넣습니다. 트리거 함수와 0015 백필만 부릅니다.',
      security: [
        'SECURITY DEFINER, search_path를 빈 값으로 고정',
        rpcExecuteNone,
        '클라이언트가 직접 부를 수 없고, notify_exchange_request_change와 0015 백필만 씀',
      ],
      preconditions: [
        '호출하는 쪽이 p_recipient를 교환의 요청자나 받는 사람으로 넘김. 함수는 이를 검증하지 않음',
        'p_kind가 notifications_kind_check의 8개 kind 중 하나임. 아니면 CHECK 위반',
      ],
      transactionSteps: [
        '받는 사람이 요청자면 받는 사람(receiver)을, 아니면 요청자를 상대로 정함',
        'profiles에서 상대 닉네임을, user_books·books에서 요청된 책 제목을 읽음',
        'notifications에 INSERT. (exchange_request_id, kind, recipient_user_id)가 겹치면 건너뜀',
      ],
      errorCodes: [],
      notes: [
        '닉네임이나 책 제목을 찾지 못하면 그 열은 NULL로 저장됨',
        '자체로 오류를 내지 않음. 호출한 트리거 안에서 실패하면 교환 변경도 취소됨',
      ],
      risks: [],
    },
    {
      id: 'public.notify_exchange_request_change',
      name: 'notify_exchange_request_change',
      label: '교환 변경 알림 트리거',
      signature: 'public.notify_exchange_request_change() → trigger',
      migrationFile: '0015_in_app_notifications.sql',
      description:
        '교환 요청이 생기거나 바뀔 때 상대방 몫 알림을 만듭니다. exchange_requests_notify 트리거(AFTER INSERT OR UPDATE, FOR EACH ROW)로만 실행됩니다.',
      security: [
        'SECURITY DEFINER, search_path를 빈 값으로 고정',
        rpcExecuteNone,
        '요청 INSERT가 클라이언트 권한으로 들어와도 알림 테이블에 써야 해서 DEFINER로 돎',
        '행위자는 인자가 아니라 auth.uid()로 정함',
      ],
      preconditions: [
        'exchange_requests_notify 트리거로만 실행됨. 직접 호출 경로가 없음',
        '행위자는 auth.uid()이며 세션이 없어도 오류를 내지 않음',
      ],
      transactionSteps: [
        'requested로 INSERT되면 받는 사람에게 exchange_requested',
        'requested → in_progress면 요청자에게 exchange_accepted',
        'requested → rejected면 요청자에게 exchange_closed. 거절과 수락·완료 때 마감 모두 해당',
        'requested → canceled면 받는 사람에게 exchange_withdrawn',
        'in_progress → canceled이고 행위자가 당사자면 취소하지 않은 쪽에게 exchange_canceled',
        'in_progress → canceled이고 행위자가 당사자가 아니면 두 사람에게 exchange_canceled_unknown_actor',
        'in_progress → completed면 두 사람에게 exchange_completed',
        'in_progress 그대로에서 비어 있던 두 완료 시각 중 하나만 채워지면 아직 누르지 않은 쪽에게 exchange_received_by_counterpart',
      ],
      errorCodes: [],
      notes: [
        '상태가 그대로이고 다른 값만 바뀌면 알림 없음. 첫 받았어요만 예외',
        '두 번째 받았어요의 중간 단계(두 시각이 모두 채워졌지만 아직 in_progress)는 알림 없음. 곧이은 완료 알림만 생김',
        '같은 (교환, kind, 받는 사람) 알림은 한 건만 두고 이미 있으면 건너뜀',
        '알림을 만들지 못하면 같은 트랜잭션의 교환 변경도 취소됨',
      ],
      risks: [],
    },
    {
      id: 'public.mark_notification_read',
      name: 'mark_notification_read',
      label: '알림 한 건 읽음 처리',
      signature: 'public.mark_notification_read(p_notification_id uuid) → void',
      migrationFile: '0015_in_app_notifications.sql',
      description: '내 알림 한 건에 읽은 시각을 기록합니다.',
      security: [
        ...rpcSecurityBase,
        '사용자를 인자로 받지 않고 auth.uid()의 알림만 바꿈',
        'notifications에 클라이언트 직접 UPDATE 권한이 없어 읽음 처리는 이 함수와 mark_all_notifications_read 전용',
      ],
      preconditions: [
        '호출자가 인증되어 있음',
        '알림이 존재하고 받는 사람이 호출자임',
      ],
      transactionSteps: [
        '호출자 본인의 안 읽은 알림이면 read_at을 현재 시각으로 갱신',
        '갱신된 행이 없고 그 id가 호출자의 알림도 아니면 P0002를 냄',
      ],
      errorCodes: [
        { sqlstate: '28000', meaning: '세션 없음' },
        { sqlstate: 'P0002', meaning: '내 알림이 아님. 없는 id 포함' },
      ],
      notes: [
        '이미 읽은 알림은 오류 없이 그대로 둠',
        '읽은 알림을 안 읽음으로 되돌리는 방법은 없음',
      ],
      risks: [],
    },
    {
      id: 'public.mark_all_notifications_read',
      name: 'mark_all_notifications_read',
      label: '내 알림 모두 읽음 처리',
      signature: 'public.mark_all_notifications_read() → void',
      migrationFile: '0015_in_app_notifications.sql',
      description: '내 안 읽은 알림 전부에 읽은 시각을 기록합니다.',
      security: [
        ...rpcSecurityBase,
        '사용자를 인자로 받지 않고 auth.uid()의 알림만 바꿈',
        'notifications에 클라이언트 직접 UPDATE 권한이 없어 읽음 처리는 이 함수와 mark_notification_read 전용',
      ],
      preconditions: ['호출자가 인증되어 있음'],
      transactionSteps: [
        '호출자가 받는 사람이고 read_at이 NULL인 알림 전부의 read_at을 현재 시각으로 갱신',
      ],
      errorCodes: [{ sqlstate: '28000', meaning: '세션 없음' }],
      notes: [
        '안 읽은 알림이 없어도 오류 없이 끝남',
        '이미 읽은 알림은 그대로 둠',
      ],
      risks: [],
    },
  ],
};

export const tableById = new Map(tables.map((table) => [table.id, table]));

export const publicTables = tables.filter((table) => table.kind === 'public');
