"""Builds the site. Reads events/*.json, resources.json and stopped.json, checks them, and writes:
     ../public/data.js      everything the pages show
     ../public/*.html       one file per page, all from shell.html
     ../public/sitemap.xml  the list of pages for search engines
     ../lib/events.js       the dates, for the reminders

Run it after changing anything in this folder. It stops with a clear message if an event has a mistake.
CONTRIBUTING.md explains what goes in an event file.
"""
import html, json, re
from datetime import date
from pathlib import Path

SITE = "Sidegate"
SITE_URL = "https://sidegate-six.vercel.app"            # the public address, for link previews and search engines
REPO_URL = "https://github.com/Parik022/sidegate"
INTRO = "Hackathons, contests and programs by big companies that students can enter off campus, month by month, with stories from people who got in."

HERE = Path(__file__).parent
PUBLIC = HERE.parent / "public"
TYPES = ["Hackathon", "Coding contest", "Quant", "Open source", "Student program", "Case or quiz"]
KINDS = ["offer", "interview", "experience"]
OUTCOMES = ["hired", "won", "placed", "in"]
NEEDED = ["name", "type", "kind", "lead", "about", "who", "months"]
TEXT = {"last", "note", "official", "team", "cost", "group"}
LISTS = {"dates", "before", "sources", "rounds", "prizes", "tips", "own", "learn", "people", "more"}
OTHER = {"years", "women", "colleges", "picked", "unofficial", "unsure", "check"}


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def read(name):
    return json.loads((HERE / name).read_text())


def check_dates(where, dates):
    for what, first, *last in dates:
        days = [date.fromisoformat(d) for d in [first, *last]]
        assert what and days == sorted(days), f"{where}: {what} ends before it starts"
        assert what in ("opens", "closes") or what[0].isupper(), f"{where}: a round's name starts with a capital, got {what!r}"


def read_event(file):
    e, where = json.loads(file.read_text()), file.name
    unknown = set(e) - set(NEEDED) - TEXT - LISTS - OTHER
    assert not unknown, f"{where}: unknown {unknown}"
    for key in NEEDED:
        assert e.get(key), f"{where}: {key} is missing"
    assert e["type"] in TYPES and e["kind"] in KINDS, f"{where}: type or kind"
    assert all(0 <= m <= 12 for m in e["months"]), f"{where}: months"
    for key in sorted(TEXT):
        e.setdefault(key, "")
    for key in sorted(LISTS):
        e.setdefault(key, [])
    e.setdefault("years", None)
    e.setdefault("check", None)
    check_dates(where, e["dates"])
    check_dates(where, e["before"])
    assert e["dates"] == sorted(e["dates"], key=lambda d: d[1]), f"{where}: dates are out of order"
    assert set(e["learn"]) <= set(SETS), f"{where}: learn"
    for link in re.findall(r'"(https?:[^"]*)"', json.dumps(e)):
        assert link.startswith("https://") and " " not in link, f"{where}: {link}"
    for p in e["people"]:
        missing = [k for k in ("name", "when", "got", "kind", "result", "did", "story") if not p.get(k)]
        assert not missing and p["kind"] in OUTCOMES, f"{where}: {p['name']}'s story needs {missing or 'a kind'}"
        p["id"] = "story-" + (p.pop("page", None) or slug(p.get("short") or p["name"]))
        p.setdefault("links", [])
        p.setdefault("sections", [["What they did", p["did"]]])
    return dict(id=file.stem, **e)


SETS = read("resources.json")
events = [read_event(f) for f in sorted((HERE / "events").glob("*.json"))]
stories = [p for e in events for p in e["people"]]
ids = [e["id"] for e in events] + [p["id"] for p in stories]
assert len(ids) == len(set(ids)), f"two pages share an address: {[i for i in ids if ids.count(i) > 1]}"
checked = max(e["check"]["on"] for e in events if e["check"])

rest = dict(checked=checked, sets=SETS, stopped=read("stopped.json"))
(PUBLIC / "data.js").write_text("const DATA = " + json.dumps(rest, ensure_ascii=False)[:-1] + ', "events": [\n'
                                + ",\n".join(json.dumps(e, ensure_ascii=False) for e in events) + "\n]};\n")
(HERE.parent / "lib" / "events.js").write_text("// Made by data/make_data.py\nexport default [\n" + ",\n".join(
    json.dumps({k: e[k] for k in ("id", "name", "months", "dates", "last", "picked", "unofficial", "unsure") if e.get(k)}, ensure_ascii=False) for e in events) + "\n];\n")

# ---------- pages ----------

# address: (what app.js draws, id, title, description, heading, the line under it). The last two are in the file itself,
# so a page has something to show before app.js has run. They are HTML.
pages = {
    "index": ("home", "", f"{SITE}: off-campus routes into big companies", INTRO, "Off-campus routes into <em>big companies</em>", "Hackathons, contests and programs you can enter without a campus drive."),
    "events": ("events", "", "All events by month", f"{len(events)} hackathons, contests and programs by big companies, with dates and who can enter.", "Every event, <em>month by month</em>", ""),
    "stories": ("stories", "", "Stories from people who got in", "How people won, placed high or got in, with links to their full write-ups.", "How people <em>got through</em>", ""),
    "resources": ("resources", "", "Free resources to prepare", "Free places to learn and practise for hackathons, contests and student programs.", "What to <em>learn from</em>", ""),
    "signup": ("signup", "", "Create your account", "Keep your saved events on every device, and get an email before they close.", "Create your account", ""),
    "login": ("login", "", "Sign in", "Sign in to see your saved events and reminders.", "Sign in", ""),
    "forgot": ("forgot", "", "Set a new password", "Set a new password for your account.", "Set a new password", ""),
    "account": ("account", "", "Your account", "Your saved events and reminders.", "Your account", ""),
    "privacy": ("privacy", "", "What we keep and why", "What Sidegate stores about you, who can see it and how to delete it.", "What we keep and why", ""),
    "404": ("lost", "", "Page not found", INTRO, "Page not found", ""),
}
QUIET = {"login", "signup", "forgot", "account", "404"}       # not for search engines
esc = html.escape
for e in events:
    n = e["name"]
    pages[e["id"]] = ("event", e["id"], f"{n}: dates, rounds and who can enter", e["about"], esc(n), esc(e["about"]))
    pages[e["id"] + "-resources"] = ("event-resources", e["id"], f"How to prepare for {n}", f"What to use to prepare for {n}, with past questions and code where we found them.", f"{esc(n)} <em>resources</em>", "")
    if e["people"] or e["more"]:
        pages[e["id"] + "-stories"] = ("event-stories", e["id"], f"{n} stories", f"Write-ups from people who took part in {n}.", f"{esc(n)} <em>stories</em>", "")
    for p in e["people"]:
        who = "Team " + p["short"][5:] if (p.get("short") or "").startswith("team ") else p["name"]
        pages[p["id"]] = ("story", p["id"], f"{who}, {n}", f"{p['result']}. What they did for {n}, in short.", esc(who), esc(p["result"]))

ARROW = '<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>'
BACK = f'<div class="backbar"><div class="wrap"><a class="back" href="index.html">{ARROW}Back</a></div></div>'


def start(page, heading, under):
    if page == "home":
        return f'<header class="hero"><div class="wrap"><div><h1>{heading}</h1><p class="sub">{under}</p></div></div></header>'
    if page in ("signup", "login", "forgot"):
        return f'{BACK}<main class="auth"><div class="wrap"><section class="auth-form"><h1>{heading}</h1></section></div></main>'
    return f'{BACK}<header class="head"><div class="wrap"><div><h1>{heading}</h1>{under and f"<p class=lead>{under}</p>"}</div></div></header>'


shell = (HERE / "shell.html").read_text().replace("{image}", f"{SITE_URL}/preview.png").replace("{repo}", REPO_URL)
for old in PUBLIC.glob("*.html"):
    if old.stem not in pages:
        old.unlink()
for name, (page, ident, title, description, heading, under) in pages.items():
    address = f"{SITE_URL}/{'' if name == 'index' else name + '.html'}"
    text = shell.replace("{robots}", '<meta name="robots" content="noindex">' if name in QUIET else f'<link rel="canonical" href="{address}">')
    text = text.replace("{start}", start(page, heading, under))
    for key, value in dict(title=title if name == "index" else f"{title} | {SITE}", description=description, page=page, id=ident).items():
        text = text.replace("{" + key + "}", esc(value))
    if name == "404":   # shown at any wrong address, however deep
        text = text.replace("<head>\n", '<head>\n<base href="/">\n')
    (PUBLIC / f"{name}.html").write_text(text)

urls = "".join(f"<url><loc>{SITE_URL}/{'' if name == 'index' else name + '.html'}</loc></url>\n" for name in pages if name not in QUIET)
(PUBLIC / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')
(PUBLIC / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")

print(f"{len(events)} events ({sum(bool(e['dates']) for e in events)} with dates announced), {len(stories)} stories, {len(pages)} pages")
