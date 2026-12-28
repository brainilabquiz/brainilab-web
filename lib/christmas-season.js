import {seasonShelfActive} from './season-shelf.js';

export function christmasHome(html, now = Date.now()) {
  if (seasonShelfActive(now)) return html;
  return html.replace(/<!-- christmas-home:start -->[\s\S]*?<!-- christmas-home:end -->/g, '');
}
