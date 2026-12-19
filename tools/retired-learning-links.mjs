import {JSDOM} from 'jsdom';

// Retain the original bytes of scripts, game markup and unrelated sections.
export function withoutLearningLinks(html, page) {
 const dom = new JSDOM(html, {url: new URL(page, 'https://brainilabgames.com').href, includeNodeLocations: true});
 try {
  const doc = dom.window.document;
  const remove = new Set(doc.querySelectorAll(
   '.home-learn-reads, .academy-resume, [data-game-guides], [data-profile-tab="learn-ai"], [data-profile-section="learn-ai"]'
  ));
  for (const fact of doc.querySelectorAll('.home-facts li')) {
   if (/curious reads?|beginner courses?/i.test(fact.textContent)) remove.add(fact);
  }
  for (const link of doc.querySelectorAll('a[href], link[href]')) {
   const url = new URL(link.href, doc.baseURI);
   if (url.origin === 'https://brainilabgames.com' && /^\/learn(?:\/|$)/.test(url.pathname)) remove.add(link);
  }
  const spans = [...remove].filter(node => {
   for (let parent = node.parentElement; parent; parent = parent.parentElement) if (remove.has(parent)) return false;
   return true;
  }).map(node => dom.nodeLocation(node)).filter(Boolean).sort((a,b) => b.startOffset-a.startOffset);
  for (const {startOffset,endOffset} of spans) html = html.slice(0,startOffset)+html.slice(endOffset);
  return html;
 } finally { dom.window.close(); }
}
