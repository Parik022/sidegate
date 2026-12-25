# Working on Sidegate

This page is for people who want to run or change the code. To see what the site does, read the [README](README.md).

## How it is built

The site is plain HTML, CSS and JavaScript with no framework. A Python script turns the researched data into one page for each event and story. Accounts and reminders are five small functions on Vercel with a Postgres database.

| Folder | What is in it |
| --- | --- |
| `data/` | The events, stories and sources, and `make_data.py`, which builds the pages |
| `public/` | The website. The HTML files, `data.js` and `lib/events.js` are generated, so don't edit them by hand |
| `api/` | `login` sends a sign-in link, `enter` opens it, `me` is the account, `stop` ends reminders, `remind` is the daily run |
| `lib/` | Which reminders are due, sessions, the emails and the database |
| `test/` | Tests for the date rules and for the whole path from sign-in to reminder |

A few choices worth knowing:

- There are no passwords to leak or forget. A sign-in link lasts 30 minutes and works once.
- Opening the link isn't enough: there is a button to press, because mail scanners open links too. Until then there is no account and no reminder.
- The database keeps only a hash of each link and session, so a copy of it can't be used to sign in.
- Saving works without an account. Signing in joins the events saved on that device with the ones in the account.
- Each reminder is claimed in the database in the same transaction as the email. Two runs at once can't send it twice, and a failed email is tried again the next day.
- The stop link in an email works without signing in and keeps the account. Deleting the account removes the address, the saved events and the history.
- Sign-in requests are limited for each inbox and each sender, so the form can't be used to flood anyone.

## Run it

```sh
python3 data/make_data.py          # build the pages
python3 -m http.server -d public   # open http://localhost:8000
```

To test, point `TEST_DATABASE_URL` at an empty Postgres database. The email tests are skipped without it, and they clear the tables they use.

```sh
npm install
TEST_DATABASE_URL=postgres://localhost/sidegate_test npm test
```

## Put it online

Import the repo in Vercel. The site works straight away, and signing in stays hidden until all four of these are set:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | A Postgres connection string. The tables are made on first use |
| `SMTP_URL` | The mail account to send from, like `smtps://user:password@smtp.example.com` |
| `MAIL_FROM` | The sender people see, like `Sidegate <reminders@example.com>` |
| `CRON_SECRET` | Any random text of 16 characters or more. It keeps strangers from starting the daily run |

To count visitors, press Enable on the project's Analytics page in Vercel. It uses no cookies.

If the address changes, set `SITE_URL` near the end of `data/make_data.py` so shared links show their picture, and build again.
