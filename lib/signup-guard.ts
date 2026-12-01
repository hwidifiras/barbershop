// Spam sign-ups ("3k FREE CODE >> link" shops): a shop name never contains a link.
// Tests: tests/unit/signup-guard.spec.ts

export function isSpamName(name: string): boolean {
  const n = name.trim()
  return n.length > 60
    || /https?:|www\.|:\/\/|>>|<|>/i.test(n)
    || /\b[a-z0-9-]+\.(com|net|org|io|ru|xyz|top|info|link|click|site|online|shop|me|ly|gl)\b/i.test(n)
}
