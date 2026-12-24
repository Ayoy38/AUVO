import {materialVisible,safeMaterial} from './auvo-library.mjs';
import {certificateProjection} from './auvo-certificates.mjs';
import {initialState} from './core.mjs';
import {assignedTo,safeAcademic} from './auvo-academic.mjs';
import {members} from './auvo-daily.mjs';
export function emptyLiveState(){
 const s=initialState();
 return {...s,students:[],sessions:[],attendance:[],ledger:[],questions:[],assignments:[],attempts:[],materials:[],certificates:[],monthlyPlans:[],groupCatalog:[],notes:''};
}
export function projectStudent(s,student){
 if(!student?.id)throw Error('No student selected.');
 const assignments={};
 for(const a of s.assignments) {
  if(!a.published||a.cancelled||!assignedTo(a,student))continue;
  const projection=safeAcademic(a,student);
  if(projection)assignments[a.id]=projection;
 }
 return {
  name:student.name,group:student.group,grade:student.grade,active:student.active!==false,
  assignments,materials:[...s.materials.filter(m=>materialVisible(m,student)).map(safeMaterial),...certificateProjection(s,student.id)],
  results:s.attempts.filter(t=>t.studentId===student.id&&t.published).map(t=>({assignmentId:t.assignmentId,title:s.assignments.find(a=>a.id===t.assignmentId)?.title??'Assignment',score:t.score,max:t.max,published:true})),
  attendance:s.sessions.filter(sess=>members(s,sess).some(m=>m.id===student.id)||s.attendance.some(a=>a.studentId===student.id&&a.sessionId===sess.id)).map(sess=>({sessionId:sess.id,title:sess.title,date:sess.date,time:sess.time,duration:sess.duration,status:sess.status==='cancelled'?'cancelled':(s.attendance.find(a=>a.studentId===student.id&&a.sessionId===sess.id)?.status??'scheduled'),meetingUrl:sess.shareLink&&sess.status!=='cancelled'?sess.meetingUrl??'':''}))
 };
}
export function validateSubmission(s,studentId,assignmentId,answers,{includeCancelled=false}={}){
 const st=s.students.find(x=>x.id===studentId&&x.active!==false),a=s.assignments.find(x=>x.id===assignmentId&&(x.published||(includeCancelled&&x.cancelled)));
 if(!st||!a||!assignedTo(a,st)||a.mode==='book'||a.timed||a.availability==='upcoming')throw Error('Submission not authorized.');
 if(!answers||typeof answers!=='object'||Array.isArray(answers)||Object.keys(answers).length!==a.questions.length||a.questions.some(q=>!Object.hasOwn(answers,q.id)||!Number.isInteger(answers[q.id])||answers[q.id]<0||answers[q.id]>=q.options.length))throw Error('Submission contains invalid answers.');
 const score=a.questions.filter(q=>answers[q.id]===q.answer).length;
 return {id:studentId+'_'+assignmentId,studentId,assignmentId,answers:{...answers},score,max:a.questions.length,published:false};
}
export function projectedState(studentId,view,submissions){
 const s=emptyLiveState();
 s.students=[{id:studentId,name:view.name,grade:view.grade,group:view.group}];
 s.assignments=Object.values(view.assignments).map(a=>({...a,group:view.group,published:true,questions:a.questions.map(q=>({id:q.id,text:q.text,options:q.options.slice()}))}));
 s.materials=view.materials.filter(m=>m.kind!=='certificate').map(m=>({...m,group:view.group}));
 s.certificates=view.materials.filter(m=>m.kind==='certificate').map(m=>({id:m.id,studentId,name:m.studentName,template:m.template,reason:m.reason,date:m.date,issuedAt:m.issuedAt,revoked:false}));
 s.attempts=submissions.filter(a=>Object.hasOwn(view.assignments,a.id)).map(a=>({id:a.id,studentId,assignmentId:a.id,published:false}));
 for(const r of view.results){
  let prior=s.attempts.find(t=>t.assignmentId===r.assignmentId);
  if(!prior){prior={id:r.assignmentId,studentId,assignmentId:r.assignmentId};s.attempts.push(prior)}
  Object.assign(prior,{score:r.score,max:r.max,published:true});
 }
 s.attendance=view.attendance.filter(a=>a.status!=='scheduled').map(a=>({sessionId:a.sessionId,studentId,status:a.status}));s.sessions=view.attendance.map(a=>({id:a.sessionId,title:a.title,date:a.date,time:a.time??'',duration:a.duration??0,status:a.status,meetingUrl:a.meetingUrl??''}));
 return s;
}
export function studentAlias(code){
 const c=String(code??'').trim().toLowerCase();
 if(/^\d{4}$/.test(c))return 'auvo-'+c+'@students.auro-fa65a.invalid';
 if(!/^auvo-[a-z0-9]{12}$/.test(c))throw Error('Check your 4-digit student code.');
 return c+'@students.auro-fa65a.invalid';
}
export function sizeGuard(s){
 const bytes=new TextEncoder().encode(JSON.stringify(s)).length;
 if(bytes>600000)throw Error('Pilot storage limit reached. Export or migrate before continuing.');
 if(s.students.length>100)throw Error('Pilot group limit reached. Migrate to the full data model.');
}
