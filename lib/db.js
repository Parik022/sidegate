import pg from "pg";

/* Asking for a sign-in link stores only the request, which is deleted after a day.
   An account is made when the person presses the button behind the link. */
const SCHEMA = `
  create table if not exists links (
    token text primary key, email text not null, events text[] not null, ip text not null, asked_at timestamptz not null default now());
  create index if not exists links_email on links (email, asked_at);
  create table if not exists people (
    id bigserial primary key, email text not null unique, events text[] not null default '{}', reminders boolean not null default true,
    stop_token text not null unique, joined_at timestamptz not null default now());
  create table if not exists sessions (
    token text primary key, person bigint not null references people on delete cascade, ends_at timestamptz not null);
  create table if not exists sent (
    person bigint not null references people on delete cascade, event text not null, key text not null, at timestamptz not null default now(),
    primary key (person, event, key));
  alter table people add column if not exists last_sent date;
  create table if not exists runs (at timestamptz primary key default now(), sent int not null, failed int not null, unsent int not null, problem text);`;

let pool, ready;
export async function db() {
  pool ??= new pg.Pool({connectionString: process.env.DATABASE_URL, max: 5});
  ready ??= pool.query(SCHEMA).catch(err => { ready = null; throw err; });
  await ready;
  return pool;
}
export const closeDb = async () => { await pool?.end(); pool = ready = null; };

/* Everything inside happens, or nothing does. */
export async function together(work) {
  const client = await (await db()).connect();
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
