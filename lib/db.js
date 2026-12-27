import pg from "pg";

/* codes     someone asked for an account or a new password, and hasn't typed the code from the email yet. Deleted after a day.
   people    one row for each account
   sent      which reminders each person has had, so none is sent twice
   runs      how each hourly run of the reminders went */
const SCHEMA = `
  create table if not exists codes (
    ticket text primary key, code text not null, email text not null, password text not null, ip text not null,
    tries int not null default 0, asked_at timestamptz not null default now());
  create index if not exists codes_email on codes (email, asked_at);
  create table if not exists misses (email text not null, ip text not null, at timestamptz not null default now());
  create index if not exists misses_at on misses (at);
  create table if not exists people (
    id bigserial primary key, email text not null unique, events text[] not null default '{}', reminders boolean not null default true,
    stop_token text not null unique, joined_at timestamptz not null default now());
  alter table people add column if not exists last_sent date;
  alter table people add column if not exists password text;
  create table if not exists sessions (
    token text primary key, person bigint not null references people on delete cascade, ends_at timestamptz not null);
  create table if not exists sent (
    person bigint not null references people on delete cascade, event text not null, key text not null, at timestamptz not null default now(),
    primary key (person, event, key));
  create table if not exists runs (at timestamptz primary key default now(), sent int not null, failed int not null, unsent int not null, problem text);
  drop table if exists links;
  insert into sent (person, event, key) select person, event, 'known ' || trim(part) from sent, unnest(string_to_array(substr(key, 7), ',')) part
    where key like 'known %,%' on conflict do nothing;
  delete from sent where key like 'known %,%';`;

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
