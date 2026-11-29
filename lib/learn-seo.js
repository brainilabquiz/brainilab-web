import {organization} from './brand-identity.js';
import {articlePreviewImage} from './article-preview-images.js';
import {articleTimestamp} from './article-date.js';
import {topicAnchor} from './learn-topic-index.js';
export {organization};
const BASE='https://brainilabgames.com';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function personSchema(a){
 if(!a?.name)return {'@type':'Organization',name:'BrainiLab',url:BASE+'/about/#editorial'};
 return {'@type':'Person','@id':BASE+'/about/#'+a.slug,name:a.name,...(a.visible?{url:BASE+'/about/#'+a.slug}:{}),...(a.role?{jobTitle:a.role}:{}),...(a.biography?{description:a.biography}:{}),...(a.photo?{image:a.photo.startsWith('/')?BASE+a.photo:a.photo}:{}),...(a.socials?.length?{sameAs:a.socials.map(s=>s.url).filter(u=>/^https:\/\//.test(u))}:{})};
}
export function articleAuthor(a){
 if(!a.author?.name)return '<a rel="author" href="/about/#editorial">BrainiLab</a>';
 return a.author.visible
  ?`<a rel="author" href="/about/#${escape(a.author.slug)}">${escape(a.author.name)}</a>`
  :`<span>${escape(a.author.name)}</span>`;
}
export function articleByline(a,{showUpdated=false}={}){
 const published=articleTimestamp(a.publishedAt),stamp=Date.parse(published);
 const label=value=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(value);
 const date=Number.isFinite(stamp)?` · Published <time data-article-date="published" datetime="${escape(published)}">${label(stamp)}</time>`:'';
 const modified=articleTimestamp(a.updatedAt||a.publishedAt),modifiedStamp=Date.parse(modified);
 const updated=showUpdated&&Number.isFinite(stamp)&&Number.isFinite(modifiedStamp)&&modifiedStamp>=stamp?` · Updated <time data-article-date="modified" datetime="${escape(modified)}">${label(modifiedStamp)}</time>`:'';
 return `<p class="article-byline">By ${articleAuthor(a)}${date}${updated} · <a href="/suggestions/">Suggest a correction</a></p>`;
}
export function learnSchema(articles,article,paths=[]){
 const url=BASE+(article?'/learn/'+article.slug+'/':'/learn/');
 const absoluteImage=src=>src.startsWith('/')?BASE+src:src;
 const cover=article&&absoluteImage(article.cover.src);
 const preview=article&&articlePreviewImage(article.cover);
 const image=preview?[cover,absoluteImage(preview.src)]:cover;
 const crumbs=[{name:'Home',item:BASE+'/'},{name:'Learn',item:BASE+'/learn/'}];
 if(article){
  crumbs.push({name:article.topic,item:BASE+'/learn/topics/#'+topicAnchor(article.topic)});
  crumbs.push({name:article.title,item:url});
 }
 const page=article?{'@type':'Article','@id':url+'#article',url,headline:article.title,description:article.description,image,datePublished:articleTimestamp(article.publishedAt),dateModified:articleTimestamp(article.updatedAt||article.publishedAt),author:personSchema(article.author),publisher:{'@id':organization['@id']},mainEntityOfPage:url,inLanguage:'en',isAccessibleForFree:true,articleSection:article.topic,citation:article.sources.map(s=>s.url.startsWith('/')?BASE+s.url:s.url)}:{'@type':'CollectionPage','@id':url,name:'BrainiLab Learn',url,inLanguage:'en',publisher:{'@id':organization['@id']},hasPart:articles.map(a=>({'@type':'Article',headline:a.title,url:BASE+'/learn/'+a.slug+'/'}))};
 if(article?.articleKind==='opinion')page.genre='Opinion';
 if(!article)page.hasPart.push(...paths.map(p=>({'@type':'LearningResource',name:p.title,url:BASE+'/learn/paths/'+p.slug+'/'})));
 return {'@context':'https://schema.org','@graph':[organization,page,{'@type':'BreadcrumbList',itemListElement:crumbs.map((c,i)=>({'@type':'ListItem',position:i+1,...c}))}]};
}
export function learnFeed(articles){
 const ordered=[...articles].sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0)||a.slug.localeCompare(b.slug));
 const items=ordered.map(a=>`<item><title>${escape(a.title)}</title><link>${BASE}/learn/${a.slug}/</link><guid isPermaLink="true">${BASE}/learn/${a.slug}/</guid><description>${escape(a.description)}</description><category>${escape(a.topic)}</category>${Number.isFinite(Date.parse(a.publishedAt))?'<pubDate>'+new Date(a.publishedAt).toUTCString()+'</pubDate>':''}</item>`).join('');
 return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>BrainiLab Learn</title><link>${BASE}/learn/</link><description>Curious questions, clear answers and games to try.</description><language>en</language><atom:link href="${BASE}/learn/feed.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>`;
}
