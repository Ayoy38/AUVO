import {timedStatus} from './auvo-timed.mjs?v=31';
import {cairoDate,members} from './auvo-daily.mjs?v=31';
import {assignedTo} from './auvo-academic.mjs?v=31';
import {ensureGroup} from './auvo-groups.mjs?v=31';
import {defaultStudentAvatar} from './auvo-student-avatar.mjs?v=31';
export function archivedStudent(s,id,archive=true,today=cairoDate()){
 const st=s.students.find(x=>x.id===id);if(!st||st.replacedBy)throw Error('This retired login cannot be restored.');
 if(!archive&&st.removedAt)throw Error('Use Restore removed account.');
 if(!archive&&st.group&&(s.removedGroups??[]).includes(st.group))st.group=ensureGroup(s,st.group);
 st.active=!archive;if(archive){st.archivedAt=new Date().toISOString();
  // Keep all recorded lessons and remove only future unmarked membership.
  for(const lesson of s.sessions.filter(x=>x.date>=today&&!s.attendance.some(a=>a.sessionId===x.id&&a.studentId===id))){
   if(Array.isArray(lesson.memberIds))lesson.memberIds=lesson.memberIds.filter(x=>x!==id);else if(members(s,lesson).some(x=>x.id===id))lesson.memberIds=members(s,lesson).map(x=>x.id).filter(x=>x!==id);
  }
 }else delete st.archivedAt;return st;
}
export function canReissue(s,id,now=Date.now()){
 const st=s.students.find(x=>x.id===id);if(!st||st.replacedBy||st.active===false)throw Error('Choose an active learner.');
 if(s.assignments.some(a=>a.timed&&!a.cancelled&&a.published&&assignedTo(a,st)&&timedStatus(a,now,st.id)==='open'))throw Error('Wait until this student’s timed exam ends before issuing a new login.');
 return st;
}
const replaceList=(arr,oldId,newId)=>Array.isArray(arr)?Array.from(new Set(arr.map(x=>x===oldId?newId:x))):arr;
function moveKey(map,oldId,newId){if(map&&Object.hasOwn(map,oldId)){map[newId]=map[oldId];delete map[oldId];}}
/** Keep a disabled login tombstone and move all teacher-owned learner records to the new UID. */
export function reissueStudentAccount(s,oldId,{id:newId,code},bookChecks={}){
 const old=s.students.find(x=>x.id===oldId);
 if(!old||old.replacedBy||!newId||oldId===newId||s.students.some(x=>x.id===newId)||!/^\d{4}$/.test(code))throw Error('Cannot replace this login.');
 const current={...old,id:newId,code,active:true,previousAccountIds:[...new Set([...(old.previousAccountIds??[]),oldId])]};
 delete current.archivedAt;delete current.replacedBy;if(!current.avatar)current.avatar={type:defaultStudentAvatar(oldId)};
 if(Object.keys(bookChecks).length)current.carriedBookChecks={...(old.carriedBookChecks??{}),...bookChecks};
 old.active=false;old.replacedBy=newId;old.archivedAt=new Date().toISOString();delete old.carriedBookChecks;
 s.students.push(current);
 for(const sess of s.sessions){if(Array.isArray(sess.memberIds))sess.memberIds=replaceList(sess.memberIds,oldId,newId);if(sess.studentId===oldId)sess.studentId=newId;moveKey(sess.evaluations,oldId,newId);}
 for(const slot of s.weeklyTimetable??[])if(slot.target==='student:'+oldId)slot.target='student:'+newId;
 for(const a of s.assignments){if(Array.isArray(a.memberIds))a.memberIds=replaceList(a.memberIds,oldId,newId);moveKey(a.reviews,oldId,newId);}
 for(const m of s.materials)if(Array.isArray(m.memberIds))m.memberIds=replaceList(m.memberIds,oldId,newId);
 for(const list of [s.attendance,s.ledger,s.attempts,s.certificates??[],s.monthlyPlans??[],s.paymentAllocations??[]])for(const r of list)if(r.studentId===oldId)r.studentId=newId;
 if(s.bookChecks?.[oldId]){s.bookChecks[newId]={...(s.bookChecks[oldId]??{})};delete s.bookChecks[oldId];}
 return current;
}
export function removeStudentAccount(s,id){
 const st=archivedStudent(s,id,true);st.removedAt=st.removedAt??new Date().toISOString();return st;
}
export function restoreRemovedAccount(s,id){
 const st=s.students.find(x=>x.id===id&&!x.replacedBy&&x.removedAt);
 if(!st)throw Error('Removed account not found.');
 delete st.removedAt;
 return archivedStudent(s,id,false);
}
export function visibleStudents(s){return s.students.filter(x=>!x.replacedBy&&!x.removedAt);}
