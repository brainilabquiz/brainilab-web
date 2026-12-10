// These standalone Academy pages are deployed with the Worker assets. The
// editorial catalogue still owns the other Learn articles and learning paths.
export const digitalSkillsHub='/learn/digital-skills/';
export const digitalSkillsGuide=digitalSkillsHub+'teaching-guide/';
export const digitalSkillsCourses=Object.freeze([
 'accessible-web-design',
 'digital-safety',
 'practical-generative-ai-literacy',
 'python-automation',
 'spreadsheet-data-analysis',
].map(slug=>digitalSkillsHub+slug+'/'));
export const digitalSkillsIndex=Object.freeze([digitalSkillsHub,...digitalSkillsCourses]);
export function digitalSkillsLastmod(pathname){
 return pathname===digitalSkillsHub+'practical-generative-ai-literacy/'?'2026-12-10':'2026-12-04';
}

const publicPages=new Set([...digitalSkillsIndex,digitalSkillsGuide]);
export function digitalSkillsPage(pathname){
 const canonical=pathname.replace(/\/index\.html$/,'/').replace(/\/?$/,'/');
 return publicPages.has(canonical)?canonical:null;
}
