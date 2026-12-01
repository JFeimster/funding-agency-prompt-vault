import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const canonical=[...read('src/data/registry.json').prompts,...read('src/data/collections/business-funding-ai-prompts/registry.json').prompts];
const extra=read('src/data/arsenal-expansion.json');
const all=[...canonical,...extra.prompts];
for(const key of ['id','slug'])if(new Set(all.map(p=>p[key])).size!==all.length)throw Error('Duplicate '+key);
for(const p of all)if(!p.title||!p.template||!Array.isArray(p.variables))throw Error('Malformed prompt '+p.id);
for(const p of extra.prompts){if(!p.original_template||!extra.groups.some(g=>g.id===p.category)||p.collection_ids.some(id=>!extra.packs.some(c=>c.id===id)))throw Error('Invalid expansion record '+p.id);}
console.log('Valid prompt inventory: '+all.length);
