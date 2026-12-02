import { neon } from '@neondatabase/serverless'

/* Postgres on Neon. The schema is created on first use, so a fresh database needs no migration step. */

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
const client = url ? neon(url) : null

export const hasDb = !!client

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (!client) throw new Error('DATABASE_URL is not set')
  await ready()
  return (await client.query(text, params)) as T[]
}

const SCHEMA = [
  `create table if not exists users (
     id uuid primary key default gen_random_uuid(),
     email text unique not null,
     pw text not null,
     created_at timestamptz not null default now())`,
  `create table if not exists books (
     id uuid primary key default gen_random_uuid(),
     name text not null,
     owner_id uuid not null references users(id) on delete cascade,
     personal boolean not null default false,
     created_at timestamptz not null default now())`,
  `create table if not exists members (
     book_id uuid not null references books(id) on delete cascade,
     user_id uuid not null references users(id) on delete cascade,
     role text not null default 'editor',
     primary key (book_id, user_id))`,
  `create table if not exists docs (
     book_id uuid not null references books(id) on delete cascade,
     path text not null,
     data jsonb not null,
     updated_at timestamptz not null default now(),
     primary key (book_id, path))`,
  `create index if not exists members_user on members(user_id)`,
  `create table if not exists ppr (
     id text primary key,
     sale_date date not null,
     address text not null,
     county text not null,
     eircode text not null default '',
     area text not null,
     price integer not null,
     new_build boolean not null,
     not_full boolean not null)`,
  `create index if not exists ppr_area on ppr(area, sale_date)`,
  `create index if not exists ppr_date on ppr(sale_date)`,
  `create table if not exists geocache (
     q text primary key,
     lat double precision,
     lng double precision,
     at timestamptz not null default now())`,
  `create table if not exists meta (key text primary key, value text not null, at timestamptz not null default now())`,
]

let init: Promise<void> | null = null
function ready() {
  return (init ||= (async () => {
    for (const s of SCHEMA) await client!.query(s)
  })().catch(e => { init = null; throw e }))
}
