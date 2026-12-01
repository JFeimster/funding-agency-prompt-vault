import {readFileSync} from 'node:fs';
const {routes}=JSON.parse(readFileSync('SITE-ROUTE-BLUEPRINT.json','utf8'));
if(new Set(routes).size!==routes.length)throw Error('Duplicate route');
const app=readFileSync('src/App.tsx','utf8');
for(const p of ['/prompts/:slug','/collections/:slug','/categories/:slug','/workflows/:slug'])if(!app.includes('path="'+p+'"'))throw Error('Missing handler '+p);
console.log('Route inventory: '+routes.length);
