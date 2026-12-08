import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations')
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            BETTER_AUTH_URL: 'http://localhost',
            BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-1234',
            ADMIN_EMAIL: 'admin@test.local',
            ENABLE_TEST_EMAIL_AUTH: '1',
            // 테스트에서는 외부 사진을 받아 오거나 배경을 지우지 않는다 (로컬 Images는 배경 지우기를 지원하지 않음)
            DISABLE_IMAGE_CUTOUT: '1',
          },
        },
      }),
    ],
    test: {
      include: ['test/**/*.test.ts'],
      setupFiles: ['./test/apply-migrations.ts'],
    },
  }
})
