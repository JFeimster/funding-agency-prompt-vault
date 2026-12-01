
export type AssetKind='projects'|'templates'|'agents'|'skills';
export type WorkspaceAsset={id:string;name:string;body:string;updated:string};
export type SavedState={favorites:string[];recent:string[];stacks:Record<string,string[]>;collections:Record<string,string[]>;profiles:Record<string,Record<string,string>>;assets:Record<AssetKind,WorkspaceAsset[]>;preferences:{density:'list'|'grid'|'dense'}};
export const blankState=():SavedState=>({favorites:[],recent:[],stacks:{},collections:{},profiles:{},assets:{projects:[],templates:[],agents:[],skills:[]},preferences:{density:'list'}});
const key='funding-agency-prompt-vault:v1';
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const strings=(x:unknown):x is string[]=>Array.isArray(x)&&x.every(v=>typeof v==='string');
const mapOfStrings=(x:unknown):x is Record<string,string[]>=>object(x)&&Object.values(x).every(strings);
const validAssets=(x:unknown):x is WorkspaceAsset[]=>Array.isArray(x)&&x.every(v=>object(v)&&typeof v.id==='string'&&typeof v.name==='string'&&typeof v.body==='string'&&typeof v.updated==='string');
export function normalizeState(input:unknown):SavedState{
 if(!object(input))throw Error('Workspace must be a JSON object.');
 const result=blankState();
 for(const k of ['favorites','recent'] as const){if(input[k]!==undefined){if(!strings(input[k]))throw Error('Invalid '+k);result[k]=input[k];}}
 for(const k of ['stacks','collections'] as const){if(input[k]!==undefined){if(!mapOfStrings(input[k]))throw Error('Invalid '+k);result[k]=input[k];}}
 if(input.profiles!==undefined){if(!object(input.profiles)||!Object.values(input.profiles).every(v=>object(v)&&Object.values(v).every(s=>typeof s==='string')))throw Error('Invalid profiles');result.profiles=input.profiles as SavedState['profiles'];}
 if(input.assets!==undefined){if(!object(input.assets))throw Error('Invalid assets');for(const k of ['projects','templates','agents','skills'] as const){const v=input.assets[k];if(v!==undefined){if(!validAssets(v))throw Error('Invalid '+k);result.assets[k]=v;}}}
 if(object(input.preferences)&&['list','grid','dense'].includes(String(input.preferences.density)))result.preferences.density=input.preferences.density as SavedState['preferences']['density'];
 return result;
}
export function readState():SavedState{try{return normalizeState(JSON.parse(localStorage.getItem(key)||'{}'));}catch{return blankState();}}
export function writeState(state:SavedState){try{localStorage.setItem(key,JSON.stringify(state));}catch{/* Storage unavailable. */}}
export function clearState(){try{localStorage.removeItem(key);}catch{/* Storage unavailable. */}}
