"""What each event was checked against, and the corrections that came out of it.

CHECKED: the page run by the company, or by whoever it hired to run the event, that we read, and the day we read it.
An event that is not in CHECKED says on its page that its facts come from other sites.
FIXES: these win over everything in the other data files.
"""

DAY = "2026-12-25"
CHECKED = {
    "adobe-university-hackathon": "https://careers.adobe.com/us/en/adobe-hackathon",
    "amazon-future-engineer-scholarship": "https://press.aboutamazon.com/in/2026/5/amazon-future-engineer-program-expands-to-2-200-scholars-with-500-new-scholarships-for-women-in-computer-science",
    "amazon-ml-challenge": "https://unstop.com/hackathons/crp-amazon-ml-challenge-2026-amazon-1743604",
    "amazon-ml-summer-school": "https://press.aboutamazon.com/in/2026/8/amazons-machine-learning-summer-school-turns-five-over-12-000-students-trained-in-ai-ml-skills-across-india",
    "explore-hrt-mumbai": "https://www.hudsonrivertrading.com/careers/job/?gh_jid=8447676",
    "ey-techathon": "https://www.ey.com/en_in/techathon-7",
    "flipkart-grid": "https://mycareernet.co/events/flipkart-earlycareers-grid-8-0/",
    "google-s-big-code": "https://www.hackerearth.com/lp/challenges/the-big-code",
    "google-summer-of-code": "https://developers.google.com/open-source/gsoc/timeline",
    "hackcellence": "https://www.hackerearth.com/community/challenges/hackathon/hackcellence-the-embark-edition/",
    "hackon-with-amazon": "https://unstop.com/hackathons/crp-hackon-with-amazon-60-amazon-1682652",
    "hackwithinfy": "https://www.infosys.com/careers/hackwithinfy/2026/hwi-terms-conditions.pdf",
    "iicpc-global-codefest": "https://codefest.iicpc.com/",
    "imc-prosperity": "https://prosperity.imc.com/",
    "jane-street-fttp-hong-kong": "https://janestreet.com/fttp",
    "jpmorgan-code-for-good-india": "https://www.jpmorganchase.com/careers/explore-opportunities/programs/tfsg-hackathons",
    "meesho-scriptedbyher": "https://www.meesho.io/early-careers/scripted-by-her",
    "nvidia-6g": "https://developer.nvidia.com/6g-program",
    "razorpay-ai-buildathon": "https://razorpay.com/buildathon",
    "tata-imagination-challenge": "https://www.tata.com/tic",
    "uber-she": "https://jobs.uber.com/en/teams/emerging-talent/sheplusplus/",
    "worldquant-iqc": "https://www.worldquant.com/ideas/worldquants-international-quant-championship-returns-for-its-sixth-year-following-record-global-participation-in-2025/",
}

# Where the company's page was too short to settle everything, say what it left open.
STILL_OPEN = {
    "adobe-university-hackathon": "Adobe's page doesn't give dates or rounds, so those come from other sites.",
    "amazon-future-engineer-scholarship": "Dates and the income limit come from scholarship sites.",
    "amazon-ml-summer-school": "Dates and the test format come from other sites.",
    "hackcellence": "The official page confirms the dates. Pay and rounds come from a listing on Internshala.",
    "hackwithinfy": "The official rules don't mention prizes or interviews, so those come from other sites.",
    "jane-street-fttp-hong-kong": "The deadline comes from an unofficial guide.",
    "jpmorgan-code-for-good-india": "JPMorgan confirms the event runs in India. Dates, rounds and offers come from other sites.",
    "meesho-scriptedbyher": "Meesho's page still describes 2025. The 2026 dates come from Internshala.",
    "uber-she": "Uber confirms the event runs in India. Rounds and dates come from past participants.",
}

FIXES = {
    "adobe-university-hackathon": dict(prizes=["A MacBook Pro for each member of the winning team, and a MacBook Neo for each runner-up.",
        "A chance at internship interviews for the top 50. In 2026 this was for 2028 graduates."]),
    "amazon-ml-challenge": dict(last="7 to 22 Sep 2026, hackathon 25 to 27 Sep",
        rounds=[["Register", "Make an AWS Builder Center profile first, then register your team on Unstop."],
                ["72-hour hackathon", "The problem and data come out on day one. In 2026 each team had up to 17 submissions."],
                ["Top 100 check", "Shortlisted teams send their method, model design and features."],
                ["Grand finale", "The top 10 teams present to Amazon scientists. In 2026 it was on 7 October."]]),
    "amazon-ml-summer-school": dict(rounds=[["Apply", "Send a one-page resume and a 500-word statement of purpose."],
        ["Test", "60 minutes, proctored: 20 multiple choice questions and two coding questions."],
        ["Classes", "The top 3,000 get in. Eight modules over four weekends, taught live by Amazon scientists."]],
        prizes=["A letter from Amazon when you finish.", "Amazon says top performers get noticed by its science hiring teams. No interview or internship is promised."]),
    "explore-hrt-mumbai": dict(rounds=[["Apply", "On HRT's careers page. It asks for good C++ or Python and a strong interest in technology."],
        ["The program", "Three days in Mumbai, 4 to 6 April, with HRT's teams. HRT also runs it in Singapore and London."]],
        note="HRT's page gives no year or deadline. It was updated in December 2026, so we take the dates as 2027."),
    "ey-techathon": dict(who="Indian citizens over 18 at any college in India, any subject", cost="No fee listed"),
    "flipkart-grid": dict(prizes=["Third years interview for summer internships. Final years interview for winter internships and full-time jobs.",
        "Certificates from the first round on. The 2025 finals gave 6 lakh rupees in vouchers across six teams, but no prize money was announced for 2026."]),
    "hackon-with-amazon": dict(last="Closed 28 May 2026, hackathon 13 to 14 June",
        who="2027 and 2028 graduates in computer science, IT or circuit branches, CGPA 6.5 or more",
        rounds=[["Coding challenge", "100 minutes, alone and proctored, with coding questions and multiple choice on generative AI. Every member of the team must clear it."],
                ["48-hour hackathon", "Online. Submit a document, a demo video, a working prototype and a live link."],
                ["Mentorship", "The top teams work with Amazon's tech leaders."],
                ["Grand finale", "In person. Ten minutes to present to an Amazon jury, then five minutes of questions."]],
        prizes=["1 lakh, 75,000 and 50,000 rupees for the top three teams.", "Prizes for the top 75 coders, the top 50 women coders and the 25 fastest.", "Internship interviews for top performers."]),
    "hackwithinfy": dict(rounds=[["Round 1", "A three-hour online coding test, alone. In 2026 it was in March."], ["Round 2", "Another three-hour coding test, for those who clear round 1."],
        ["Grand finale", "The top 100 meet for four days in the second half of the year and build in teams."]]),
    "imc-prosperity": dict(team="Up to five people", who="University students, 18 or older. Teams in India can win prizes",
        prizes=["In 2026 the top three teams won 25,000, 10,000 and 5,000 US dollars.", "Another 5,000 US dollars for the best score on the manual puzzles."]),
    "jane-street-fttp-hong-kong": dict(rounds=[["Apply", "One online form, for the location nearest you. You confirm that you are free from 21 to 24 March 2027."],
        ["The program", "A few days of classes on trading and technology, with a mock trading game played in teams."]]),
    "razorpay-ai-buildathon": dict(prizes=["An AI Builder internship at ₹75,000 a month, starting in September.", "It runs 6 or 12 months, in person in Bengaluru."]),
    "tata-imagination-challenge": dict(kind="experience", lead="Mentoring by Tata leaders and a final in Mumbai", last="2026, over three months",
        rounds=[["Five rounds over three months", "Assessments, a video pitch, and time with Tata's leaders."],
                ["Grand finale", "30 finalists go to Mumbai with everything paid, each with a Tata leader as a mentor."]],
        prizes=["The 10 winners get mentoring and a look at careers across the Tata group.",
                "In 2021, winners also got 2 lakh rupees and an interview with Tata Administrative Services. The official page doesn't promise either now."]),
    "worldquant-iqc": dict(prizes=["Teams with top scores share a pool of 100,000 US dollars.", "Top teams are considered for internships, jobs and paid research roles. WorldQuant says more than 80 people got offers after the 2025 contest."]),
}
