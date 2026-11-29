import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execSync} from 'node:child_process';

// Link previews (Nov 2026): every public page a person can open and share (WhatsApp, X, Facebook, Telegram, Slack…)
// carries Open Graph and X card tags with a 1200×630 image. Only redirect stubs and the 404 page are left out.
const pages=execSync('git ls-files "*.html"').toString().split('\n')
  .filter(f=>f&&!/^(tools|docs|dist|admin|auth|editor|infra|content)\//.test(f));
let checked=0;
for(const f of pages){
  const html=readFileSync(f,'utf8');
  if(f==='404.html'||/http-equiv="refresh"/i.test(html))continue;
  checked++;
  const meta=(attr,name)=>{
    const literal=String(name).replace(/[\\^$.*+?()[\]{}|/-]/g,'\\$&');
    const tag=html.match(new RegExp(`<meta[^>]*${attr}="${literal}"[^>]*>`,'i'))?.[0];
    return tag?.match(/content="([^"]*)"/)?.[1];
  };
  for(const name of ['og:title','og:description','og:url','og:image'])assert.ok(meta('property',name),`${f} has ${name}`);
  assert.equal(meta('name','twitter:card'),'summary_large_image',`${f} has a large X card`);
  // Learn covers uploaded in the CMS live in the public Supabase storage bucket.
  assert.match(meta('property','og:image'),/^https:\/\/(?:brainilabgames\.com|wvgcdlxebbybthyuajgb\.supabase\.co\/storage\/v1\/object\/public)\/.+\.(png|jpe?g|webp)$/,`${f} previews an absolute image`);
  assert.match(meta('property','og:url'),/^https:\/\/brainilabgames\.com\//,`${f} previews its canonical address`);
}
assert.ok(checked>=118,`${checked} pages checked`);

// The pages people share most outside search (group invitations, rankings, BrainiLab+) now preview the brand card.
for(const dir of ['rankings','groups','plus','suggestions','privacy','cookies','profile','games/try-first']){
  const html=readFileSync(dir+'/index.html','utf8');
  assert.match(html,/<meta property="og:image" content="https:\/\/brainilabgames\.com\/assets\/brand\/og-card\.png"\/><meta property="og:image:width" content="1200"\/><meta property="og:image:height" content="630"\/>/,dir);
  assert.match(html,new RegExp(`<meta property="og:url" content="https://brainilabgames\\.com/${dir}/"/>`),dir+' url');
  const title=html.match(/<title>([^<]*)<\/title>/)[1];
  assert.ok(html.includes(`<meta property="og:title" content="${title}"/>`),dir+' title matches the page');
}
const card=readFileSync('assets/brand/og-card.png');
assert.deepEqual([card.readUInt32BE(16),card.readUInt32BE(20)],[1200,630],'the brand card is 1200×630');
console.log(`Share preview checks passed (${checked} pages)`);
