# chaekbaki-erd

책바퀴 데이터베이스를 브라우저에서 탐색하는 조회 전용 ERD입니다. 서버나 데이터베이스 연결 없이 GitHub Pages의 정적 파일만으로 동작합니다.

## 스키마 기준

화면의 원본은 `chaekbaki/supabase/migrations/0001~0015.sql`을 빈 PostgreSQL/Supabase 환경에 순서대로 적용했을 때의 결과입니다. 스냅샷을 옮겨 온 chaekbaki 커밋은 `2fe48f2`입니다.

- public 테이블 9개: `profiles`, `books`, `user_books`, `neighborhoods`, `exchange_requests`, `book_journeys`, `chat_messages`, `chat_read_states`, `notifications`
- public 컬럼 71개, FK 19개
- 외부 참조 1개: Supabase가 관리하는 `auth.users`
- 함수 14개. 화면의 RPC 수도 이 14개입니다.
  - 클라이언트가 부르는 RPC 12개: `register_book`, `accept_exchange_request`, `reject_exchange_request`, `complete_exchange`, `withdraw_exchange_request`, `cancel_exchange`, `is_chat_room_member`, `send_chat_message`, `mark_chat_read`, `get_my_chat_room_activity`, `mark_notification_read`, `mark_all_notifications_read`
  - EXECUTE 권한이 없는 내부 함수 2개: `insert_exchange_notification`, `notify_exchange_request_change`
- 트리거 1개를 새로 표시합니다. `exchange_requests_notify`는 `exchange_requests` 상세의 Access / RLS 목록에 있습니다.
- `exchange_reviews`는 현재 마이그레이션에 없으므로 테이블로 표시하지 않습니다.

`0011`~`0015`에서 바뀐 내용은 다음과 같습니다.

- `0011`: 책 등록을 `register_book` RPC 한 번으로 묶어 `books`, `user_books`, `registered` 여정을 함께 기록합니다.
- `0012`: `user_books.status`에 `exchanging`을 추가하고 수락·거절 RPC를 만듭니다.
- `0013`: 교환 상태에서 `selected`, `requester_confirmed`를 빼고 수락하면 바로 `in_progress`로 넘깁니다. `exchange_requests`에 `requester_completed_at`, `receiver_completed_at`과 완료 기록 CHECK를 더합니다. `complete_exchange`는 두 사람이 모두 눌러야 끝나고 `text`를 돌려줍니다. 요청 거두기와 교환 취소 RPC를 새로 만듭니다.
- `0014`: 교환 채팅을 더합니다. 방은 따로 저장하지 않고, 수락된 적 있는 교환(`selected_book_id`가 있는 교환)을 방으로 씁니다. `chat_messages`와 `chat_read_states`가 `exchange_requests`, `profiles`를 참조하고, `chat_read_states`는 마지막으로 읽은 `chat_messages` 행도 참조합니다. 채팅 함수 4개를 만들고 `chat_messages`를 `supabase_realtime` publication에 넣습니다.
- `0015`: 앱 안 알림을 더합니다. `exchange_requests`에 `exchange_requests_notify` 트리거(AFTER INSERT OR UPDATE)를 걸어, 요청이 생기거나 상태가 바뀌면 같은 트랜잭션에서 상대방 몫 알림을 `notifications`에 넣습니다. 알림을 못 만들면 교환 변경도 취소됩니다. `notifications`는 `profiles`, `exchange_requests`를 참조하고 `supabase_realtime` publication에 들어갑니다. 적용할 때 대기 중인 요청마다 요청 도착 알림을 한 건씩 백필했습니다. 백필은 데이터라서 화면에는 설명만 둡니다.

`0014`의 두 채팅 테이블은 RLS를 켜고 `authenticated`에 SELECT만 줍니다. 메시지는 방의 두 당사자만 읽고, 읽음 위치는 본인 행만 읽습니다. 쓰기는 `send_chat_message`와 `mark_chat_read`로만 합니다. `get_my_chat_room_activity`만 SECURITY INVOKER이고, 나머지 세 함수는 SECURITY DEFINER입니다. 네 함수 모두 `search_path`를 빈 값으로 고정하고 `authenticated`에만 EXECUTE를 줍니다.

`0015`의 `notifications`도 RLS를 켜고 `authenticated`에 SELECT만 줍니다. 받는 사람은 본인 알림만 읽고, 읽음은 `mark_notification_read`와 `mark_all_notifications_read`로만 채웁니다. 알림 함수 4개는 모두 SECURITY DEFINER이고 `search_path`를 빈 값으로 고정합니다. EXECUTE는 읽음 함수 2개만 `authenticated`가 가지고, `insert_exchange_notification`과 `notify_exchange_request_change`는 어떤 역할에도 주지 않습니다.

`0011`~`0015`는 기존 테이블의 권한과 RLS 정책을 바꾸지 않았습니다. `user_books` 직접 INSERT 정책도 그대로라서 `register_book`을 거치지 않는 등록 경로가 남아 있습니다. `books`의 인증 사용자 INSERT와 `neighborhoods`의 인증 사용자 INSERT/UPDATE도 기존 앱 호환을 위해 남아 있습니다. 화면의 권한 설명은 보안 보증이 아니라 migration에 선언된 현재 경계를 그대로 보여 줍니다.

## 원격 대사 상태

원격 Supabase Production `main`에는 `0015`까지 적용됐습니다. 사용자가 2026-12-07에 SQL Editor에서 `0015` 파일을 적용하고 마이그레이션 기록을 따로 넣었습니다.

- 원격 `schema_migrations` 최신 행: `version = 20261207160000`, `name = in_app_notifications`
- 적용한 파일: chaekbaki 커밋 `2fe48f2`의 `0015_in_app_notifications.sql`

적용 뒤 chaekbaki 워커가 MCP로 원격을 읽어 `0015` 객체를 저장소 파일과 맞춰 봤고, 아래 항목이 모두 파일과 같았습니다. 근거는 chaekbaki `docs/architecture/db-erd.md`의 "원격 적용 상태"입니다.

- `notifications`의 컬럼, 제약, 인덱스, RLS 정책, 권한
- `exchange_requests_notify` 트리거
- 알림 함수 4개 본문의 md5
- `supabase_realtime` publication의 `notifications`
- `schema_migrations` 행

확인한 범위는 여기까지입니다. `0014` 이전 객체는 이번에 대사하지 않았으므로 `0010` 이전부터 쌓였을 수 있는 드리프트도 확인하지 못했습니다. 그래서 스냅샷 메타데이터의 `remote.objectsReconciled`는 `false`로 둡니다. 사용자가 원격 전체 대사는 필요 없다고 정해서 `0014`, `0015` 기준 대사 SQL은 만들지 않았습니다.

`0014`는 같은 날 먼저 적용됐습니다. 그때 최신 행은 `version = 20261207140000`, `name = exchange_chat`이었고, 적용한 파일은 chaekbaki 커밋 `7d6ce2a`의 `0014_exchange_chat.sql`입니다. 적용 뒤 같은 방식으로 아래 항목의 md5를 저장소 파일을 로컬 DB에 올린 결과와 비교했고, 모두 같았습니다.

- 함수 4개 본문: `is_chat_room_member`, `send_chat_message`, `mark_chat_read`, `get_my_chat_room_activity`
- 정책 2개 조건: `chat_messages_select_members`, `chat_read_states_select_self`
- 제약 9개 정의: `chat_messages`의 PK, FK 2개, 본문 길이 CHECK, `(sender_user_id, client_message_id)` UNIQUE와 `chat_read_states`의 PK, FK 3개

`0013`은 그보다 먼저 같은 날 적용됐습니다. 그때 최신 행은 `version = 20261207120000`, `name = exchange_two_sided_completion`이었고, 적용한 파일은 chaekbaki 커밋 `64da2de`의 `0013_exchange_two_sided_completion.sql`입니다.

마지막으로 객체 단위까지 전체 대사한 기록은 다음과 같습니다.

- 대사일: 2026-08-14
- 기준: `0001~0010`, 원격 version `20260814075500` (`harden_sensitive_mutations`), chaekbaki 커밋 `1c1c592`
- 대사한 항목: public 컬럼 50개, `exchange_requests` 정책 2개와 UPDATE 정책 0개, `profiles` DELETE 정책 0개, `user_books` UPDATE/DELETE 정책 0개, `book_journeys` INSERT/UPDATE/DELETE 정책 0개, `authenticated`의 컬럼 단위 INSERT/UPDATE 권한, `complete_exchange`의 SECURITY DEFINER·빈 `search_path`·`authenticated` 단독 EXECUTE

아래 SQL은 `0013` 기준 대사용 파일입니다. 채팅·알림 테이블과 함수는 검사하지 않으므로 `0014`, `0015` 대사에는 그대로 쓸 수 없습니다.

```text
docs/remote-reconciliation-0013.sql
```

이 SQL은 로컬 PostgreSQL 16에서 미리 돌려 봤습니다. Supabase 역할과 기본 권한을 흉내 낸 뒤 `0001~0013`을 적용했고, 45개 항목이 모두 `OK`였습니다. 원격에서는 실행하지 않았습니다. 원격 SQL Editor에서 1번 쿼리를 실행하면 항목마다 `OK` 또는 `DIFF`가 나오고, 모든 문장이 SELECT라 데이터와 스키마는 그대로입니다.

앱은 여전히 원격 Supabase를 introspection하지 않습니다. 위 기록 이후 운영 DB에서 생긴 드리프트나 아직 마이그레이션으로 옮기지 않은 변경은 보장하지 않습니다.

## 기능

- 테이블명, 논리명, 컬럼명, 타입, 설명 검색
- React Flow 기반 pan, zoom, fit view, 미니맵
- FK 연결선 및 컬럼별 연결점
- 선택 테이블의 컬럼, NULL, DEFAULT, CHECK, FK, ON DELETE, 인덱스, RLS 설명
- 함수 14개의 호출 조건, 처리 단계, SQLSTATE 확인
- ELK layered 알고리즘 자동 정렬
- 노드 드래그 후 x/y 좌표를 브라우저 `localStorage`에 저장
- 개인 배치 초기화

저장되는 것은 현재 브라우저의 노드 좌표뿐입니다. 스키마 수정, 원격 저장, API 호출, Supabase 키는 없습니다.

## 로컬 실행

Node.js 22와 pnpm 10을 권장합니다.

```bash
pnpm install
pnpm dev
```

Vite의 base가 `/chaekbaki-erd/`로 고정되어 있으므로 개발 서버가 안내하는 해당 경로로 접속합니다.

## 검증

```bash
pnpm test
pnpm build
```

테스트는 public 테이블 목록, public 컬럼 71개, 외부 참조, 19개 FK 끝점, `is_visible`, `NOT VALID`, nullable, `0012`·`0013`의 상태 CHECK와 완료 기록 열, `0014` 채팅 테이블과 `0015` 알림 테이블의 열·제약·관계·권한, `exchange_requests_notify` 트리거 표시, 함수 14개의 시그니처·보안 모드·EXECUTE 권한·SQLSTATE, `exchange_reviews` 미존재, 원격 상태 기록을 확인합니다. 원격 상태는 최신 migration version, `0015` 확인 범위, 객체 단위 대사 여부(`false`), 마지막 전체 대사 기록을 봅니다.

## GitHub Pages

소스는 `main`, 검증을 마친 Vite 정적 산출물은 `gh-pages` 브랜치 루트에서 제공합니다.
저장소 Pages 설정은 **Deploy from a branch → `gh-pages` / `(root)`** 를 사용합니다.

Vite asset base는 저장소 이름에 맞춰 `/chaekbaki-erd/`로 설정되어 있습니다. `public/.nojekyll`도 빌드에 포함되며, SPA 라우터를 사용하지 않으므로 별도 404 fallback은 필요하지 않습니다.

## 스키마 갱신 방법

새 migration을 추가했다면 다음을 함께 수정합니다.

1. `src/schema.ts`의 테이블·컬럼·제약·RPC 메타데이터와 migration 범위
2. 노드 식별자 체계가 호환되지 않게 바뀐 경우에만 `src/lib/storage.ts`의 layout key 버전
3. `src/test/schema.test.ts`의 불변식
4. 이 README의 스키마 기준과 원격 대사 상태. 새로 대사했다면 대사일, migration version, 커밋을 적습니다.
5. 새 migration이 열·제약·정책·함수를 바꿨다면 `docs/`의 대사용 SQL 기대값

이후 `pnpm test && pnpm build`로 정적 배포 결과를 검증합니다.
