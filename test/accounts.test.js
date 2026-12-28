/* Making an account, signing in, and what is kept. */
import test from "node:test";
import assert from "node:assert/strict";
import {A, B, C, PASSWORD, START, account, codeIn, cookieOf, inbox, join, later, me, names, options, post, run, signIn, sql, trouble, world} from "./world.js";

world("accounts");

test("an account is made only after the code from the email is typed", options, async () => {
  const {ticket} = await (await post("code", {email: " Me@Example.com ", password: PASSWORD})).json();
  assert.equal(inbox[0].to, "me@example.com");
  assert.ok(!/https?:/.test(inbox[0].text), "the code email has no links");
  assert.equal((await sql("select 1 from people")).rowCount, 0);
  const code = codeIn(inbox[0]), wrong = String((+code + 1) % 1e6).padStart(6, "0");
  assert.equal((await post("join", {ticket, code: wrong})).status, 400);
  const res = await post("join", {ticket, code: `${code.slice(0, 3)} ${code.slice(3)}`, events: [A, "nonsense"]});
  assert.match(res.headers.get("set-cookie"), /HttpOnly; SameSite=Lax; Secure/);
  const {email, events: saved, reminders} = await account(cookieOf(res));
  assert.deepEqual([email, saved, reminders], ["me@example.com", {[A]: ["saved", START]}, true]);
  assert.equal((await post("join", {ticket, code})).status, 410, "a code works once");
});

test("a code stops working after 15 minutes or five wrong tries, and only works in the browser that asked", options, async () => {
  const ask = async () => { const {ticket} = await (await post("code", {email: "a@example.com", password: PASSWORD})).json(); return {ticket, code: codeIn(inbox.at(-1))}; };
  const old = await ask();
  await sql("update codes set asked_at = now() - interval '16 minutes'");
  assert.equal((await post("join", old)).status, 410);
  const guessed = await ask(), wrong = guessed.code === "000000" ? "000001" : "000000";
  const guesses = [];
  for (let i = 0; i < 5; i++) guesses.push((await post("join", {...guessed, code: wrong})).status);
  assert.deepEqual(guesses, [400, 400, 400, 400, 410]);
  assert.equal((await post("join", guessed)).status, 410);
  await sql("truncate codes");
  const mine = await ask(), theirs = await ask();
  assert.notEqual((await post("join", {ticket: theirs.ticket, code: mine.code})).status === 200, mine.code !== theirs.code);
  assert.equal((await post("join", {ticket: "made up", code: mine.code})).status, 410);
});

test("signing in with a password joins the lists from both devices", options, async () => {
  const laptop = await join("a@example.com", [A]), res = await signIn("A@example.com", PASSWORD, [B, "nonsense"]);
  assert.equal(res.status, 200);
  const phone = cookieOf(res);
  for (const cookie of [laptop, phone]) assert.deepEqual((await names(cookie)).sort(), [A, B].sort());
  await me(phone, "PUT", {events: [B, "nonsense"]});
  assert.deepEqual(await names(laptop), [B]);
});

test("a wrong password and an unknown address get the same answer", options, async () => {
  await join("a@example.com");
  const answers = await Promise.all([signIn("a@example.com", "not this one"), signIn("nobody@example.com")].map(async r => { r = await r; return [r.status, await r.text(), r.headers.get("set-cookie")]; }));
  assert.deepEqual(answers[0], answers[1]);
  assert.equal(answers[0][0], 401);
});

test("passwords can't be guessed one after another", options, async () => {
  await join("a@example.com");
  for (let i = 0; i < 10; i++) assert.equal((await signIn("a@example.com", `guess ${i}`)).status, 401);
  assert.equal((await signIn("a@example.com")).status, 429);
  await join("a@example.com", [], "a brand new password");
  await sql("update misses set at = now() - interval '16 minutes'");
  assert.equal((await signIn("a@example.com", "a brand new password")).status, 200);
});

test("a new password signs everyone else out and keeps the events", options, async () => {
  const thief = await join("a@example.com", [A]);
  const owner = await join("a@example.com", [B], "another password");
  assert.equal((await me(thief)).status, 401);
  assert.deepEqual(await names(owner), [A, B]);
  assert.equal((await signIn("a@example.com")).status, 401);
  assert.equal((await signIn("a@example.com", "another password")).status, 200);
});

test("weak passwords are refused with a reason", options, async () => {
  for (const password of ["", "short", "password123", "aaaaaaaaaa", "a@example.com", "x".repeat(201), 12345678]) {
    const res = await post("code", {email: "a@example.com", password});
    assert.equal(res.status, 400, String(password));
    assert.equal((await res.json()).field, "password");
  }
  assert.equal(inbox.length, 0);
});

test("someone who joined before there were passwords can set one", options, async () => {
  await sql("insert into people (email, events, stop_token) values ('old@example.com', $1, 'x')", [[A]]);
  assert.equal((await signIn("old@example.com", "")).status, 401);
  assert.deepEqual(await names(await join("old@example.com")), [A]);
});

test("the database holds no usable password, code or session", options, async () => {
  const cookie = await join("a@example.com");
  const {ticket} = await (await post("code", {email: "a@example.com", password: PASSWORD})).json();
  const {rows: [kept]} = await sql("select c.ticket, c.code, c.password, p.password as now, s.token from codes c, people p, sessions s");
  const all = Object.values(kept).join(" ");
  for (const secret of [ticket, codeIn(inbox[0]), PASSWORD, cookie.split("=")[1]]) assert.ok(!all.includes(secret));
  assert.notEqual(kept.password, kept.now, "the same password looks different each time");
  assert.equal((await me(`sidegate=${kept.token}`)).status, 401);
});

test("strangers and other sites can't read or change an account", options, async () => {
  const cookie = await join("a@example.com", [A]), evil = {origin: "https://evil.test"};
  for (const bad of ["", "sidegate=", "sidegate=" + "x".repeat(43)]) for (const method of ["GET", "PUT"]) assert.equal((await me(bad, method, method === "PUT" ? {events: []} : undefined)).status, 401);
  for (const [method, path] of [["PUT", "me"], ["DELETE", "me"], ["DELETE", "me?account"]]) assert.equal((await me(cookie, method, method === "PUT" ? {events: []} : undefined, path, evil.origin)).status, 403);
  for (const name of ["code", "join", "login", "push", "send", "suggest"]) assert.equal((await post(name, {email: "a@example.com", password: PASSWORD}, {cookie, ...evil})).status, 403, name);
  assert.deepEqual(await names(cookie), [A]);
});

test("one person's changes don't touch another's", options, async () => {
  const a = await join("a@example.com", [A]), b = await join("b@example.com", [B]);
  await me(a, "PUT", {events: [], reminders: false});
  await me(a, "DELETE", undefined, "me?account");
  const {events: saved, reminders} = await account(b);
  assert.deepEqual([Object.keys(saved), reminders], [[B], true]);
});

test("signing out ends that session only, deleting removes everything", options, async () => {
  const laptop = await join("a@example.com", [A]), phone = cookieOf(await signIn("a@example.com"));
  await run();
  await me(laptop, "DELETE");
  assert.equal((await me(laptop)).status, 401);
  assert.equal((await me(phone)).status, 200);
  await post("code", {email: "a@example.com", password: PASSWORD}); await signIn("a@example.com", "wrong one");
  assert.match((await me(phone, "DELETE", undefined, "me?account")).headers.get("set-cookie"), /sidegate=; .*Max-Age=0/);
  for (const table of ["people", "sessions", "sent", "codes", "misses"]) assert.equal((await sql(`select 1 from ${table}`)).rowCount, 0, table);
});

test("it can't be used to flood an inbox, or many inboxes", options, async () => {
  const one = [], many = [], ask = (email, from) => post("code", {email, password: PASSWORD}, {from});
  for (let i = 0; i < 5; i++) one.push((await ask("a@example.com")).status);
  assert.deepEqual(one, [200, 200, 200, 429, 429]);
  assert.equal((await ask("p0@example.com", "10.9.9.9")).status, 200);
  /* Thirty-eight more, without waiting for each password to be scrambled. */
  await sql("insert into codes (ticket, code, email, password, ip) select ticket || n, code, n || email, password, ip from codes, generate_series(1, 38) n where email = 'p0@example.com'");
  for (let i = 1; i < 4; i++) many.push((await ask(`p${i}@example.com`, "10.9.9.9")).status);
  assert.deepEqual(many, [200, 429, 429]);
});

test("bad input is refused", options, async () => {
  for (const email of ["", "nope", "a@b", "a@example.com,b@example.com", "a@example.com\nBcc: b@example.com", 5]) assert.equal((await post("code", {email, password: PASSWORD})).status, 400, String(email));
  for (const name of ["code", "join", "login"]) assert.equal((await post(name, null)).status, 400, name);
  for (const secret of ["wrong", "", "é".repeat(20)]) assert.equal((await run(secret)).status, 401);
  assert.equal(inbox.length, 0);
});

test("a code email that fails leaves nothing behind", options, async () => {
  trouble.refuse = true;
  assert.equal((await post("code", {email: "a@example.com", password: PASSWORD})).status, 502);
  assert.equal((await sql("select 1 from codes")).rowCount, 0);
});

test("the step someone reached is kept, and the further one wins when two lists meet", options, async () => {
  const laptop = await join("a@example.com", {[A]: ["applied", later(-3)], [B]: ["saved", later(-3)]});
  assert.deepEqual((await account(laptop)).events, {[A]: ["applied", later(-3)], [B]: ["saved", later(-3)]});
  const phone = cookieOf(await signIn("a@example.com", PASSWORD, {[A]: ["saved", START], [B]: ["in", START], [C]: ["nonsense", "2999-01-01"]}));
  assert.deepEqual((await account(phone)).events, {[A]: ["applied", later(-3)], [B]: ["in", START], [C]: ["saved", START]});
  await me(phone, "PUT", {events: [A, B]});
  assert.deepEqual((await account(phone)).events, {[A]: ["applied", later(-3)], [B]: ["in", START]}, "a page from before there were steps doesn't lose them");
});
