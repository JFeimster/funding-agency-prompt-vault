import type { Variable } from './registry';
export function substitute(template: string, variables: Variable[], values: Record<string,string>) {
  const map = new Map(variables.map(v => [v.placeholder, v]));
  const unresolved: string[] = [];
  const text = template.replace(/\[[^\]\n]+\]/g, token => {
    const variable = map.get(token);
    if (!variable) return token;
    const value = values[variable.key]?.trim();
    if (value) return value;
    unresolved.push(token);
    return token;
  });
  return { text, unresolved };
}
export function assemble(template: string, variables: Variable[], values: Record<string,string>, master?: { paragraphs: string[]; variables: Variable[] }, context: Record<string,string> = {}) {
  const task = substitute(template, variables, values);
  if (!master) return task;
  const prefix = substitute(master.paragraphs.join('\n\n'), master.variables, context);
  return { text: `${prefix.text}\n\n--- TASK ---\n\n${task.text}`, unresolved: [...prefix.unresolved, ...task.unresolved] };
}
