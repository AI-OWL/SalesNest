# SalesNest Database Setup & Workflow

This guide covers local PostgreSQL setup, Drizzle ORM usage, and the team workflow for database changes.

## Quick Start (Local Development)

### 1. Create the local database

Open pgAdmin or use the command line:

```bash
# Using psql
createdb salesnest

# Or connect to postgres and create it
psql -U postgres -c "CREATE DATABASE salesnest;"
```

### 2. Set up environment

```bash
# In the db folder
cd db
cp .env.example .env
# Edit .env if needed (defaults work for standard PostgreSQL setup)
```

### 3. Install dependencies and push schema

```bash
# From root directory
npm install

# Push schema to local database
npm run db:push

# Seed the database with sample personas
npm run db:seed
```

### 4. Configure backend for local mode

In `backend/.env`:
```env
DB_MODE=local
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/salesnest
```

## Database Commands

Run from the project root:

| Command | Description |
|---------|-------------|
| `npm run db:push` | Push schema changes directly to database (dev) |
| `npm run db:generate` | Generate SQL migration from schema changes |
| `npm run db:migrate` | Run pending migrations |
| `npm run db:studio` | Open Drizzle Studio (visual DB browser) |
| `npm run db:seed` | Seed database with sample data |
| `npm run db:setup` | Full setup: create DB + push schema + seed |

## Project Structure

```
db/
├── src/
│   ├── schema/           # Drizzle schema definitions
│   │   ├── organizations.ts
│   │   ├── profiles.ts
│   │   ├── personas.ts
│   │   ├── training-sessions.ts
│   │   ├── session-transcripts.ts
│   │   ├── session-scores.ts
│   │   └── index.ts
│   ├── client.ts         # Database client
│   ├── seed.ts           # Seed script
│   └── index.ts          # Package exports
├── migrations/           # SQL migration files
│   └── 0000_initial_schema.sql
├── drizzle.config.ts     # Drizzle Kit configuration
├── package.json
└── .env.example
```

## Team Workflow for Database Changes

### Making Schema Changes

1. **Edit the schema files** in `db/src/schema/`

2. **Generate a migration**:
   ```bash
   npm run db:generate
   ```
   This creates a new SQL file in `db/migrations/`

3. **Review the migration** - check the generated SQL is correct

4. **Apply to your local database**:
   ```bash
   npm run db:migrate
   ```

5. **Commit both** the schema changes AND migration file

### CI/CD Integration

The migrations folder contains SQL files that can be run in order. For CI/CD:

```yaml
# Example GitHub Actions step
- name: Run Database Migrations
  run: npm run db:migrate
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
```

### Syncing with Supabase (Production)

When ready to deploy schema changes to Supabase:

1. Copy the migration SQL from `db/migrations/`
2. Run it in Supabase SQL Editor, OR
3. Use Supabase CLI: `supabase db push`

Or configure Drizzle to point to Supabase:
```bash
DATABASE_URL=postgresql://postgres:[password]@db.rbopamhbarwpppsftppe.supabase.co:5432/postgres npm run db:migrate
```

## Switching Between Local and Supabase

### Backend

In `backend/.env`:

```env
# For local development
DB_MODE=local
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/salesnest

# For Supabase
DB_MODE=supabase
SUPABASE_URL=https://rbopamhbarwpppsftppe.supabase.co
SUPABASE_ANON_KEY=your_key
SUPABASE_SERVICE_ROLE_KEY=your_key
```

### Frontend

The frontend always uses Supabase client for auth. For local development with auth, you'll still need Supabase credentials, but data operations can be routed through the backend API.

## Schema Reference

### Tables

| Table | Description |
|-------|-------------|
| `organizations` | Companies using SalesNest |
| `profiles` | User profiles (linked to Supabase auth) |
| `personas` | AI buyer personas for training |
| `training_sessions` | Sales training sessions |
| `session_transcripts` | Conversation messages |
| `session_scores` | Performance scores & feedback |

### Key Relationships

```
organizations
    └── profiles (many)
            └── training_sessions (many)
                    ├── session_transcripts (many)
                    └── session_scores (one)

personas
    └── training_sessions (many)
```

## Troubleshooting

### "database does not exist"
```bash
createdb salesnest
```

### "permission denied"
Check PostgreSQL user permissions or use the postgres superuser.

### Schema out of sync
```bash
# Reset and push fresh
npm run db:push
```

### View database in browser
```bash
npm run db:studio
```
Opens Drizzle Studio at http://localhost:4983

## Using with pgAdmin

1. Connect to your local PostgreSQL server
2. Find the `salesnest` database
3. Browse tables under Schemas > public > Tables
4. Run the initial migration SQL manually if needed:
   - Right-click on database > Query Tool
   - Open and run `db/migrations/0000_initial_schema.sql`
