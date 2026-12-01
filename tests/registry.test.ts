import { describe,it,expect } from 'vitest';
import { prompts,collections,categories,workflows,findPrompt } from '../src/lib/registry';
import { substitute,assemble } from '../src/lib/assemble';
import { searchPrompts } from '../src/lib/search';

describe('canonical inventory',()=>{
 it('preserves canonical ids and includes expansion',()=>{expect(prompts).toHaveLength(345);expect(new Set(prompts.map(p=>p.id)).size).toBe(345);expect(new Set(prompts.map(p=>p.slug)).size).toBe(345);expect(prompts.filter(p=>p.id.startsWith('LB-'))).toHaveLength(25);expect(prompts.filter(p=>p.id.startsWith('BF-'))).toHaveLength(15);expect(collections).toHaveLength(22);expect(categories).toHaveLength(8);expect(workflows).toHaveLength(12);expect(prompts.every(p=>p.human_review_required&&p.source_url&&p.template)).toBe(true);});
 it('keeps all workflow references in the registry',()=>{expect(workflows.every(w=>w.execution_mode==='manual-reviewed'&&w.steps.every(s=>findPrompt(s.prompt_id)&&s.human_review_required))).toBe(true);});
});
describe('prompt work',()=>{
 it('substitutes once and preserves missing variables',()=>{const p=findPrompt('LB-001')!;const v=p.variables[0];const output=substitute(p.template,p.variables,{[v.key]:'[literal value]'});expect(output.text).toContain('[literal value]');expect(output.text).not.toContain(v.placeholder);expect(substitute(p.template,p.variables,{}).unresolved).toContain(v.placeholder);});
 it('assembles master context with the approved task',()=>{const p=findPrompt('LB-001')!;const result=assemble(p.template,p.variables,{}, {paragraphs:['Context [x]'],variables:[{key:'x',placeholder:'[x]',label:'X',type:'textarea',required:true}]},{x:'Broker'});expect(result.text).toContain('Context Broker\n\n--- TASK ---');expect(result.text).toContain(p.template);});
 it('searches content and combines filters',()=>{const base={query:'',category:'',collection:'',channel:'',audience:'',output:''};expect(searchPrompts(prompts,{...base,query:'LB-004'}).map(p=>p.id)).toEqual(['LB-004']);expect(searchPrompts(prompts,{...base,collection:'business-funding-ai-prompts'})).toHaveLength(15);expect(searchPrompts(prompts,{...base,collection:'loan-broker-ai-playbook',audience:'Business owner'})).toHaveLength(0);});
});
