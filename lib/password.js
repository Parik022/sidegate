import {randomBytes, scrypt as slow, timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";

/* Passwords are never kept. What is kept is made from the password by a function that is slow on purpose,
   so a stolen copy of the database is no use for guessing. The settings are the ones OWASP recommends. */
const scrypt = promisify(slow), COST = {N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26};
const work = (password, salt) => scrypt(password.normalize("NFKC"), salt, 32, COST);

export async function scramble(password) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await work(password, salt)).toString("base64url")}`;
}
/* With no kept password this takes just as long, so the answer time doesn't show whether there is an account. */
export async function matches(password, kept) {
  const [salt, key] = (kept || `${"A".repeat(22)}.${"A".repeat(43)}`).split(".").map(part => Buffer.from(part, "base64url"));
  return timingSafeEqual(await work(password, salt), key) && !!kept;
}

const COMMON = new Set(["12345678", "123456789", "1234567890", "password", "password1", "password123", "qwertyuiop", "qwerty123", "11111111", "00000000", "iloveyou", "abcd1234", "abc12345", "india123", "india@123", "admin123", "admin@123", "pass@123", "password@123", "welcome1", "welcome123", "87654321", "sidegate", "asdfghjkl", "1q2w3e4r"]);
/* Says what is wrong with a new password, or nothing if it is fine. */
export function weakness(password, email) {
  if (typeof password !== "string" || [...password].length < 8) return "Use a password of 8 characters or more.";
  if (password.length > 200) return "Use a password under 200 characters.";
  if (COMMON.has(password.toLowerCase()) || /^(.)\1*$/.test(password)) return "That password is too easy to guess. Try three or four words together.";
  if (password.toLowerCase() === email || password.toLowerCase() === email.split("@")[0]) return "Don't use your email address as your password.";
  return "";
}
