
export const placeholders=(text:string)=>[...new Set(Array.from(text.matchAll(/\[([^\]\n]+)\]/g),m=>m[1]))];
export const slugify=(text:string)=>text.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function inspectPrompt(text:string){
 const vars=placeholders(text);
 const sections=['role','task','context','output','constraints'].map(key=>({key,present:new RegExp('\\b'+key+'\\b','i').test(text)}));
 return {words:text.trim()?text.trim().split(/\s+/).length:0,characters:text.length,variables:vars,sections,notes:sections.filter(x=>!x.present).map(x=>'Consider specifying '+x.key+'.')};
}
export function compileTool(id:string,values:Record<string,string>,fields:string[],vars:Record<string,string>={}):string{
 const v=(n:number)=>values[fields[n]]?.trim()||'';
 const section=(name:string,value:string)=>value?'## '+name+'\n'+value:'';
 const generic=()=>fields.map((label,i)=>section(label,v(i))).filter(Boolean).join('\n\n');
 switch(id){
 case 'prompt-analyzer':return JSON.stringify(inspectPrompt(v(0)),null,2);
 case 'prompt-variables':return v(0).replace(/\[([^\]\n]+)\]/g,(token:string,key:string)=>vars[key]?.trim()||token);
 case 'prompt-testing':{const pairs=Object.fromEntries(v(1).split('\n').filter(x=>x.includes('=')).map(x=>[x.slice(0,x.indexOf('=')).trim(),x.slice(x.indexOf('=')+1).trim()]));const result=v(0).replace(/\[([^\]\n]+)\]/g,(token:string,key:string)=>pairs[key]||token);return JSON.stringify({structuralChecks:inspectPrompt(v(0)),unresolved:placeholders(result),assembled:result,modelExecution:false},null,2);}
 case 'prompt-converter':if(v(1).toLowerCase()==='yaml')return 'prompt: '+JSON.stringify(v(0));if(v(1).toLowerCase()==='xml')return '<prompt>'+v(0).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</prompt>';return v(1).toLowerCase()==='json'?JSON.stringify({prompt:v(0)},null,2):v(1).toLowerCase()==='markdown'?'# Prompt\n\n'+v(0):v(0);
 case 'prompt-generator':return [section('Role',v(1)),section('Task',v(0)),section('Audience',v(2)),section('Context',v(3)),section('Output',v(4)),section('Constraints',v(5))].filter(Boolean).join('\n\n');
 case 'prompt-optimizer':return [section('Task',v(0)),section('Desired outcome',v(1)),section('Inputs',v(2)),section('Output',v(3)),section('Constraints',v(4)),section('Execution instructions','Ask for missing facts when necessary. Use the supplied information, distinguish assumptions, and deliver the requested artifact in the specified format.')].filter(Boolean).join('\n\n');
 case 'skill-builder':return '---\nname: '+JSON.stringify(slugify(v(0))||'draft-skill')+'\ndescription: '+JSON.stringify(v(1))+'\n---\n\n'+fields.slice(2).map((x,i)=>section(x,v(i+2))).filter(Boolean).join('\n\n');
 case 'mcp-config-builder':{const name=slugify(v(0));const transport=v(1).toLowerCase();if(!name||!v(2)||!['stdio','http'].includes(transport))return 'Enter a server name, stdio or http transport, and a known command or URL.';if(transport==='http'){try{const url=new URL(v(2));if(!['https:','http:'].includes(url.protocol))throw Error();}catch{return 'Enter a valid HTTP(S) endpoint.';}}return JSON.stringify({mcpServers:{[name]:transport==='stdio'?{command:v(2),args:v(3).split('\n').filter(Boolean)}:{url:v(2)}}},null,2);}
 default:return generic();
 }
}
