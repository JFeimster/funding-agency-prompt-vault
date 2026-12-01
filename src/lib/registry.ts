import broker from '../data/registry.json';
import funding from '../data/collections/business-funding-ai-prompts/registry.json';
import brokerFlows from '../data/workflows.json';
import fundingFlows from '../data/collections/business-funding-ai-prompts/workflows.json';

export type Variable = { key: string; placeholder: string; label: string; type: string; required: boolean };
export type Prompt = { id: string; number: number; slug: string; title: string; category: string; use_case: string; template: string; variables: Variable[]; expected_output: string; human_review_required: boolean; version: string; source_url: string; collection: string };
export type Category = { id: string; title: string; tagline: string; prompt_ids: string[]; collection: string };
export type Workflow = { id: string; slug: string; title: string; description?: string; execution_mode: string; steps: { order: number; prompt_id: string; human_review_required: boolean }[]; collection: string };
const packages = [broker, funding];
export const collections = packages.map(p => ({ ...p.collection, slug: p.collection.id === 'business-funding-ai-prompts' ? 'business-funding' : p.collection.id }));
export const prompts: Prompt[] = packages.flatMap(p => p.prompts.map(item => ({ ...item, collection: p.collection.id })));
export const categories: Category[] = packages.flatMap(p => p.collection.categories.map(item => ({ ...item, collection: p.collection.id })));
export const workflows: Workflow[] = [brokerFlows, fundingFlows].flatMap((p, i) => p.workflows.map(item => ({ ...item, slug: item.id, collection: packages[i].collection.id })));
export const findPrompt = (slugOrId: string) => prompts.find(p => p.slug === slugOrId || p.id === slugOrId);
export const findWorkflow = (slug: string) => workflows.find(w => w.slug === slug || w.id === slug);
export const getMaster = (collection: string) => packages.find(p => p.collection.id === collection)?.collection.master_prompt;
export const categoryTitle = (category: string) => categories.find(c => c.id === category)?.title ?? category;
export const collectionTitle = (collection: string) => collections.find(c => c.id === collection)?.title ?? collection;
