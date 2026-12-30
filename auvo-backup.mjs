// Full private backup of the teacher workspace, and a deliberately strict restore.
// Passwords are never part of the workspace, so they are never exported.
import {emptyLiveState} from './auvo-live-model.mjs?v=31';
export const BACKUP_FORMAT='AUVO full backup v1';
const PROJECT='auro-fa65a';
const TRANSIENT=['bookChecks','bookChecksUnavailable','paperSubmissions','paperUnavailable'];
const ACCOUNT=['code','active','archivedAt','removedAt','previousAccountIds'];
const TIMING=['timed','startMs','endMs','durationMinutes','examDate','examTime','examEndDate','examEndTime','attemptMinutes','legacyEndMs','retakeGrants'];
const copy=x=>JSON.parse(JSON.stringify(x));
export function buildBackup(state,now=new Date()){
 const data=copy(state);for(const k of TRANSIENT)delete data[k];
 return {format:BACKUP_FORMAT,project:PROJECT,exportedAt:now.toISOString(),state:data};
}
function keep(target,source,keys){for(const k of keys){if(Object.hasOwn(source,k))target[k]=copy(source[k]);else delete target[k];}}
export function prepareRestore(current,text){
 let file;try{file=JSON.parse(text);}catch{throw Error('This is not a readable AUVO backup file.');}
 if(file?.format!==BACKUP_FORMAT||file.project!==PROJECT||file.state?.version!==1)throw Error('This is not an AUVO full backup.');
 const state=copy(file.state);
 for(const [k,v] of Object.entries(emptyLiveState()))if(Array.isArray(v)&&k!=='widgets'){
  if(state[k]==null)state[k]=[];
  if(!Array.isArray(state[k]))throw Error('This backup is damaged ('+k+').');
 }
 for(const k of TRANSIENT)delete state[k];
 // Accounts must match exactly: a restore never creates, revives or loses a login.
 const now=new Map(current.students.map(s=>[s.id,s]));
 const same=now.size===state.students.length&&state.students.every(s=>now.has(s.id)&&(s.replacedBy??'')===(now.get(s.id).replacedBy??''));
 if(!same)throw Error('Student accounts changed after this backup (added or replaced), so it cannot be restored safely. Choose a newer backup.');
 for(const s of state.students)keep(s,now.get(s.id),ACCOUNT);
 // Exam windows are locked by the database, so keep the current ones.
 for(const a of current.assignments.filter(a=>a.timed)){
  const old=state.assignments.find(x=>x.id===a.id);
  if(!old)throw Error('A timed exam was created after this backup. Choose a newer backup.');
  keep(old,a,TIMING);
  for(const uid of Object.keys(a.retakeGrants??{})){state.attempts=state.attempts.filter(t=>t.assignmentId!==a.id||t.studentId!==uid);state.attempts.push(...copy(current.attempts.filter(t=>t.assignmentId===a.id&&t.studentId===uid)));}
 }
 // Uploaded file bytes are not inside the backup.
 const files=new Set(current.materials.filter(m=>m.kind==='file').map(m=>m.id));
 const restoredIds=new Set(state.materials.map(m=>m.id));
 if([...files].some(id=>!restoredIds.has(id)))throw Error('A file was uploaded after this backup. Choose a newer backup.');
 const before=state.materials.length;
 state.materials=state.materials.filter(m=>m.kind!=='file'||files.has(m.id));
 // Keep the database bookkeeping of today, not of the backup day.
 keep(state,current,['retakeHistory','financeViewsVersion','reviewViewsVersion','reviewViewsAt','storage']);
 const count=s=>({Students:s.students.filter(x=>!x.replacedBy).length,Sessions:s.sessions.length,'Attendance marks':s.attendance.length,'Money records':s.ledger.length,'Homework and exams':s.assignments.length,Results:s.attempts.length});
 return {state,exportedAt:file.exportedAt,droppedFiles:before-state.materials.length,now:count(current),backup:count(state)};
}
