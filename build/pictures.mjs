/* The icons, and the picture that WhatsApp and others show when a page is shared (1200 by 630). */
import {createHash} from "node:crypto";
import {existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync} from "node:fs";
import satori from "satori";
import {Resvg} from "@resvg/resvg-js";
import {COMPANIES, EVENTS, STORIES, YEARS, YEAR_PAGES, announced, companiesOf, eventOf, isTeam, mainMonth, shortName} from "../site/js/events.js";
import {day, monthName, verb} from "../site/js/dates.js";
import {ANY, planFor} from "../site/js/planner.js";
import {plural} from "../site/js/util.js";

const font = weight => readFileSync(new URL(`../site/fonts/picture-${weight}.ttf`, import.meta.url));
const fonts = [500, 700, 800].map(weight => ({name: "Inter", weight, style: "normal", data: font(weight)}));
const png = (svg, width) => new Resvg(svg, {fitTo: {mode: "width", value: width}, font: {loadSystemFonts: false}}).render().asPng();

const INK = "#120d0b", SOFT = "#5c524d", ORANGE = "#ff5a1f", BUTTON = "#d44206", EDGE = "#f0cdbd", MAYBE = "#ffd9c9";
/* Satori takes the same tree as React. Every box with several children lays them out in a row unless told otherwise. */
const box = (style, ...children) => ({type: "div", props: {style: {display: "flex", ...style}, children: children.flat().filter(Boolean)}});
const text = (style, words) => ({type: "div", props: {style: {display: "flex", ...style}, children: words}});
const svg = (viewBox, body, width, height) => ({type: "img", props: {width, height, src: `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`).toString("base64")}`}});

const gate = (size, a = ORANGE, b = INK) => svg("0 0 24 24", `<path fill="${a}" d="M3 21V5.5L14 3v18z"/><path fill="${b}" d="M17 11h4v10h-4z"/>`, size, size);
/* Calendar days behind the top right corner, fading out. */
const days = (() => { const squares = [];
  for (let x = 0; x < 11; x++) for (let y = 0; y < 8; y++) { const far = Math.hypot(10 - x, y * 1.15) / 9.4, seen = Math.max(0, .62 * (1 - far) ** 1.1); if (seen > .02) squares.push(`<rect x="${x * 68 + 5}" y="${y * 68 + 5}" width="58" height="58" rx="5" fill="${(x * 7 + y * 5) % 11 ? "none" : ORANGE}" fill-opacity="${seen * .4}" stroke="${ORANGE}" stroke-width="1.5" stroke-opacity="${seen}"/>`); }
  return svg("0 0 748 544", squares.join(""), 748, 544); })();

const shadow = "0 26px 60px rgba(150,60,20,.18)";
const paper = (turn, extra = {}) => box({position: "absolute", left: 0, top: 0, width: 330, height: 372, background: "#fff", border: `2px solid ${EDGE}`, borderRadius: 16, boxShadow: shadow, transform: `rotate(${turn}deg)`, ...extra});
/* The torn-off page: a short word on the orange band, and something big under it. */
const tear = (top, big, sure = true) => box({position: "relative", width: 330, height: 372},
  paper(7), paper(-4),
  box({position: "absolute", left: 0, top: 0, width: 330, height: 372, flexDirection: "column", borderRadius: 16, overflow: "hidden", border: `2px solid ${EDGE}`, background: "#fff", transform: "rotate(2deg)"},
    text({height: 92, alignItems: "center", justifyContent: "center", background: sure ? BUTTON : MAYBE, color: sure ? "#fff" : "#7a2503", fontSize: 40, fontWeight: 700}, top),
    text({flexGrow: 1, alignItems: "center", justifyContent: "center", color: INK, fontWeight: 800, fontSize: big.length > 6 ? 72 : big.length > 3 ? 96 : big.length > 2 ? 132 : 190, letterSpacing: "-0.05em"}, big)));

const logo = (name, size = 64) => { const c = COMPANIES[name];
  return box({width: size, height: size, borderRadius: 12, border: `2px solid ${EDGE}`, background: "#fff", alignItems: "center", justifyContent: "center"},
    c.logo ? svg("0 0 24 24", `<g fill="${INK}">${readFileSync(new URL(`../site/logos/${c.logo}.svg`, import.meta.url), "utf8").match(/<path.*\/>/)[0]}</g>`, size * (c.wide ? .78 : .56), size * (c.wide ? .78 : .56)) : text({fontWeight: 800, fontSize: size * (c.short.length > 2 ? .3 : .4), color: INK, letterSpacing: "-0.03em"}, c.short)); };

const sized = words => words.length > 46 ? 56 : words.length > 30 ? 66 : words.length > 18 ? 80 : 94;
const frame = (left, right, room = right ? 660 : 1000) => box({width: 1200, height: 630, background: "#fff", fontFamily: "Inter", color: INK, position: "relative"},
  box({position: "absolute", right: 0, top: 0}, days),
  box({position: "absolute", left: 0, bottom: 0, width: 1200, height: 12, background: ORANGE}),
  box({position: "absolute", left: 68, top: 52, alignItems: "center"}, gate(50), text({marginLeft: 12, fontSize: 38, fontWeight: 800, letterSpacing: "-0.035em"}, "Sidegate")),
  box({position: "absolute", left: 68, top: 128, bottom: 56, width: room, flexDirection: "column", justifyContent: "center"}, left),
  right && box({position: "absolute", right: 78, top: 136}, right));
const title = (words, size = sized(words)) => text({fontSize: size, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1.04}, words);
const under = words => text({marginTop: 22, fontSize: 33, fontWeight: 500, color: SOFT, lineHeight: 1.35}, words);

function eventPicture(e) {
  const a = announced(e), month = mainMonth(e), names = companiesOf(e).slice(0, 2);
  const page = a ? tear(`${verb(a.what === "opens" || a.what === "closes" ? a.what : a.on && !a.noEnd ? "Until" : "Starts")} ${day(a.iso).split(" ")[1]}`, day(a.iso).split(" ")[0]) : month ? tear("Expected", monthName(month).slice(0, 3), false) : tear("Open", "All year");
  return frame([title(e.name), under(e.lead), box({marginTop: 34, alignItems: "center"}, names.map((n, i) => box({alignItems: "center", marginLeft: i ? 28 : 0}, logo(n), text({marginLeft: 16, fontSize: 30, fontWeight: 700}, n))))], page);
}
/* The way someone got through, as stops on a line. */
const stops = route => box({marginTop: 40, flexDirection: "column"}, route.map((stop, i) => box({alignItems: "center", height: 46}, box({width: 22, height: 22, borderRadius: 11, background: i === route.length - 1 ? BUTTON : "#fff", border: `4px solid ${BUTTON}`}), text({marginLeft: 18, fontSize: 29, fontWeight: i === route.length - 1 ? 800 : 500}, stop))));
/* Smaller than on the others, to leave room for the stops. */
const storyPicture = p => frame([title(isTeam(p) ? shortName(p) : p.name, (isTeam(p) ? shortName(p) : p.name).length > 17 ? 56 : 72), text({marginTop: 16, fontSize: 33, fontWeight: 700, color: "#c93d05"}, p.event.name), stops(p.route)], tear(p.when, p.got));
const companyPicture = (name, c) => frame([logo(name, 116), box({marginTop: 30}, title(name)), under(`${plural(c.events.length, "way")} in for students, without a campus drive`)], tear("Ways in", String(c.events.length)));

/* Twelve small months, with a square for every event in the plan. */
const year = plan => box({width: 446, flexWrap: "wrap", gap: 14, transform: "rotate(2deg)", padding: 22, background: "#fff", border: `2px solid ${EDGE}`, borderRadius: 16, boxShadow: shadow}, plan.months.map(m => box({width: 114, height: 78, flexDirection: "column", border: "2px solid #e8e2df", borderRadius: 8, padding: "8px 10px"},
  text({fontSize: 21, fontWeight: 700}, monthName(m.month).slice(0, 3)), box({marginTop: 8, gap: 6}, m.picks.map(e => box({width: 24, height: 24, borderRadius: 5, background: announced(e) ? BUTTON : MAYBE}))))));
const planPicture = v => { const plan = planFor({...ANY, year: v}), name = YEARS.find(y => y[0] === v)[1];
  return frame([title(v ? `${name} year, month by month` : "Your next twelve months, planned"), under(`${plan.all.length} hackathons, contests and programs worth entering${v ? "" : ", for your year"}, and what to learn first`)], box({marginTop: -8, marginRight: -30}, year(plan)), 570); };

export async function pictures(folder) {
  const jobs = {
    sidegate: () => frame([title("Off-campus routes into big companies"), under(`${EVENTS.length} hackathons, contests and programs, and ${STORIES.length} stories from people who got in`)], tear("Open to", "You")),
    plan: () => planPicture(""), ...Object.fromEntries(YEARS.slice(1).map(([v]) => [YEAR_PAGES[v], () => planPicture(v)])),
    ...Object.fromEntries(Object.entries(COMPANIES).filter(([, c]) => c.events.length > 1).map(([n, c]) => [`company-${c.id}`, () => companyPicture(n, c)])),
    ...Object.fromEntries(EVENTS.map(e => [e.id, () => eventPicture(eventOf(e.id))])), ...Object.fromEntries(STORIES.map(p => [p.id, () => storyPicture(p)])),
  };
  /* Drawing one takes a tenth of a second or more, so a picture that hasn't changed is taken from the last build. */
  const kept = new URL("../node_modules/.cache/sidegate/", import.meta.url), look = createHash("sha256").update(readFileSync(new URL(import.meta.url))).digest("hex");
  mkdirSync(kept, {recursive: true});
  let drawn = 0;
  for (const [name, job] of Object.entries(jobs)) {
    const tree = job(), copy = new URL(`${createHash("sha256").update(look + JSON.stringify(tree)).digest("hex").slice(0, 24)}.png`, kept);
    if (!existsSync(copy)) { writeFileSync(copy, png(await satori(tree, {width: 1200, height: 630, fonts}), 1200)); drawn++; }
    copyFileSync(copy, new URL(`${name}.png`, folder));
  }
  return drawn;
}

export function icons(folder) {
  const mark = (size, back, a, b, room = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-room} ${-room} ${32 + 2 * room} ${32 + 2 * room}" width="${size}" height="${size}">${back}<path d="M6 25V9l12-3v19z" fill="${a}"/><path d="M21 14h5v11h-5z" fill="${b}"/></svg>`;
  const tile = `<rect width="32" height="32" rx="6" fill="${ORANGE}"/>`, full = `<rect x="-8" y="-8" width="48" height="48" fill="${ORANGE}"/>`;
  const save = (name, body) => writeFileSync(new URL(name, folder), body);
  save("icon.svg", mark(32, tile, "#fff", "#fff"));
  for (const size of [192, 512]) save(`icon-${size}.png`, png(mark(size, tile, "#fff", "#fff"), size));
  save("icon-180.png", png(mark(180, full, "#fff", "#fff", 3), 180));
  save("icon-mask.png", png(mark(512, full, "#fff", "#fff", 6), 512));
  save("badge-96.png", png(mark(96, "", "#fff", "#fff"), 96));      // Android keeps only its shape
  /* An .ico file can hold a PNG as it is, after a short header. */
  const small = png(mark(32, tile, "#fff", "#fff"), 32), head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt8(32, 6); head.writeUInt8(32, 7); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(22, 18);
  save("favicon.ico", Buffer.concat([head, small]));
}
