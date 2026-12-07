import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: './database/schema/index.ts',
  out: './database/migrations',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL || 'postgres://localhost/madouai_tools' },
})
