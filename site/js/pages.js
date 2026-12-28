/* Which file draws which page. The build uses the same list, so a page looks the same before and after its script has run. */
const plain = () => import("./pages/plain.js"), event = () => import("./pages/event.js"), stories = () => import("./pages/stories.js"), sign = () => import("./pages/sign.js");
export const PAGES = {
  home: () => import("./pages/home.js"),
  plan: () => import("./pages/plan.js"),
  events: () => import("./pages/events.js"),
  mine: () => import("./pages/mine.js"),
  resources: () => import("./pages/resources.js"),
  companies: () => import("./pages/companies.js"),
  suggest: () => import("./pages/suggest.js"),
  account: () => import("./pages/account.js"),
  event, "event-stories": event, "event-resources": event,
  story: stories, stories,
  login: sign, signup: sign, forgot: sign,
  privacy: plain, about: plain, offline: plain, lost: plain,
};
/* These say something about today, so a page built on another day is drawn again in the browser. */
export const HAS_DATES = new Set(["home", "plan", "events", "event", "event-stories", "event-resources", "story", "companies", "login", "signup", "forgot"]);
