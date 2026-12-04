# TasteGuru 작업 규칙

가족용 음식 평가 웹 앱. Cloudflare Workers(Hono) + Vite/React + D1 + R2. 운영: https://tasteguru.nogamenogain.com

## 작업 흐름

1. 작업 브랜치에서 개발하고, 변경마다 `package.json` 버전과 `CHANGELOG.md`를 올린다 (사용자에게 보이는 말로 작성).
2. 푸시 전 `npm run check`(타입·대비·테스트)와 `npx vite build`가 통과해야 한다.
3. `main`으로 PR을 올린다.
4. **자동 머지**: CI가 통과하고 충돌이 없으면 사용자에게 묻지 않고 바로 머지한다. CI가 실패하면 원인을 고쳐 통과시킨 뒤 머지한다.
5. 머지 후 운영 배포를 확인한다. `main` 머지 → Cloudflare Workers Builds가 약 1분 안에 자동 배포. 운영 HTML의 `assets/index-*.js` 이름이 로컬 `npx vite build` 결과와 같아지면 배포 완료.

## DB 마이그레이션

- 스키마는 `src/worker/db/schema.ts`, 마이그레이션은 `npx drizzle-kit generate --name <이름>`으로 `migrations/`에 만든다.
- Workers Builds는 마이그레이션을 실행하지 않는다. PR에 마이그레이션이 있으면 **머지 전에** 운영 D1에 직접 적용한다 (사용자 승인됨):
  - `npx wrangler d1 migrations list tasteguru-db --remote`로 적용할 목록 확인
  - `npx wrangler d1 migrations apply tasteguru-db --remote`
- 마이그레이션은 기존 운영 코드가 계속 동작하도록 추가 위주로 작성한다 (적용 → 머지 순서라 잠시 옛 코드가 새 스키마에서 돈다).

## 참고

- 결정 기록과 단계 계획: `docs/TasteGuru.md`, `docs/TasteGuru_세부구상.md`, 상품 검색·약관 검토: `docs/TasteGuru_API입력_초안.md`
- 상품 검색은 네이버 이미지 검색 결과를 DB에 저장한다. 가족 전용 비공개 사용을 전제로 검색 API 특약 2.3 미준수를 감수한 결정이다 (`docs/TasteGuru_API입력_초안.md` 10절). 앱을 가족 밖에 공개하지 않는다.
- 로컬 실행: `.dev.vars.example`을 `.dev.vars`로 복사 → `npm run db:migrate:local` → `npm run dev`. 테스트용 이메일 가입은 `ENABLE_TEST_EMAIL_AUTH=1`일 때만 켜진다.
