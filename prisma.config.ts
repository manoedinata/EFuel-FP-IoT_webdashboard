import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Not env(): `prisma generate` runs in builds that have no database URL.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
