import { Section } from "./ThisWeek";

export function HowItWorks() {
  return (
    <Section id="how" title="How the numbers work">
      <ul className="max-w-3xl list-disc space-y-3 pl-5">
        <li><strong>Stories</strong> are Hacker News stories whose title names the keyword. A story can count for more than one keyword.</li>
        <li><strong>Hype score</strong> is 0.5 × stories + 0.3 × total points + 0.2 × total comments, where each part is the keyword&apos;s rank from 0 to 100 among all keywords that week. It compares keywords within a week; it is not a count.</li>
        <li><strong>Unusual</strong> means the keyword&apos;s share of the week&apos;s stories is more than 2 standard deviations above or below its average over the previous 12 weeks, weeks without stories included, and it had 5 or more stories this week or the week before.</li>
        <li><strong>Weeks</strong> run Monday to Sunday, in UTC. The week view offers every complete week; the trend chart also shows the current week so far as a hollow point.</li>
      </ul>
    </Section>
  );
}
