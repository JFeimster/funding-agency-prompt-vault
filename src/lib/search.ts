import { categoryTitle, collectionTitle, inCollection, hubMap, type Prompt } from './registry';
export type Filters = { query: string; collection: string; category: string; channel: string; audience: string; output: string };
export function classify(prompt: Prompt) {
  const text = `${prompt.title} ${prompt.use_case}`.toLowerCase();
  const channel = /email/.test(text) ? 'Email' : /social|post/.test(text) ? 'Social' : /call|conversation/.test(text) ? 'Call' : 'Internal';
  const audience = prompt.collection === 'loan-broker-ai-playbook' ? 'Broker' : 'Business owner';
  const output = /checklist/.test(text) ? 'Checklist' : /email/.test(text) ? 'Email' : /plan|strategy/.test(text) ? 'Plan' : 'Draft';
  return { channel:prompt.channel||channel, audience:prompt.audience||audience, output:prompt.output||output };
}
export function searchPrompts(prompts: Prompt[], filters: Filters) {
  const query = filters.query.trim().toLowerCase();
  return prompts.filter(p => {
    const meta = classify(p);
    return (!filters.collection || inCollection(p,filters.collection)) && (!filters.category || (hubMap[filters.category]?.includes(p.category) || p.category === filters.category)) && (!filters.channel || meta.channel === filters.channel) && (!filters.audience || meta.audience === filters.audience) && (!filters.output || meta.output === filters.output) && (!query || [p.id,p.title,p.use_case,p.template,p.expected_output,p.original_template,p.subcategory,p.tags,p.audience,p.channel,categoryTitle(p.category),collectionTitle(p.collection)].join(' ').toLowerCase().includes(query));
  });
}
