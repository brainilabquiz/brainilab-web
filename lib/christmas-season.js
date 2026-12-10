const madridDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid', month: 'numeric', day: 'numeric'
});

export function christmasHome(html, now = Date.now()) {
  const date = madridDate.formatToParts(now);
  const month = Number(date.find(part => part.type === 'month').value);
  const day = Number(date.find(part => part.type === 'day').value);
  if (month === 12 || (month === 1 && day <= 6)) return html;
  return html.replace(/<!-- christmas-home:start -->[\s\S]*?<!-- christmas-home:end -->/g, '');
}
