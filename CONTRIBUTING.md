# Working on Sidegate

This page is for people who want to add an event or change the code. To see what the site does, read the [README](README.md).

## How it is built

There is no framework. A build script in Node checks the data and writes one HTML file for each page, with its text already in it. In the browser, a few small modules add saving, search and reminders. The same code draws a page in the build and in the browser, so there is only one version of each. Accounts, reminders and calendars are eleven small functions on Vercel with a Postgres database.

| Folder | What is in it |
| --- | --- |
| `data/` | One file for each event in `events/`, the companies in `companies.json`, the subjects to learn in `resources.json`, and events that ended in `stopped.json` |
| `site/` | The website. `shell.html` is around every page, `js/pages/` has one file for each kind of page, `js/parts.js` the pieces they share, and `sw.js` handles notifications and no connection |
| `build/` | `data.mjs` checks the data, `index.mjs` writes the pages, `pictures.mjs` draws the picture you see when a link is shared, `serve.mjs` runs it all on your computer |
| `api/` | `code`, `join`, `login` and `me` are accounts. `remind` is the hourly run, `send` emails someone their own list, `stop` ends emails, `push` is notifications, `calendar` is the calendar feeds, `suggest` is the form, `status` says how the last runs went |
| `lib/` | Which reminders are due, passwords and sessions, the emails, notifications, calendars and the database. `events.js` is written by the build |
| `test/` | Tests for the date rules and for the whole path from a new account to a reminder |

`public/` is what the build makes. It isn't in the repo.

## Run it

```sh
npm install
npm run dev     # builds, then opens http://localhost:8124 and builds again when you change something
```

Accounts and reminders stay hidden until the settings below exist. To test them, point `TEST_DATABASE_URL` at a Postgres database. Each test file makes its own corner in it. Without it those tests are skipped.

```sh
TEST_DATABASE_URL=postgres://localhost/sidegate_test npm test
```

## Add or fix an event

Edit or add a file in `data/events/`, then run `npm run build`. It stops with a clear message if something is missing. Commit `lib/events.js` with it, because the reminders read that. The file's name is the page's address.

An event needs `name`, `type`, `kind` (`offer`, `interview` or `experience`), `lead`, `about`, `who`, `months`, and `by` or `backed`. The rest is optional. The ones that need explaining:

| Field | What it means |
| --- | --- |
| `by`, `backed` | The companies that run it, and the ones that pay for it. Each one needs a line in `companies.json`, with a logo from [Simple Icons](https://simpleicons.org) or two letters |
| `dates` | Dates the organisers have announced, in order: `["opens", "2027-01-05"]` or `["Finale", "2027-03-12", "2027-03-14"]`. They are highlighted, and reminders use them |
| `before` | Last year's dates in the same shape. They are shown in pale and marked as last time's |
| `last` | Last year's dates in words |
| `picked` | `true` if the organisers choose who takes part, so applying isn't the same as getting in |
| `unofficial`, `unsure` | `true` if the date isn't on the organisers' own page, or if we don't know that it will happen again |
| `check` | The official page we looked at, the day, and what we couldn't confirm there |
| `own`, `learn` | Links made for this event, and the subjects from `resources.json` that fit it. The `words` of a subject are what else people type to find it |
| `people`, `more` | Stories with a page of their own, and links to other write-ups |

A story needs `name`, `when`, `got` (one or two words for the torn-off calendar page, like "Won" or "Intern"), `kind` (`hired`, `won`, `placed` or `in`), `result`, `did`, `route` (three to five short stops, from the first round to the result) and `story`, the link to the original. If someone else wrote the original, such as a newspaper, add `told` ("in The Hindu") so the button says so. Its `sections` can end in `"steps"` for a numbered path or `"tips"` for advice. Write it in your own words, quote at most one short line, and only link to profiles people shared themselves.

## A few choices worth knowing

- **Accounts.** A new account needs a password and the code we emailed, both typed in the browser that asked, so nobody can open one on someone else's address. Passwords are kept as scrypt hashes, and sessions and codes as hashes too. The answer is the same whether or not an address has an account.
- **Reminders.** Each one is claimed in the database in the same transaction as the email or notification. Two runs at once can't send it twice, and one that fails is tried again an hour later. They go out between 8 in the morning and 9 at night in India, at most one email and one notification a day.
- **How far you got.** Once you mark an event as applied, its closing date is no longer news and its later rounds are. When it opens again the next year, you start over.
- **Keeping dates right.** On Mondays the site's own mailbox gets a short report, with counts and a list of the events to check again. An event leaves that list when its `check` gets a new day.
- **Notifications.** The browser gives us an address at its maker's service, and we only send to the services browsers use. The keys are made once and kept in the database.
- **Calendars.** Every entry keeps its id when its date moves, so it moves in your calendar too. The address of your own calendar can't be guessed and shows nothing but your events.
- **Limits.** Codes, sign-ins, notifications and the form are limited for each inbox and each network.
- **`/api/status`** shows when reminders last ran, how many went out and how many failed. It never says who got them.

## Put it online

Import the repo in Vercel. The site works straight away, and accounts stay hidden until all four of these are set:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | A Postgres connection string. The tables are made on first use |
| `SMTP_URL` | The mail account to send from, like `smtps://user:password@smtp.example.com` |
| `MAIL_FROM` | The sender people see, like `Sidegate <reminders@example.com>`. The form and a weekly count are sent there too |
| `CRON_SECRET` | Any random text of 16 characters or more. It keeps strangers from starting the hourly run |

To count visitors, press Enable on the project's Analytics page in Vercel. It uses no cookies.

If the address changes, set `SITE_URL` in Vercel, so that shared links and emails use the new one.
