import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

// Database connection pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Drizzle client with all relations
export const db = drizzle(pool, { schema });

// Export pool for manual queries if needed
export { pool };

// Export schema for convenience
export { schema };

// Type for the database instance
export type Database = typeof db;
