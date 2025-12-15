import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

// Load environment variables from the db folder or root
dotenv.config({ path: '.env' });
dotenv.config({ path: '../.env' });

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/salesnest',
  },
  verbose: true,
  strict: true,
});
