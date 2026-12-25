# Sidegate

Off-campus routes into big companies, for engineering students in India.

Sidegate lists hackathons, coding contests and student programs that you can enter without a campus drive. Each event has its own page with dates, rounds, what it can lead to and what to prepare from. Many also have short stories from people who won or got in, with links to what they wrote.

## What it does

- **By month.** Events are filed under the month they open. A date is highlighted only once it is announced. Everything else is marked as expected.
- **By year of study.** Pick your year and see only what you can enter.
- **Stories.** Each one is a short summary of a public post. We only link to profiles the person shared themselves.
- **Reminders by email.** Save some events, leave an address, and get an email when one opens, gets a date or is about to close.

## How it is built

The site is plain HTML, CSS and JavaScript with no framework. A Python script turns the researched data into one page for each event and story. The reminders are four small functions on Vercel with a Postgres database.

| Folder | What is in it |
| --- | --- |
| `data/` | The events, stories and sources, and `make_data.py`, which builds the pages |
| `public/` | The website. The HTML files, `data.js` and `lib/events.js` are generated, so don't edit them by hand |
| `api/` | Sign up, confirm, stop, and the daily run that sends reminders |
| `lib/` | Which reminders are due, the emails and the database |
| `test/` | Tests for the date rules and for the whole path from form to email |

A few choices in the reminders worth knowing:

- Nobody gets email until they press a button on a page opened from their own inbox. Opening the link isn't enough, because mail scanners open links too.
- Each reminder is claimed in the database in the same transaction as the email. Two runs at once can't send it twice, and a failed email is tried again the next day.
- Pressing stop deletes the address and its history.
- Sign-up requests are limited for each inbox and each sender, so the form can't be used to flood anyone.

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

Import the repo in Vercel. The site works straight away, and the reminder form stays hidden until all four of these are set:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | A Postgres connection string. The tables are made on first use |
| `SMTP_URL` | The mail account to send from, like `smtps://user:password@smtp.example.com` |
| `MAIL_FROM` | The sender people see, like `Sidegate <reminders@example.com>` |
| `CRON_SECRET` | Any random text of 16 characters or more. It keeps strangers from starting the daily run |

Then set `SITE_URL` near the end of `data/make_data.py` so shared links show their picture, and build again.

## Something wrong?

Dates and rules change. Open an issue with the event and a link we can check. You can also add your own story there.

An interview or offer is always a chance, never a promise. Sidegate isn't run by or connected to any of the companies listed.
