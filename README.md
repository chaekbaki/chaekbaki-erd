# chaekbaki-erd

책바퀴 데이터베이스를 브라우저에서 탐색하는 조회 전용 ERD입니다. 서버나 데이터베이스 연결 없이 GitHub Pages의 정적 파일만으로 동작합니다.

## 스키마 기준

화면의 원본은 `chaekbaki/supabase/migrations/0001~0010.sql`을 빈 PostgreSQL/Supabase 환경에 순서대로 적용했을 때의 결과입니다.

- public 테이블 6개: `profiles`, `books`, `user_books`, `neighborhoods`, `exchange_requests`, `book_journeys`
- 외부 참조 1개: Supabase가 관리하는 `auth.users`
- RPC 1개: `public.complete_exchange(uuid)`
- `exchange_reviews`는 현재 마이그레이션에 없으므로 테이블로 표시하지 않습니다.
- `user_books.is_visible`은 `0009` 기준으로 포함합니다.
- `0010`의 교환 INSERT/UPDATE 차단, 완료 RPC 소유권 검증, 프로필 신뢰 필드와 hard delete 권한 제한을 표시합니다.

`books`의 인증 사용자 INSERT와 `neighborhoods`의 인증 사용자 INSERT/UPDATE는 기존 앱 호환을 위해 남아 있습니다. 화면의 권한 설명은 보안 보증이 아니라 migration에 선언된 현재 경계를 그대로 보여줍니다.

## 원격 대사 상태

2026-08-14에 원격 Supabase Production `main`과 이 스냅샷을 대사했고, `0010`까지 적용된 상태와 일치함을 확인했습니다.

- 검증일: 2026-08-14
- 원격 `schema_migrations` 최신 행: `version = 20260814075500`, `name = harden_sensitive_mutations`
- 대사에 사용한 저장소 커밋: `1c1c592`
- 대사한 항목: public 컬럼 50개, `exchange_requests` 정책 2개(INSERT requester / SELECT participants)와 UPDATE policy 0개, `profiles` DELETE policy 0개, `user_books` UPDATE/DELETE policy 0개, `book_journeys` INSERT/UPDATE/DELETE policy 0개, `authenticated`의 컬럼 단위 INSERT/UPDATE 권한, `complete_exchange`의 SECURITY DEFINER·빈 `search_path`·`authenticated` 단독 EXECUTE

앱은 여전히 원격 Supabase를 introspection하지 않습니다. 위 값은 그 시점의 1회 대사 기록이므로, 이후 운영 DB에서 생긴 드리프트나 아직 마이그레이션으로 환원되지 않은 변경은 보장하지 않습니다.

## 기능

- 테이블명, 논리명, 컬럼명, 타입, 설명 검색
- React Flow 기반 pan, zoom, fit view, 미니맵
- FK 연결선 및 컬럼별 연결점
- 선택 테이블의 컬럼, NULL, DEFAULT, CHECK, FK, ON DELETE, 인덱스, RLS 설명
- `complete_exchange` RPC의 조건과 원자 처리 단계 확인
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

테스트는 public 테이블 목록, public 컬럼 50개, 외부 참조, 12개 FK 끝점, `is_visible`, `NOT VALID`, nullable, RPC, `exchange_reviews` 미존재, 원격 대사 기록(검증일·migration version·커밋)을 확인합니다.

## GitHub Pages

소스는 `main`, 검증을 마친 Vite 정적 산출물은 `gh-pages` 브랜치 루트에서 제공합니다.
저장소 Pages 설정은 **Deploy from a branch → `gh-pages` / `(root)`** 를 사용합니다.

Vite asset base는 저장소 이름에 맞춰 `/chaekbaki-erd/`로 설정되어 있습니다. `public/.nojekyll`도 빌드에 포함되며, SPA 라우터를 사용하지 않으므로 별도 404 fallback은 필요하지 않습니다.

## 스키마 갱신 방법

새 migration을 추가했다면 다음을 함께 수정합니다.

1. `src/schema.ts`의 테이블·컬럼·제약·RPC 메타데이터와 migration 범위
2. 노드 식별자 체계가 호환되지 않게 바뀐 경우에만 `src/lib/storage.ts`의 layout key 버전
3. `src/test/schema.test.ts`의 불변식
4. 이 README의 스키마 기준과 원격 대사 상태(새로 대사했다면 검증일·migration version·커밋)

이후 `pnpm test && pnpm build`로 정적 배포 결과를 검증합니다.
