const VIEW_KEYS = ["week", "kw", "cat", "period"];
const SECTIONS = ["#this-week", "#trends", "#keywords", "#how"];

/** Before the project page took the root, the dashboard lived there and kept its picks in the address.
 * Returns where such an old link now belongs, or null for a plain visit to the project page. */
export function dashboardTarget(search: string, hash: string): string | null {
  const q = new URLSearchParams(search);
  const hasView = VIEW_KEYS.some((k) => q.has(k));
  if (!hasView && !SECTIONS.includes(hash)) return null;
  return `/dashboard${search}${hash}`;
}
