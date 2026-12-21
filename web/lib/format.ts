const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-07" → "7 Dec 2026" */
export function day(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

export function storyUrl(id: number): string {
  return `https://news.ycombinator.com/item?id=${id}`;
}

/** "about 2", or "fewer than 1" below one story a week. */
export function typical(mean: number): string {
  return mean >= 1 ? `about ${Math.round(mean)}` : "fewer than 1";
}

export function signed(change: number): string {
  return change > 0 ? `+${change}` : change < 0 ? `-${Math.abs(change)}` : "0";
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function monthName(iso: string): string {
  return MONTH_NAMES[Number(iso.slice(5, 7)) - 1];
}
