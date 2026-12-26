import {validateText} from './core.mjs?v=24';
import {cairoDate} from './auvo-daily.mjs?v=24';
import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
// Existing names are canonical identifiers, so previously assigned work remains valid.
export function groupNames(state){
 const removed=new Set(state.removedGroups??[]);
 return [...new Set([...(state.groupCatalog??[]),...state.students.filter(st=>!st.replacedBy&&!st.removedAt).map(s=>s.group)].filter(g=>typeof g==='string'&&g.trim()&&!removed.has(g)))].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
}
export function ensureGroup(state,name){
 const clean=validateText(String(name??'').trim(),80);
 const existing=[...groupNames(state),...(state.removedGroups??[])].find(g=>g.toLocaleLowerCase()===clean.toLocaleLowerCase());
 const canonical=existing??clean;
 state.removedGroups=(state.removedGroups??[]).filter(g=>g!==canonical);
 state.groupCatalog=[...new Set([...groupNames(state),canonical])];
 return canonical;
}
export function groupMembers(state,group){return (state.removedGroups??[]).includes(group)?[]:state.students.filter(st=>st.active!==false&&!st.removedAt&&st.group===group)}
export function removeGroup(s,group,today=cairoDate()){
 if(!groupNames(s).includes(group))throw Error('Group not found.');
 if(s.students.some(st=>!st.replacedBy&&!st.removedAt&&st.active!==false&&!isPreviewStudent(st)&&st.group===group))throw Error('Move or archive this group’s active students before removing the group.');
 const slots=(s.weeklyTimetable??[]).filter(t=>t.target==='group:'+group&&t.active!==false);
 const ids=new Set(slots.map(t=>t.id));
 for(const slot of slots){slot.active=false;slot.stoppedOn=today;}
 const protectedSession=x=>x.status==='cancelled'||x.termArchiveId||x.lessonSummary||x.nextLesson||x.lessonPrivate||Object.keys(x.evaluations??{}).length||(s.attendance??[]).some(a=>a.sessionId===x.id)||(s.ledger??[]).some(a=>a.sessionId===x.id)||(s.assignments??[]).some(a=>a.sessionId===x.id);
 s.sessions=s.sessions.filter(x=>!ids.has(x.weeklySlotId)||x.date<=today||protectedSession(x));
 for(const x of s.sessions){if(x.date>today&&x.group===group&&x.scope!=='individual'&&!x.studentId&&!protectedSession(x)&&!x.historical){x.status='cancelled';x.groupRemoved=true;}}
 s.removedGroups=[...new Set([...(s.removedGroups??[]),group])];
 s.groupCatalog=(s.groupCatalog??[]).filter(g=>g!==group);
 return group;
}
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
