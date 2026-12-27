# Working on Sidegate

This page is for people who want to add an event or change the code. To see what the site does, read the [README](README.md).

## How it is built

The site is plain HTML, CSS and JavaScript with no framework. A Python script turns the researched data into one page for each event and story. Accounts and reminders are eight small functions on Vercel with a Postgres database.

| Folder | What is in it |
| --- | --- |
| `data/` | One file for each event in `events/`, the subjects to learn in `resources.json`, events that ended in `stopped.json`, and `make_data.py`, which builds the pages |
| `public/` | The website. The HTML files, `data.js`, `sitemap.xml` and `lib/events.js` are generated, so don't edit them by hand |
| `api/` | `code` emails a six-digit code, `join` finishes a new account or a new password, `login` signs in, `me` is the account, `send` emails someone their own list, `stop` ends reminders, `remind` is the hourly run, `status` says how the last runs went |
| `lib/` | Which reminders are due, passwords and sessions, the emails and the database |
| `test/` | Tests for the date rules and for the whole path from a new account to a reminder |

## Add or fix an event

Edit or add a file in `data/events/`, then run `python3 data/make_data.py`. It stops with a clear message if something is missing. The file's name is the page's address.

An event needs `name`, `type`, `kind` (`offer`, `interview` or `experience`), `lead`, `about`, `who` and `months`. The rest is optional. The ones that need explaining:

| Field | What it means |
| --- | --- |
| `dates` | Dates the organisers have announced, in order: `["opens", "2027-01-05"]` or `["Finale", "2027-03-12", "2027-03-14"]`. They are highlighted, and reminders use them |
| `before` | Last year's dates in the same shape. They are shown in pale and marked as last time's |
| `last` | Last year's dates in words |
| `picked` | `true` if the organisers choose who takes part, so applying isn't the same as getting in |
| `unofficial`, `unsure` | `true` if the date isn't on the organisers' own page, or if we don't know that it will happen again |
| `check` | The official page we looked at, the day, and what we couldn't confirm there |
| `own`, `learn` | Links made for this event, and the subjects from `resources.json` that fit it |
| `people`, `more` | Stories with a page of their own, and links to other write-ups |

A story needs `name`, `when`, `got` (one or two words for the torn-off calendar page, like "Won" or "Intern"), `kind` (`hired`, `won`, `placed` or `in`), `result`, `did` and `story`, the link to the original. If someone else wrote the original, such as a newspaper, add `told` ("in The Hindu") so the button says so. Its `sections` can end in `"steps"` for a numbered path or `"tips"` for advice. Write it in your own words, quote at most one short line, and only link to profiles people shared themselves.

## A few choices worth knowing

- A new account needs a password and the code we emailed. Both are typed in the browser that asked, so nobody can open an account on someone else's address.
- Passwords are kept as scrypt hashes, and sessions and codes as hashes too. A copy of the database can't be used to sign in.
- The answer is the same whether or not an address has an account, so the form doesn't reveal who has one.
- Codes last 15 minutes and five tries. Requests are limited for each inbox and each network.
- Saving works without an account. Signing in joins the events saved on that device with the ones in the account.
- Each reminder is claimed in the database in the same transaction as the email. Two runs at once can't send it twice, and a failed email is tried again an hour later.
- Reminders go out between 8 in the morning and 9 at night in India, at most one email a day.
- The stop link in an email works without signing in and keeps the account. Deleting the account removes the address, the saved events and the history.
- `/api/status` shows when reminders last ran, how many went out and how many failed. It never says who got them.

## Run it

```sh
python3 data/make_data.py          # build the pages
python3 -m http.server -d public   # open http://localhost:8000
```

To test, point `TEST_DATABASE_URL` at an empty Postgres database. The account and email tests are skipped without it, and they clear the tables they use.

```sh
npm install
TEST_DATABASE_URL=postgres://localhost/sidegate_test npm test
```

## Put it online

Import the repo in Vercel. The site works straight away, and accounts stay hidden until all four of these are set:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | A Postgres connection string. The tables are made on first use |
| `SMTP_URL` | The mail account to send from, like `smtps://user:password@smtp.example.com` |
| `MAIL_FROM` | The sender people see, like `Sidegate <reminders@example.com>` |
| `CRON_SECRET` | Any random text of 16 characters or more. It keeps strangers from starting the hourly run |

To count visitors, press Enable on the project's Analytics page in Vercel. It uses no cookies.

If the address changes, set `SITE_URL` at the top of `data/make_data.py` so shared links show their picture, and build again.
