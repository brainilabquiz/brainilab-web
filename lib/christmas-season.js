import {seasonShelfActive} from './season-shelf.js';

export function christmasHome(html, now = Date.now()) {
  if (seasonShelfActive(now)) return html;
  if (now >= Date.parse('2026-12-27T23:00:00Z') && now < Date.parse('2027-01-07T23:00:00Z')) {
    html = html.replace('<!-- christmas-home:start -->', '<a class="year-strip" href="/new-year-2026/"><span>2026</span><strong>New Year Special<small>12 questions about the year</small></strong><b>Play quiz &rarr;</b></a><!-- christmas-home:start -->');
  }
  return html.replace(/<!-- christmas-home:start -->[\s\S]*?<!-- christmas-home:end -->/g, '');
}
