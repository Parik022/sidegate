import pg from "pg";

/* Nothing is stored about a person until they confirm, except the request itself, which is deleted after two days. */
const SCHEMA = `
  create table if not exists requests (
    token text primary key, email text not null, events text[] not null, ip text not null, asked_at timestamptz not null default now());
  create index if not exists requests_email on requests (email, asked_at);
  create table if not exists people (
    id bigserial primary key, email text not null unique, token text not null unique, events text[] not null, joined_at timestamptz not null default now());
  create table if not exists sent (
    person bigint not null references people on delete cascade, event text not null, key text not null, at timestamptz not null default now(),
    primary key (person, event, key));`;

let pool, ready;
export async function db() {
  pool ??= new pg.Pool({connectionString: process.env.DATABASE_URL, max: 5});
  ready ??= pool.query(SCHEMA).catch(err => { ready = null; throw err; });
  await ready;
  return pool;
}
export const closeDb = async () => { await pool?.end(); pool = ready = null; };
