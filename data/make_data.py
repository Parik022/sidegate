"""Turn events.json (the researched list) into the site in ../public: data.js and one HTML file per page.

Dates, sources and write-up links come from events.json. This file only adds what
the page needs on top: the month each event is filed under, who it suits by year of
study, and the people whose public write-ups we point to.
"""
import html, json, re
from pathlib import Path

import checks
import focus
from details import EVENTS, SETS, SETS_FOR_EVENT, SETS_FOR_TYPE, STORIES

HERE = Path(__file__).parent
src = json.loads((HERE / "events.json").read_text())

# name: (months it opens in, years of study it was open to, None = not stated)
FILED = {
    "LFX Mentorship": ([1, 8], [1, 2, 3, 4]),
    "Jane Street FTTP (Hong Kong)": ([1], [1]),
    "JPMorgan Code for Good (India)": ([1], [3, 4]),
    "Summer of Bitcoin": ([2], [1, 2, 3, 4]),
    "HackWithInfy": ([2], [3]),
    "Google's Big Code": ([2], [1, 2, 3]),
    "Google Summer of Code": ([3], [1, 2, 3, 4]),
    "Explore HRT, Mumbai": ([4], [1, 2]),
    "HackOn with Amazon": ([5], [2, 3]),
    "Amazon ML Summer School": ([5], [2, 3]),
    "Flipkart GRiD": ([6], [1, 2, 3, 4]),
    "Adobe University Hackathon": ([7], [1, 2, 3, 4]),
    "Smart India Hackathon": ([8], [1, 2, 3, 4]),
    "TCS CodeVita": ([8], [1, 2, 3, 4]),
    "Amazon ML Challenge": ([9], [3, 4]),
    "EY Techathon": ([12], [1, 2, 3, 4]),
    "Flipkart Girls Wanna Code": ([12], [2]),
    "Quantile (IQCS, with IIT Kanpur's Programming Club)": ([1], [1, 2, 3, 4]),
    "IICPC Global CodeFest": ([1], [1, 2, 3, 4]),
    "Cisco Women Internship Program": ([1], [2]),
    "BNY Code Divas": ([2], [4]),
    "LinkedIn CoachIn": ([3], [2]),
    "WiSE@TI (Texas Instruments)": ([4], [2]),
    "Goldman Sachs India Hackathon": ([4], [2, 3]),
    "ET AI Hackathon": ([5], [1, 2, 3, 4]),
    "Code with Cisco": ([6], [4]),
    "Cisco Ideathon": ([6], [4]),
    "Meesho ScriptedByHer": ([6], [4]),
    "Myntra HackerRamp WeForShe": ([6], [3, 4]),
    "American Express Campus Challenge": ([7], None),
    "American Express CodeStreet": ([7], [4]),
    "Meesho DICE Challenge": ([8], None),
    "Tata Imagination Challenge": ([8], [1, 2, 3, 4]),
    "IICPC Global QuantFest": ([8], [1, 2, 3, 4]),
    "Amazon Future Engineer scholarship": ([8], [1]),
    "DESIS Ascend Educare (D. E. Shaw)": ([9], [2, 3]),
    "AMS Ascent": ([9], None),
    "Walmart Sparkplug": ([10], None),
    "TCS HackQuest": ([11], [4]),
    "Tata Crucible Campus Quiz": ([12], [1, 2, 3, 4]),
}

RENAME = {"Quantile (IQCS, with IIT Kanpur's Programming Club)": "Quantile"}

# Dates already announced for the coming round. Everything else is shown as expected.
ANNOUNCED = {
    "Jane Street FTTP (Hong Kong)": {"closes": "2027-01-31", "event": ["2027-03-21", "2027-03-24"], "unofficial": True},
    "Google Summer of Code": {"opens": "2027-03-15", "closes": "2027-03-30"},
    "Explore HRT, Mumbai": {"event": ["2027-04-04", "2027-04-06"]},
    "EY Techathon": {"opens": "2026-12-08", "closes": "2027-01-17"},
    "Quantile (IQCS, with IIT Kanpur's Programming Club)": {"event": ["2027-01-17"], "eventName": "First round"},
    "IICPC Global CodeFest": {"event": ["2027-01-31"], "eventName": "Prelims", "extra": "Finals 9 to 12 April in Chennai"},
    "Amazon Future Engineer scholarship": {"opens": "2026-08-01", "closes": "2026-12-31"},
    "LFX Mentorship": {"opens": "2027-02-03", "closes": "2027-02-16"},
    "Tata Crucible Campus Quiz": {"closes": "2027-01-23", "unofficial": True},
}

# What happened last time, in words, newest first.
LAST = {
    "LFX Mentorship": "26 Jan to 10 Feb 2026, then 3 to 18 Aug 2026",
    "JPMorgan Code for Good (India)": "Registration January to March 2026, hackathon June to July",
    "Summer of Bitcoin": "Closed 15 Feb 2026",
    "HackWithInfy": "Opened 6 Feb 2026 (also 6 Feb in 2025)",
    "Google's Big Code": "20 Feb to 12 Mar 2026",
    "Google Summer of Code": "16 to 31 Mar 2026",
    "HackOn with Amazon": "Closed 28 May 2026, finale 7 July",
    "Amazon ML Summer School": "20 May to 14 June 2026, but 21 to 31 July in 2025",
    "Flipkart GRiD": "19 June to 12 July 2026",
    "Adobe University Hackathon": "8 July to 8 Aug 2026, but 9 June to 10 July in 2025",
    "Smart India Hackathon": "Launched 21 Aug 2026, closed 9 Oct. The 2025 finale was in December",
    "TCS CodeVita": "Usually opens in August or September and closes in mid November",
    "Amazon ML Challenge": "7 to 22 Sep 2026",
    "Flipkart Girls Wanna Code": "21 Dec 2025 to 15 Jan 2026",
    "Cisco Women Internship Program": "Usually opens in January through college placement cells",
    "BNY Code Divas": "27 Feb to 31 Mar 2026",
    "LinkedIn CoachIn": "Usually March, from an unofficial guide",
    "WiSE@TI (Texas Instruments)": "5 to 29 Apr 2026",
    "Goldman Sachs India Hackathon": "April to May 2026",
    "ET AI Hackathon": "Closed 1 June 2026",
    "Code with Cisco": "Opened 1 June 2026",
    "Cisco Ideathon": "8 to 12 June 2026",
    "Meesho ScriptedByHer": "8 to 19 June 2026",
    "Myntra HackerRamp WeForShe": "15 June to 1 July 2026",
    "American Express Campus Challenge": "Closed 9 July 2026",
    "American Express CodeStreet": "13 to 27 July 2026",
    "Meesho DICE Challenge": "August 2024 is the latest round found",
    "Tata Imagination Challenge": "Usually August",
    "IICPC Global QuantFest": "First round 23 Aug 2026",
    "DESIS Ascend Educare (D. E. Shaw)": "Closed 13 Sep 2025, from an unofficial page",
    "AMS Ascent": "Opened 24 Sep 2026, first round 24 Oct",
    "Walmart Sparkplug": "Usually October",
    "TCS HackQuest": "Closed 16 Nov 2026",
}

ABOUT = {
    "LFX Mentorship": "Paid mentorships on Linux Foundation and CNCF open source projects.",
    "Quantile": "A quant contest by IQCS with IIT Kanpur's Programming Club.",
    "IICPC Global CodeFest": "A large competitive programming contest with an on-site final in Chennai.",
}

# People: only what they put in their own public write-up, in our own words.
# Links are ones the person published themselves on that page or on their own site.
PEOPLE = {
    "Flipkart GRiD": [dict(name="Prathamesh Parit", result="Won Flipkart GRiD 5.0, 2023",
        did=["Wrote down every requirement in the problem PDF so nothing was missed.",
             "Split the problem into small parts and read recent papers on each.",
             "When open source code was broken or missing, built it from the paper."],
        story="https://prathameshparit.medium.com/flipkart-grid-5-0-winning-experience-sde-track-e04004e2c22b",
        links=[["LinkedIn", "https://www.linkedin.com/in/prathameshparit/"]])],
    "JPMorgan Code for Good (India)": [dict(name="Winner from Team 70, Igniters", short="team Igniters", result="Won their track, 2021",
        did=["Finished two easy to medium coding questions in the online round.",
             "Spoke up and listened to teammates, because mentors watch how each person contributes.",
             "Stayed patient: results can take months after the coding round."],
        story="https://medium.com/@adititiwari_02/jpmc-code-for-good-hackathon-b13dd26b8078", links=[])],
    "HackWithInfy": [dict(name="Harshitha S M", result="Top 100 finalist, 2025",
        did=["Wrote down the approach while solving, which helped explain it in the interview.",
             "Kept code neat and commented, since reviewers look for clarity.",
             "Planned for three problems in three hours."],
        story="https://medium.com/@harshitha.s.m.33/my-hackwithinfy-journey-part-1-the-qualifier-test-and-the-interview-26b5b12fdeaa",
        links=[["Part 2: the finale", "https://medium.com/@harshitha.s.m.33/my-hackwithinfy-journey-part-2-the-grand-finale-in-pune-%EF%B8%8F-33e1f37aafbc"]])],
    "Adobe University Hackathon": [dict(name="Shubham Gupta, Om Buddhadev and Tanay Falor", short="team FrYdAy", result="Won Adobe GenSolve, 2024 (team FrYdAy)",
        did=["Asked their college for GPUs instead of relying on free Colab.",
             "Went to professors when a research-heavy problem got stuck.",
             "Kept full notes, which made the final presentation easier."],
        story="https://medium.com/nybles/adobe-gensolve-hackathon-fryday-all-india-winners-d426124ebf45",
        links=[["Round 2 code", "https://github.com/Jarviss77/Adobe-Gensolve"],
               ["Finale code", "https://github.com/0mBudsMann/GameSense-Adobe"],
               ["Shubham on LinkedIn", "https://www.linkedin.com/in/shubham-gupta-5043a4237/"],
               ["Om on LinkedIn", "https://www.linkedin.com/in/om-buddhadev-670ab125b/"],
               ["Tanay on LinkedIn", "https://www.linkedin.com/in/tanay-falor-a94802253/"]])],
    "Smart India Hackathon": [
        dict(name="Shubham Kulkarni", result="Won, All India Rank 1, 2023",
            did=["Built one complete flow before adding any extra feature.",
                 "Kept rereading the problem statement and cut what did not answer it.",
                 "Showed a real working sensor, which judges understood faster than slides."],
            story="https://shubhamkulkarni.me/blog/sih-win-2023.html",
            links=[["Portfolio", "https://shubhamkulkarni.me/"], ["GitHub", "https://github.com/kulkarnishub377"],
                   ["LinkedIn", "https://www.linkedin.com/in/shubhkulk21/"], ["Winning project code", "https://github.com/kulkarnishub377/e_waste"]]),
        dict(name="Team Solar Masters", short="team Solar Masters", result="Won the MathWorks problem, 2024",
            did=["Picked a problem that built on work they had already done.",
                 "Used the sponsor's webinars and mentors early.",
                 "Tested in simulation first, then on hardware."],
            story="https://blogs.mathworks.com/student-lounge/?p=12588", links=[])],
    "Amazon ML Challenge": [dict(name="Arnav Goel, Medha Hira, Mihir Aggarwal and A S Poornash", short="team DBkaScam", result="6th in the finale, 2024 (team DBkaScam)",
        did=["Combined several vision-language models and let them vote.",
             "Collected the model's common mistakes and used them as examples in the prompt.",
             "Cleaned the output with simple rules for units, ranges and fractions."],
        story="https://github.com/arnav10goel/Amazon-ML-Challenge-24",
        links=[["Arnav's portfolio", "https://arnav10goel.github.io/"], ["Arnav on GitHub", "https://github.com/arnav10goel"],
               ["Medha's portfolio", "https://medhahira.github.io/"],
               ["Mihir on LinkedIn", "https://www.linkedin.com/in/mihir-agarwal-33b913188/"],
               ["A S Poornash on LinkedIn", "https://www.linkedin.com/in/a-s-poornash-4973a2240/"]])],
    "HackOn with Amazon": [dict(name="Navaneeth Bysani", result="Top 10 of more than 700 teams, 2021",
        did=["Sent in idea presentations during the long idea window, which allowed more than one.",
             "Built a prototype only after being shortlisted, with a demo video and a repo."],
        story="https://bysaninavaneeth.medium.com/hackon-with-amazon-my-experience-fc270dc09684", links=[])],
    "Amazon ML Summer School": [dict(name="Ravi", result="Selected, 2023",
        did=["Put probability, statistics and linear algebra first.",
             "Practised easy and medium LeetCode problems on arrays and maths.",
             "Sat a test of 20 MCQs and 2 coding questions in 75 minutes."],
        story="https://medium.com/@raviramgv/my-experience-with-amazon-ml-summer-school-2023-d99b7610fcda",
        links=[["LinkedIn", "https://www.linkedin.com/in/raviramgummuluri/"]])],
    "Summer of Bitcoin": [dict(name="Abhishek Raj", result="Selected, 2025 (Caravan)",
        did=["Chose a project they understood and cared about, which made the proposal stronger.",
             "Used the community Discord to debug and compare approaches.",
             "Read Grokking Bitcoin and Learn Me a Bitcoin."],
        story="https://blog.summerofbitcoin.org/how-i-got-selected-in-summer-of-bitcoin25",
        links=[["X", "https://x.com/imexyyyyy"], ["Learn Me a Bitcoin", "https://learnmeabitcoin.com"]])],
    "LFX Mentorship": [dict(name="Janvi Thakkar", result="Selected in 2022, after three rejections",
        did=["Joined the project's Slack early and said hello to the mentors.",
             "Started with small issues and took on bigger ones slowly.",
             "Used the feedback on rejected proposals in the next one."],
        story="https://medium.com/@janvithakkar.583/the-lfx-mentorship-journey-from-rejection-to-selection-ea14f9326a18", links=[])],
    "EY Techathon": [dict(name="Siddharth Asthana, Sanyam Jhuria and Ayush Sikarwal", short="team CaseWizz", result="Won EY Techathon 5.0 (team CaseWizz, IIT Kharagpur)",
        did=["Built for the people who would use it, not for the judges.",
             "Kept the solution simple and clear.",
             "Kept entering after near misses."],
        story="https://unstop.com/blog/ey-techathon-5-winners/amp", links=[])],
    "DESIS Ascend Educare (D. E. Shaw)": [dict(name="Kashish Purswani", result="Selected, 2021",
        did=["Wrote the letter of intent in several drafts.",
             "Told it as a personal story: interests, challenges and the path so far.",
             "Practised aptitude and data structures before the timed test."],
        story="https://medium.com/codess-cafe/desis-ascend-educare-program-2c3755e98fc1", links=[])],
}
EXTRA = HERE / "more_people.json"          # people added later, same shape
if EXTRA.exists():
    for k, v in json.loads(EXTRA.read_text()).items():
        PEOPLE[k] = PEOPLE.get(k, []) + v

# Events with no dates found. The month is the one in the student's list we started from.
UNDATED = [("Uber She++", 1, "Program for women"), ("Google Girl Hackathon", 2, "Hackathon for women"),
           ("Barclays Hack-O-Hire", 3, "Hackathon"), ("Trilogy CodeAgon", 5, "Coding contest"), ("TechM Code", 5, "Coding contest"),
           ("BrAINWARS", 6, "Contest"), ("ZS Campus Beats", 8, "Case and tech challenge"), ("Siemens CodeConnect", 9, "Contest"),
           ("TBO VoyageHack", 10, "Hackathon"), ("Razorpay AI Buildathon", 10, "Hackathon"),
           ("Build For AI Hackathon", 11, "Hackathon")]
WOMEN = {"Uber She++", "Google Girl Hackathon"}

TYPE = {"hackathon": "Hackathon", "coding contest": "Coding contest", "coding challenge": "Coding contest", "contest": "Coding contest",
        "C++ and systems contest": "Coding contest", "security contest": "Coding contest", "quant contest": "Quant",
        "open source program": "Open source", "study-year program": "Student program", "summer program": "Student program",
        "internship program": "Student program", "scholarship": "Student program",
        "case challenge": "Case or quiz", "case and product challenge": "Case or quiz", "quiz": "Case or quiz"}


QUANT_PROGRAMS = {"Jane Street FTTP (Hong Kong)", "Explore HRT, Mumbai"}


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


events = []
for e in src["events"]:
    n = e["name"]
    months, years = FILED[n]
    name = RENAME.get(n, n)
    people = PEOPLE.get(n, [])
    used = {p["story"] for p in people} | {l[1] for p in people for l in p["links"]}
    events.append(dict(
        id=slug(name), name=name, type="Quant" if n in QUANT_PROGRAMS else TYPE[e["kind"]], months=months, years=years,
        who=e["who_last_time"], women=bool(e.get("women_only")), colleges=bool(e.get("selected_colleges_only")),
        about=ABOUT.get(name), next=ANNOUNCED.get(n), last=LAST.get(n),
        note=e.get("notes") if n != "Quantile (IQCS, with IIT Kanpur's Programming Club)" and n != "Tata Imagination Challenge" else None,
        official=e.get("official") or ("https://www.tata.com/tic" if n == "Tata Imagination Challenge" else None),
        sources=list(dict.fromkeys(w["source"] for w in e["windows"] if w.get("source") and w["source"] not in used)),
        prepare=e.get("prepare", []), people=people,
        more=[[s["result"], s.get("year"), s["url"]] for s in e.get("stories", []) if s["url"] not in used]))

# Quant events added on 25 December 2026. Month 0 means it runs all year.
events += json.loads((HERE / "quant_events.json").read_text())
events.append(dict(id="hackcellence", name="HackCellence x Embark", type="Hackathon", months=[9], years=[4], who="2027 graduates (final year)",
    women=False, colleges=False, about="Booking Holdings' hackathon for six-month internships in Bengaluru.", next=None, last="September 2026",
    note=None, official="https://www.hackerearth.com/community/challenges/hackathon/hackcellence-the-embark-edition/",
    sources=["https://jamao.in/e/hackcellence-the-embark-edition", "https://internshala.com/competitions/hackcellence-x-embark/"],
    prepare=[], people=[], more=[]))

for name, month, kind in UNDATED:
    t = "Student program" if "Program" in kind else "Case or quiz" if "Case" in kind else "Hackathon" if "Hackathon" in kind else "Coding contest"
    events.append(dict(id=slug(name), name=name, type=t, months=[month], years=None, who="Not checked yet", women=name in WOMEN, colleges=False,
        about=None, next=None, last=None, note=None, official=None, sources=[], prepare=[], people=PEOPLE.get(name, []), more=[]))

# Keep the events in focus.py, with the newer facts from there.
missing = set(focus.LEADS) - {e["id"] for e in events}
assert not missing, missing
print("left out:", ", ".join(e["name"] for e in events if e["id"] not in focus.LEADS))
events = [e for e in events if e["id"] in focus.LEADS]
EVENTS = {k: v for k, v in {**EVENTS, **focus.EVENTS}.items() if k in focus.LEADS}

for e in events:
    d = EVENTS.get(e["id"], {})
    e["kind"], e["lead"] = focus.LEADS[e["id"]]
    e.update(focus.UPDATES.get(e["id"], {}))
    e["people"] = e["people"] + focus.PEOPLE.get(e["id"], [])
    e["about"] = d.get("about") or e["about"]
    for k in ("team", "cost", "rounds", "prizes", "tips", "own"):
        e[k] = d.get(k) or ([] if k in ("rounds", "prizes", "tips", "own") else "")
    e.update(checks.FIXES.get(e["id"], {}))
    page = checks.CHECKED.get(e["id"])
    e["check"] = dict(url=page, on=checks.DAY, open=checks.STILL_OPEN.get(e["id"], "")) if page else None
    e["learn"] = d.get("learn") or SETS_FOR_EVENT.get(e["id"], SETS_FOR_TYPE[e["type"]])
    have = {o[1] for o in e["own"]}
    e["own"] += [["Guide on " + re.sub(r"^www\\.", "", u.split("/")[2]), u, ""] for u in e.pop("prepare") if u not in have]
    for p in e["people"]:
        p["id"] = "story-" + slug(p.pop("page", None) or p.get("short") or p["name"])
        p["sections"] = p.get("sections") or STORIES.get(p["story"]) or [["What they did", p["did"]]]

missing = (set(EVENTS) | set(checks.FIXES) | set(checks.CHECKED) | set(checks.STILL_OPEN)) - {e["id"] for e in events}
assert not missing, missing
ids = [e["id"] for e in events] + [p["id"] for e in events for p in e["people"]]
assert len(ids) == len(set(ids)), "two pages share an id"

out = dict(checked=src["last_checked"], events=events, sets=SETS, stopped=src["not_running_lately"])
lines = ",\n".join(json.dumps(e, ensure_ascii=False) for e in events)
rest = {k: v for k, v in out.items() if k != "events"}
PUBLIC = HERE.parent / "public"
(PUBLIC / "data.js").write_text("const DATA = " + json.dumps(rest, ensure_ascii=False)[:-1] + ', "events": [\n' + lines + "\n]};\n")
print(len(events), "events,", sum(bool(e["people"]) for e in events), "with people,", sum(len(e["people"]) for e in events), "stories,", sum(bool(e["rounds"]) for e in events), "with rounds")

# One HTML file per page, all from shell.html. app.js reads data-page and data-id and fills it in.
SITE = "Sidegate"
SITE_URL = "https://sidegate-six.vercel.app"   # the public address. Link previews need it.
REPO_URL = "https://github.com/Parik022/sidegate"   # the public GitHub address, once the repo is public. Turns on "Send a correction" in the footer.
INTRO = "Hackathons, contests and programs by big companies that students can enter off campus, month by month, with stories from people who got in."
SEARCH = ('<meta name="claude:search" content="Sidegate, a light, white and orange website of big-company hackathons, coding contests and student programs '
          'that engineering students in India can enter off campus, with what each can lead to. The events page lists them by month. Every event, story and list '
          'of resources has its own page. Filter by year of study, type and eligibility, and save events.">\n')

pages = {"index": ("home", "", f"{SITE}: off-campus routes into big companies", INTRO),
         "events": ("events", "", "All events", INTRO),
         "stories": ("stories", "", "Stories", "How people won, placed high or got in, with links to their full write-ups."),
         "login": ("login", "", "Sign in", "Keep your saved events on every device, and get an email before they close."),
         "account": ("account", "", "Your account", "Your saved events and reminders."),
         "404": ("lost", "", "Page not found", INTRO),
         "resources": ("resources", "", "Resources", "Free places to learn and practise for hackathons, contests and student programs.")}
for e in events:
    pages[e["id"]] = ("event", e["id"], e["name"], e["about"] or f"Dates and details for {e['name']}.")
    pages[e["id"] + "-resources"] = ("event-resources", e["id"], e["name"] + " resources", f"What to use to prepare for {e['name']}.")
    if e["people"] or e["more"]:
        pages[e["id"] + "-stories"] = ("event-stories", e["id"], e["name"] + " stories", f"Write-ups from people who took part in {e['name']}.")
    for p in e["people"]:
        pages[p["id"]] = ("story", p["id"], p["name"], f"{p['result']}. What they did for {e['name']}, in short.")

shell = (HERE / "shell.html").read_text().replace("{image}", f"{SITE_URL}/preview.png" if SITE_URL else "preview.png")
shell = shell.replace("{corrections}", f'<p><a href="{REPO_URL}/issues/new/choose">Send a correction or your story</a></p>' if REPO_URL else "")
for old in PUBLIC.glob("*.html"):
    if old.stem not in pages:
        old.unlink()
for name, (page, ident, title, description) in pages.items():
    text = shell.replace("{search}", SEARCH if name == "index" else "")
    for key, value in dict(title=title if name == "index" else f"{title} | {SITE}", description=description, page=page, id=ident).items():
        text = text.replace("{" + key + "}", html.escape(value))
    if name == "404":   # shown at any wrong address, however deep
        text = text.replace("<head>\n", '<head>\n<base href="/">\n')
    (PUBLIC / f"{name}.html").write_text(text)
print(len(pages), "pages")

# The reminder service only needs the dates.
(HERE.parent / "lib" / "events.js").write_text("// Made by data/make_data.py\nexport default [\n" + ",\n".join(
    json.dumps({k: e[k] for k in ("id", "name", "next")}, ensure_ascii=False) for e in events) + "\n];\n")
