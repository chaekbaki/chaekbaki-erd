-- ============================================================================
-- 원격 대사용 읽기 전용 SQL — 스냅샷 0001–0013 기준
--
-- 원격 Supabase Production main의 SQL Editor에서 실행한다. 모든 문장은 SELECT라
-- 데이터와 스키마를 바꾸지 않는다.
--
-- 1번 쿼리 하나만 실행하면 항목별 expected / actual / result 표가 나온다.
-- result가 모두 OK면 컬럼·CHECK·정책·권한·RPC 속성이 이 스냅샷과 일치한다.
-- DIFF가 나오면 2~4번 상세 쿼리로 원인을 본다. SQL Editor는 마지막 문장의 결과만
-- 보여 주므로 상세 쿼리는 하나씩 골라 실행한다.
--
-- 기대값의 근거
--   * 컬럼·CHECK·정책·RPC: chaekbaki/supabase/migrations 0001~0013 (커밋 64da2de)
--   * 테이블 권한: 테이블 생성 시 Supabase 기본 권한(anon·authenticated에 ALL)을
--     전제로 0010의 REVOKE/GRANT를 적용한 결과. PostgreSQL 17의 MAINTAIN은
--     마이그레이션이 다루지 않으므로 비교에서 뺀다.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. 요약 대사 (이 쿼리 하나로 판정)
-- ----------------------------------------------------------------------------

with
expected_tables(table_name) as (
  values ('profiles'), ('books'), ('user_books'),
         ('neighborhoods'), ('exchange_requests'), ('book_journeys')
),
cols as (
  select c.relname::text as table_name,
         count(*) as column_count,
         string_agg(
           a.attname::text || ' ' || format_type(a.atttypid, a.atttypmod)
             || case when a.attnotnull then ' not null' else '' end,
           ', ' order by a.attname::text collate "C"
         ) as signature
    from pg_attribute as a
    join pg_class as c on c.oid = a.attrelid
    join pg_namespace as n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname::text in (select table_name from expected_tables)
     and a.attnum > 0
     and not a.attisdropped
   group by c.relname
),
check_values as (
  select con.conname::text as constraint_name,
         (select string_agg(m[1], ', ' order by ord)
            from regexp_matches(pg_get_constraintdef(con.oid), '''([a-z_]+)''', 'g')
                 with ordinality as t(m, ord)) as literal_values
    from pg_constraint as con
   where con.conrelid in ('public.exchange_requests'::regclass, 'public.user_books'::regclass)
     and con.contype = 'c'
),
dml_privileges(privilege_type) as (
  values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),
         ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')
),
expected_rpcs(proname, expected) as (
  values
    ('register_book',
     'register_book(p_isbn text, p_title text, p_author text, p_publisher text, p_cover_url text, p_neighborhood_id text, p_condition_grade text, p_short_review text) -> void | definer=true | config=search_path="" | execute=authenticated'),
    ('accept_exchange_request',
     'accept_exchange_request(p_request_id uuid, p_selected_book_id uuid) -> void | definer=true | config=search_path="" | execute=authenticated'),
    ('reject_exchange_request',
     'reject_exchange_request(p_request_id uuid) -> void | definer=true | config=search_path="" | execute=authenticated'),
    ('complete_exchange',
     'complete_exchange(p_request_id uuid) -> text | definer=true | config=search_path="" | execute=authenticated'),
    ('withdraw_exchange_request',
     'withdraw_exchange_request(p_request_id uuid) -> void | definer=true | config=search_path="" | execute=authenticated'),
    ('cancel_exchange',
     'cancel_exchange(p_request_id uuid) -> void | definer=true | config=search_path="" | execute=authenticated')
),
checks(item, expected, actual) as (
  select '01 schema_migrations 최신 행',
         '20261207120000 exchange_two_sided_completion',
         (select sm.version || ' ' || coalesce(sm.name, '')
            from supabase_migrations.schema_migrations as sm
           order by sm.version desc
           limit 1)

  union all
  select '02 public 컬럼 수 (6개 테이블)', '52',
         (select sum(column_count)::text from cols)

  union all
  select '03 컬럼 ' || e.table_name, e.signature,
         (select cols.signature from cols where cols.table_name = e.table_name)
    from (values
      ('book_journeys',
       'book_id uuid not null, created_at timestamp with time zone not null, event_type text not null, id uuid not null, neighborhood_id text not null, note text not null, order_index integer not null, user_id uuid'),
      ('books',
       'author text not null, cover_url text not null, created_at timestamp with time zone not null, isbn text not null, publisher text not null, title text not null'),
      ('exchange_requests',
       'completed_at timestamp with time zone, created_at timestamp with time zone not null, id uuid not null, message text not null, receiver_completed_at timestamp with time zone, receiver_user_id uuid not null, requested_book_id uuid not null, requester_completed_at timestamp with time zone, requester_user_id uuid not null, selected_book_id uuid, status text not null'),
      ('neighborhoods',
       'created_at timestamp with time zone, district text, id text not null, latitude double precision, longitude double precision, name text not null, provider text not null, provider_code text, updated_at timestamp with time zone'),
      ('profiles',
       'created_at timestamp with time zone not null, id uuid not null, manner_score numeric(2,1), neighborhood_id text, nickname text not null, profile_image_url text, review_count integer not null, updated_at timestamp with time zone not null'),
      ('user_books',
       'condition_grade text not null, created_at timestamp with time zone not null, id uuid not null, is_visible boolean not null, isbn text not null, neighborhood_id text not null, owner_user_id uuid not null, short_review text not null, status text not null, updated_at timestamp with time zone not null')
    ) as e(table_name, signature)

  union all
  select '04 RLS 활성 테이블 수', '6',
         (select count(*)::text
            from pg_class as c
            join pg_namespace as n on n.oid = c.relnamespace
           where n.nspname = 'public'
             and c.relname::text in (select table_name from expected_tables)
             and c.relrowsecurity)

  union all
  select '05 CHECK 제약 이름 ' || e.table_name, e.names,
         (select string_agg(con.conname::text, ', ' order by con.conname::text collate "C")
            from pg_constraint as con
           where con.conrelid = ('public.' || e.table_name)::regclass
             and con.contype = 'c')
    from (values
      ('exchange_requests',
       'exchange_requests_completed_at_sync, exchange_requests_completion_marks, exchange_requests_no_self_exchange, exchange_requests_progress_has_selection, exchange_requests_requested_has_no_selection, exchange_requests_status_check'),
      ('user_books',
       'user_books_condition_grade_check, user_books_grade_x_ended, user_books_status_check')
    ) as e(table_name, names)

  union all
  select '06 CHECK 값 ' || e.constraint_name, e.literal_values,
         (select cv.literal_values from check_values as cv
           where cv.constraint_name = e.constraint_name)
    from (values
      ('exchange_requests_status_check', 'requested, in_progress, completed, rejected, canceled'),
      ('exchange_requests_progress_has_selection', 'in_progress, completed'),
      ('exchange_requests_completion_marks', 'completed, requested, rejected'),
      ('user_books_status_check', 'traveling, exchanging, resting, ended')
    ) as e(constraint_name, literal_values)

  union all
  select '07 정책 ' || e.table_name, e.policies,
         (select string_agg(
                   p.policyname::text || ' ' || p.cmd || ' ' || array_to_string(p.roles, ','),
                   ', ' order by p.policyname::text collate "C")
            from pg_policies as p
           where p.schemaname = 'public'
             and p.tablename = e.table_name)
    from (values
      ('book_journeys', 'book_journeys_select_all SELECT authenticated'),
      ('books', 'books_insert_auth INSERT authenticated, books_select_all SELECT authenticated'),
      ('exchange_requests', 'exchange_requests_insert_requester INSERT authenticated, exchange_requests_select_participants SELECT authenticated'),
      ('neighborhoods', 'neighborhoods_insert_authenticated INSERT authenticated, neighborhoods_select_all SELECT authenticated, neighborhoods_update_authenticated UPDATE authenticated'),
      ('profiles', 'profiles_insert_self INSERT authenticated, profiles_select_all SELECT authenticated, profiles_update_self UPDATE authenticated'),
      ('user_books', 'user_books_insert_self INSERT authenticated, user_books_select_all SELECT authenticated')
    ) as e(table_name, policies)

  union all
  select '08 테이블 권한 ' || e.grantee || ' ' || e.table_name, e.privileges,
         coalesce(
           (select string_agg(g.privilege_type, ', ' order by g.privilege_type collate "C")
              from information_schema.role_table_grants as g
             where g.table_schema = 'public'
               and g.table_name = e.table_name
               and g.grantee = e.grantee
               and g.privilege_type in (select privilege_type from dml_privileges)),
           '(없음)')
    from (values
      ('authenticated', 'book_journeys', 'SELECT'),
      ('authenticated', 'books', 'INSERT, SELECT'),
      ('authenticated', 'exchange_requests', 'SELECT'),
      ('authenticated', 'neighborhoods', 'INSERT, SELECT, UPDATE'),
      ('authenticated', 'profiles', 'SELECT'),
      ('authenticated', 'user_books', 'INSERT, SELECT'),
      ('anon', 'book_journeys', 'SELECT'),
      ('anon', 'books', 'INSERT, SELECT'),
      ('anon', 'exchange_requests', '(없음)'),
      ('anon', 'neighborhoods', 'INSERT, SELECT, UPDATE'),
      ('anon', 'profiles', 'SELECT'),
      ('anon', 'user_books', 'INSERT, SELECT')
    ) as e(grantee, table_name, privileges)

  union all
  select '09 컬럼 권한 ' || e.grantee || ' ' || e.privilege_type || ' ' || e.table_name, e.columns,
         coalesce(
           (select string_agg(cp.column_name::text, ', ' order by cp.column_name::text collate "C")
              from information_schema.column_privileges as cp
             where cp.table_schema = 'public'
               and cp.table_name = e.table_name
               and cp.grantee = e.grantee
               and cp.privilege_type = e.privilege_type),
           '(없음)')
    from (values
      ('authenticated', 'INSERT', 'exchange_requests', 'message, receiver_user_id, requested_book_id, requester_user_id'),
      ('authenticated', 'INSERT', 'profiles', 'id, neighborhood_id, nickname, profile_image_url'),
      ('authenticated', 'UPDATE', 'profiles', 'neighborhood_id, nickname, profile_image_url'),
      ('anon', 'INSERT', 'exchange_requests', '(없음)'),
      ('anon', 'INSERT', 'profiles', '(없음)'),
      ('anon', 'UPDATE', 'profiles', '(없음)')
    ) as e(grantee, privilege_type, table_name, columns)

  union all
  select '10 RPC ' || e.proname, e.expected,
         (select string_agg(
                   p.proname::text || '(' || pg_get_function_identity_arguments(p.oid) || ') -> '
                     || pg_get_function_result(p.oid)
                     || ' | definer=' || p.prosecdef::text
                     || ' | config=' || coalesce(array_to_string(p.proconfig, ';'), '(없음)')
                     || ' | execute=' || coalesce(
                          (select string_agg(
                                    case when acl.grantee = 0 then 'PUBLIC'
                                         else acl.grantee::regrole::text end,
                                    ',' order by 1)
                             from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as acl
                            where acl.privilege_type = 'EXECUTE'
                              and acl.grantee <> p.proowner),
                          '(없음)'),
                   ' || ')
            from pg_proc as p
            join pg_namespace as n on n.oid = p.pronamespace
           where n.nspname = 'public'
             and p.proname = e.proname)
    from expected_rpcs as e
)
select item,
       expected,
       actual,
       case when expected is not distinct from actual then 'OK' else 'DIFF' end as result
  from checks
 order by item;


-- ----------------------------------------------------------------------------
-- 2. 상세: exchange_requests, user_books의 CHECK 정의 전문
-- ----------------------------------------------------------------------------

select con.conrelid::regclass as table_name,
       con.conname,
       pg_get_constraintdef(con.oid) as definition
  from pg_constraint as con
 where con.conrelid in ('public.exchange_requests'::regclass, 'public.user_books'::regclass)
   and con.contype = 'c'
 order by 1, 2;


-- ----------------------------------------------------------------------------
-- 3. 상세: exchange_requests, user_books의 컬럼 DEFAULT와 NULL 여부
-- ----------------------------------------------------------------------------

select table_name, ordinal_position, column_name, data_type, is_nullable, column_default
  from information_schema.columns
 where table_schema = 'public'
   and table_name in ('exchange_requests', 'user_books')
 order by table_name, ordinal_position;


-- ----------------------------------------------------------------------------
-- 4. 상세: 최근 적용된 migration 10건
-- ----------------------------------------------------------------------------

select version, name
  from supabase_migrations.schema_migrations
 order by version desc
 limit 10;
