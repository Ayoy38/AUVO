import {uid,validateText} from './core.mjs?v=31';
import {cairoDate} from './auvo-daily.mjs?v=31';
import {cairoMillis} from './auvo-timed.mjs?v=31';

const current=x=>!x?.termArchiveId;
const before=(date,time,now)=>{try{return cairoMillis(date,time||'00:00')<=now;}catch{return date<cairoDate(new Date(now));}};
function occurred(s,x,now){return before(x.date,x.time,now)||s.attendance.some(a=>a.sessionId===x.id);}
export function termPreview(s,now=Date.now()){
 const assignments=s.assignments.filter(current),attempts=s.attempts.filter(current),materials=s.materials.filter(current),certificates=(s.certificates??[]).filter(current);
 const sessions=s.sessions.filter(x=>current(x)&&occurred(s,x,now));
 const awards=(s.groupProfiles??[]).flatMap(x=>x.rewards??[]).filter(current);
 return {assignments:assignments.length,attempts:attempts.length,materials:materials.length,certificates:certificates.length,sessions:sessions.length,groupRewards:awards.length,activeTimed:assignments.filter(a=>a.timed&&a.published&&!a.cancelled&&((a.startMs<=now&&now<a.endMs)||Object.values(a.retakeGrants??{}).some(g=>g.openMs<=now&&now<g.closeMs))).length};
}
function flag(x,id,hide=false){x.termArchiveId=id;if(hide){x.publishedBeforeArchive=x.published!==false;x.published=false;}}
export function archiveTerm(s,oldLabel,newLabel,now=Date.now()){
 const label=validateText(oldLabel,70),next=validateText(newLabel,70);
 if(label.toLowerCase()===next.toLowerCase())throw Error('Choose a different name for the new term.');
 const count=termPreview(s,now);
 if(count.activeTimed)throw Error('A timed exam is in progress. Wait until it ends before archiving.');
 if(!count.assignments&&!count.attempts&&!count.materials&&!count.certificates&&!count.sessions&&!count.groupRewards)throw Error('Nothing to archive yet.');
 const id=uid(),meta={id,label,nextLabel:next,archivedAt:new Date(now).toISOString(),date:cairoDate(new Date(now)),count};
 for(const x of s.assignments.filter(current))flag(x,id,true);
 for(const x of s.attempts.filter(current))flag(x,id);
 for(const x of s.materials.filter(current))flag(x,id,true);
 for(const x of (s.certificates??[]).filter(current))flag(x,id);
 for(const x of s.sessions.filter(x=>current(x)&&occurred(s,x,now)))flag(x,id);
 for(const p of (s.groupProfiles??[]))for(const x of (p.rewards??[]).filter(current))flag(x,id);
 (s.termArchives??=[]).push(meta);s.activeTerm=next;return meta;
}
function unflag(x,id,hide=false){if(x.termArchiveId!==id)return;if(hide){x.published=x.publishedBeforeArchive!==false;delete x.publishedBeforeArchive;}delete x.termArchiveId;}
export function undoTermArchive(s,id,now=Date.now()){
 const archives=s.termArchives??[],last=archives.at(-1);
 if(!last||last.id!==id)throw Error('Only the latest term archive can be undone.');
 // Any new learning record or completed lesson means merging two terms would be unsafe.
 const n=termPreview(s,now);
 if(n.assignments||n.attempts||n.materials||n.certificates||n.groupRewards||n.sessions)throw Error('The new term already has records. Keep both terms separate and download the previous archive instead.');
 for(const x of s.assignments)unflag(x,id,true);for(const x of s.attempts)unflag(x,id);
 for(const x of s.materials)unflag(x,id,true);for(const x of s.certificates??[])unflag(x,id);
 for(const x of s.sessions)unflag(x,id);for(const p of s.groupProfiles??[])for(const x of p.rewards??[])unflag(x,id);
 archives.pop();s.activeTerm=last.label;return last;
}
export function termArchiveRecord(s,id){
 const meta=(s.termArchives??[]).find(a=>a.id===id);if(!meta)throw Error('Term archive unavailable.');
 const match=x=>x.termArchiveId===id;
 const sessions=s.sessions.filter(match),ids=new Set(sessions.map(x=>x.id));
 // Private teacher export, no authentication secrets or student logins. Attendance/finance remain live separately.
 return {format:'AUVO private academic term archive v1',term:meta,students:s.students.filter(x=>!x.replacedBy).map(x=>({id:x.id,name:x.name,group:x.group,grade:x.grade})),assignments:s.assignments.filter(match),attempts:s.attempts.filter(match),materials:s.materials.filter(match),certificates:(s.certificates??[]).filter(match),groupRewards:(s.groupProfiles??[]).map(p=>({group:p.group,rewards:(p.rewards??[]).filter(match)})).filter(p=>p.rewards.length),sessions,attendance:s.attendance.filter(a=>ids.has(a.sessionId)),note:'Private teacher archive. Financial ledger, accounts, schedules, question bank, student messages and live activity remain unchanged. Uploaded bytes stay in private storage; this JSON is a record export, not a copy of file bytes.'};
}
