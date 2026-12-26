import {validateText} from './core.mjs?v=17';
// Existing names are canonical identifiers, so previously assigned work remains valid.
export function groupNames(state){
 return [...new Set([...(state.groupCatalog??[]),...state.students.map(s=>s.group)].filter(g=>typeof g==='string'&&g.trim()))].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
}
export function ensureGroup(state,name){
 const clean=validateText(String(name??'').trim(),80);
 const existing=groupNames(state).find(g=>g.toLocaleLowerCase()===clean.toLocaleLowerCase());
 const canonical=existing??clean;
 state.groupCatalog=[...new Set([...groupNames(state),canonical])];
 return canonical;
}
export function groupMembers(state,group){return state.students.filter(st=>st.active!==false&&st.group===group)}
export function audienceOptions(state,target){
 if(typeof target!=='string')return [];
 return target.startsWith('group:')?groupMembers(state,target.slice(6)):target.startsWith('student:')?state.students.filter(st=>st.active!==false&&st.id===target.slice(8)):[];
}
export function selectedAudience(state,target,excludedIds=[]){
 const members=audienceOptions(state,target);
 if(!Array.isArray(excludedIds)||excludedIds.some(id=>typeof id!=='string'||!members.some(m=>m.id===id)))throw Error('The selection changed. Choose the recipients again.');
 const exclusions=new Set(excludedIds);
 const selected=members.filter(m=>!exclusions.has(m.id));
 if(!selected.length)throw Error('Choose at least one active recipient.');
 return selected;
}
export function broadcastPlan(state,target,excludedIds,text){
 const message=String(text??'').trim();if(!message||message.length>1000)throw Error('Write 1–1000 characters.');
 const members=selectedAudience(state,target,excludedIds);
 return {id:globalThis.crypto.randomUUID(),target,text:message,recipients:members.map(m=>({id:m.id,name:m.name}))};
}
