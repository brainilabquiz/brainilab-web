import {withoutLearningLinks} from './retired-learning-links.mjs';
import {newTabLinks} from '../lib/link-policy.js';
import {brandPage} from '../lib/brand-identity.js';
import {assetVersion,versionAssets,lazyFeatureVersions,featureLoaders} from '../lib/asset-versions.js';
import {pageStyles} from '../lib/page-styles.js';
import {gamePageDates} from '../lib/game-page-dates.js';
import {homeConsent} from '../lib/home-consent.js';
import {homeFirstPaint,homeConsentFirstResponse,homeSeasonFirstPaint} from '../lib/home-first-paint.js';
import {brandLogoAVIF} from '../lib/brand-logo-images.js';
import {skipToContent} from './skip-to-content.mjs';
import {entryConsent} from '../lib/entry-consent.js';
import {decorateGameTimes} from '../lib/game-play-times.js';
import {buildAcademyCatalog} from './build-academy-catalog.mjs';
// Publish one clean directory; keep editable sources and historical notes out.
import {build} from 'esbuild';
import {mkdir,copyFile,rm,lstat,stat,readdir,readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import './check-site-integrity.mjs';
import './test-asset-versions.mjs';
import './test-learning-cache.mjs';
execFileSync(process.execPath,['tools/test-learn-source.mjs'],{stdio:'inherit'});
import './test-learn-runtime.mjs';
import './test-learn-opinion.mjs';
execFileSync(process.execPath,['--test','tools/test-editorial-publish.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-editorial-first-party-exception.mjs'],{stdio:'inherit'});
import './test-learn-store.mjs';
import './test-site-health.mjs';
import './test-news-source-history.mjs';
execFileSync(process.execPath,['--test','tests/breaking-news.test.mjs','tests/news-*.test.mjs'],{stdio:'inherit'});
import './test-release-check.mjs';
import './test-preview-propagation.mjs';
import './test-release-schema.mjs';
import './test-visible-article-dates.mjs';
import './test-game-page-dates.mjs';
execFileSync(process.execPath,['--max-old-space-size=96','tools/test-learn-resources.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-navigation.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-schema-navigation.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-seo-rendered.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-review-return.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-decision-open.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-decision-drafts.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-public-check-session.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-studio.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-studio-action-drafts.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['tools/test-growth-studio-action-editing.mjs'],{stdio:'inherit'});
import './test-academy-schema.mjs';
import './test-learning-discovery.mjs';
import './test-sitemap-dates.mjs';
import './test-result-receipts.mjs';
import './test-result-cross-device.mjs';
import './test-guest-auth.mjs';
import './test-halloween-legacy.mjs';
import './test-admin-operations-model.mjs';
import './test-admin-game-analytics.mjs';
execFileSync(process.execPath,['tools/test-admin-search-ime.mjs'],{stdio:'inherit'});
import './test-quiz-entry-order-up.mjs';
import './test-home-entry.mjs';
import './test-home-startup.mjs';
import './test-latest-video.mjs';
import './test-knowledge-video.mjs';
import './test-knowledge-shorts.mjs';
import './test-home-videos.mjs';
import './test-home-video-schema.mjs';
import './test-factual-revisions.mjs';
import './validate-game-batches.mjs';
import './test-brand-identity.mjs';
import './test-preferred-source.mjs';
import './test-content-links.mjs';
import './test-page-itemlists.mjs';
import './test-article-previews.mjs';
import './test-image-sitemap.mjs';
import './test-brand-logo-images.mjs';
import './test-catalogue-readings.mjs';
import './test-page-styles.mjs';
import './test-entry-consent.mjs';
import './test-cryptic.mjs';

const root=path.resolve('.');
await build({entryPoints:['editor/cryptic.js'],outfile:'assets/js/cryptic.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
const videoBundle=await build({entryPoints:['editor/video-recommendations.js'],write:false,bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
const videoMarker='/* related-video bundle */';
for(const file of ['shell.bundle.js','home-legacy.bundle.js']){
  const target='assets/js/'+file;
  const source=await readFile(target,'utf8');
  await writeFile(target,source.split(videoMarker)[0].trimEnd()+'\n'+videoMarker+'\n'+videoBundle.outputFiles[0].text);
}
await build({entryPoints:['editor/admin-growth.js'],outfile:'assets/js/admin-growth.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
await build({entryPoints:['editor/studio-app.js'],outfile:'assets/js/growth-studio.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
await build({entryPoints:['editor/reasoning.js'],outfile:'assets/js/reasoning.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
await build({entryPoints:['editor/admin-articles.js'],outfile:'assets/js/admin-articles.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
await build({entryPoints:['editor/admin-learning.js'],outfile:'assets/js/admin-learning.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
await build({entryPoints:['editor/learning-progress.js'],outfile:'assets/js/learning-paths.bundle.js',bundle:true,format:'iife',platform:'browser',minify:true,target:'es2020',legalComments:'none'});
execFileSync(process.execPath,['tools/test-article-share.mjs'],{stdio:'inherit'});
const output=path.resolve(root,'dist');
if(path.relative(root,output)!=='dist') throw new Error('Unsafe build output');
const previous=await lstat(output).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
if(previous?.isSymbolicLink()) throw new Error('Build output must not be a symlink');
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
const files=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const rootPublic=new Set(['ads.txt','robots.txt','sitemap.xml','sw.js','_headers','_redirects']);
async function generatedPages(directory){
  const pages=[];
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const filename=path.join(directory,entry.name);
    if(entry.isDirectory()) pages.push(...await generatedPages(filename));
    else if(entry.name.endsWith('.html'))pages.push(path.relative(root,filename).replaceAll('\\','/'));
  }
  return pages;
}
const candidates=new Set(['assets/js/home-shell.bundle.js','assets/js/home-avatar.bundle.js','assets/js/home-legacy.bundle.js','assets/js/growth-studio.bundle.js','assets/js/cryptic.bundle.js','assets/data/learn-game-links.json','learn/feed.xml','assets/js/admin-growth.bundle.js','assets/css/admin-growth.css','assets/js/admin-learning.bundle.js','assets/js/learning-paths.bundle.js','assets/js/admin-articles.bundle.js',...files.filter(file=>!file.startsWith('tools/')&&(file.startsWith('assets/')||file.endsWith('.html')||rootPublic.has(file))),...await generatedPages(path.join(root,'learn'))]);
const publicFiles=[];
for(const file of candidates){
  // The editorial generator can unpublish a previously tracked article.
  const info=await stat(path.join(root,file)).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
  if(info?.isFile())publicFiles.push(file);
}
// Immutable CSS/JS URLs follow the actual published bytes, including generated bundles.
const assetVersions=new Map();
let original=0,compressed=0,count=0;
for(const file of publicFiles){
  const source=path.join(root,file),target=path.join(output,file);
  await mkdir(path.dirname(target),{recursive:true});
  if(/\.(js|css)$/.test(file)){
    // Third-party copies keep the exact bytes that were reviewed (e.g. the pinned supabase-js).
    if(file.startsWith('assets/js/vendor/'))await copyFile(source,target);
    else await build({entryPoints:[source],outfile:target,bundle:false,minify:true,sourcemap:false,target:'es2020',legalComments:'none'});
    assetVersions.set(file,assetVersion(await readFile(target)));
    original+=(await stat(source)).size;compressed+=(await stat(target)).size;count++;
  }else if(!file.endsWith('.html')) await copyFile(source,target);
}
// A changed lazy feature must invalidate the loader even when its HTML entry
// point has no direct script tag for that feature (for example profile social).
const featureManifest=Buffer.from(`window.BrainiFeatureVersions=Object.freeze(${JSON.stringify(lazyFeatureVersions(assetVersions))});\n`);
for(const loader of featureLoaders){
  const file='assets/js/'+loader;
  if(!assetVersions.has(file))continue;
  const target=path.join(output,file),bytes=Buffer.concat([featureManifest,await readFile(target)]);
  await writeFile(target,bytes);
  assetVersions.set(file,assetVersion(bytes));compressed+=featureManifest.length;
}
// Runtime-rendered seasonal pages need the same byte-based cache invalidation
// as static HTML. The Worker imports this generated map after the build.
const halloweenPaths=['assets/css/halloween.css','assets/js/halloween-game-model.js','assets/js/halloween-hub.js','assets/js/halloween-games.js'];
const halloweenAssets=Object.fromEntries(halloweenPaths.map(file=>{
  const version=assetVersions.get(file);
  if(!version)throw new Error(`Missing published Halloween asset: ${file}`);
  return [file,'/'+file+'?v='+version];
}));
await writeFile('lib/halloween-assets.js','// Generated by tools/build.mjs from the exact published bytes.\nexport const halloweenAssets=Object.freeze('+JSON.stringify(halloweenAssets)+');\n');
await import('./test-halloween-asset-cache.mjs');
// Typical play time per game, aggregated from completed BrainiLab games (see the file's method).
const gamePlayTimes=JSON.parse(await readFile('assets/data/brainilab-game-play-times-2026-12-10.json','utf8'));
const pageStyleBundles=[];
for(const file of publicFiles.filter(file=>file.endsWith('.html'))){
  let html=skipToContent(gamePageDates(newTabLinks(brandPage(await readFile(path.join(root,file),'utf8'))),'/'+file.replace(/index\.html$/,'')));
  if(file==='index.html'||file==='games/index.html')html=decorateGameTimes(html,gamePlayTimes);
  // A template keeps the vendor tag discoverable in the head without fetching it before consent.
  if(html.includes('assets/js/consent.bundle.js')&&file!=='404.html'&&!/^(?:admin|auth|profile|groups|rankings|leaderboards|plus|suggestions|infra)\//.test(file)){
    html=html.replace('</head>','<template id="ahrefs-pageview"><script src="https://analytics.ahrefs.com/analytics.js" data-key="uo0B4rCai/0TMCB1dX6RUQ" async></script></template>\n</head>');
  }
  if(file==='index.html')html=homeConsent(html,await readFile('assets/js/meta-pixel.js','utf8'));
  const styles=pageStyles(html,file);
  if(styles){
    const contents=(await Promise.all(styles.files.map(css=>readFile(path.join(output,css),'utf8')))).join('\n');
    const target=path.join(output,styles.asset);
    await build({stdin:{contents,loader:'css',sourcefile:styles.asset},outfile:target,bundle:false,minify:true,legalComments:'none',target:'es2020'});
    assetVersions.set(styles.asset,assetVersion(await readFile(target)));
    pageStyleBundles.push({page:file,asset:styles.asset,sheets:styles.files.length});html=styles.html;
  }
  html=brandLogoAVIF(versionAssets(html,file,assetVersions),file);
  if(['games/math-rush/index.html','games/sequence/index.html','learn/index.html'].includes(file))html=entryConsent(html,file,await readFile('assets/js/meta-pixel.js','utf8'),await readFile(path.join(output,'assets/js/consent.bundle.js'),'utf8'));
  html=await homeFirstPaint(html,file,css=>readFile(path.join(output,css),'utf8'));
  if(file==='index.html')html=homeConsentFirstResponse(html,file,await readFile(path.join(output,'assets/js/consent.bundle.js'),'utf8'));
  if(file==='index.html')html=homeSeasonFirstPaint(html,file,await readFile(path.join(output,'assets/css/halloween.css'),'utf8'),halloweenAssets['assets/css/halloween.css']);
  if(!file.startsWith('learn/')&&!file.startsWith('admin/'))html=withoutLearningLinks(html,'/'+file);
  await writeFile(path.join(output,file),html);
}
await buildAcademyCatalog(output);
const profileFile=path.join(output,'profile/index.html');
await writeFile(profileFile,withoutLearningLinks(await readFile(profileFile,'utf8'),'/profile/'));
console.log('Page CSS bundles: '+pageStyleBundles.map(item=>item.page+' '+item.sheets+' sheets → 1').join('; '));
for(const required of ['index.html','404.html','learn/index.html','assets/js/home.bundle.js','_headers']){
  await stat(path.join(output,required));
}
await import('./test-digital-skills-release.mjs');
await import('./test-academy-practice.mjs');
await import('./test-academy-resume.mjs');
await import('./test-academy-workshop-checklist.mjs');
console.log(`Built ${publicFiles.length+1} public files in dist; ${count} JS/CSS files minified (${original} → ${compressed} bytes).`);
const {releaseManifest}=await import('./release-manifest.mjs');
console.log('Release identity: '+JSON.stringify(await releaseManifest(root)));

