import pg from "pg";

/* codes     someone asked for an account or a new password, and hasn't typed the code from the email yet
   people    one row for each account. `events` lists what they follow, `progress` says how far they got: {"honda-sozo": ["applied", "2026-12-29"]}.
             `weekly` is the year of study for Monday's email: '1' to '4', '' for any year, null for no email
   sent      which reminders each person has had, so none is sent twice
   devices   browsers that asked for notifications, with an account or without
   pushed    which notifications each of them has had
   tips      what people sent with the form on /suggest
   asks      who used that form or turned on notifications, scrambled, to stop floods
   settings  the keys for notifications, made once, and the day of the last weekly report
   runs      how each hourly run of the reminders went
   The hourly run also deletes what is old: codes, wrong passwords (misses) and asks after a day. */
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
  alter table people add column if not exists progress jsonb not null default '{}';
  alter table people add column if not exists weekly text;
  alter table people add column if not exists last_weekly date;
  create table if not exists devices (
    endpoint text primary key, keys jsonb not null, person bigint references people on delete cascade, events text[] not null default '{}',
    progress jsonb not null default '{}', last_sent date, joined_at timestamptz not null default now());
  create index if not exists devices_person on devices (person);
  create table if not exists pushed (
    device text not null references devices on delete cascade on update cascade, event text not null, key text not null, primary key (device, event, key));
  create table if not exists tips (
    id bigserial primary key, at timestamptz not null default now(), about text not null, event text, name text, link text, words text, email text);
  create table if not exists asks (what text not null, ip text not null, at timestamptz not null default now());
  create index if not exists asks_at on asks (what, at);
  create table if not exists settings (name text primary key, value jsonb not null);
  create table if not exists runs (at timestamptz primary key default now(), sent int not null, failed int not null, unsent int not null, problem text);
  alter table runs add column if not exists pushed int not null default 0;
  alter table runs add column if not exists weekly int not null default 0;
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
