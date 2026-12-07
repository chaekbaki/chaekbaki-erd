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

const rpcSecurityBase = [
  'SECURITY DEFINER, search_path를 빈 값으로 고정',
  'authenticated 역할만 EXECUTE 가능',
];

export const schemaSnapshot: SchemaSnapshot = {
  title: '책바퀴 데이터베이스',
  migrationRange: '0001–0013',
  sourcePath: 'chaekbaki/supabase/migrations',
  generatedFrom: [...migrationFiles],
  sourceCommit: '64da2de',
  remote: {
    latestMigration: {
      version: '20261207120000',
      name: 'exchange_two_sided_completion',
      checkedAt: '2026-12-07',
      checkedBy:
        '사용자가 SQL Editor에서 저장소의 0013 파일을 그대로 한 트랜잭션으로 실행해 적용했고, schema_migrations 최신 행으로 확인했습니다.',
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
  ],
};

export const tableById = new Map(tables.map((table) => [table.id, table]));

export const publicTables = tables.filter((table) => table.kind === 'public');
