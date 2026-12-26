import {privateFinanceProjection,EMPTY_PROFILE} from './auvo-private-profile.mjs?v=18';
import {gradeAttempt,needsWrittenReview,safeQuestion} from './auvo-written.mjs?v=18';
import {vacationPeriods,vacationPaused} from './auvo-vacation.mjs?v=18';
import {birthdayValue} from './auvo-birthday.mjs?v=18';
import {personalAvatarProjection} from './auvo-student-avatar.mjs?v=18';
import {groupIdentity} from './auvo-group-rewards.mjs?v=18';
import {materialVisible,safeMaterial} from './auvo-library.mjs?v=18';
import {certificateProjection} from './auvo-certificates.mjs?v=18';
import {initialState} from './core.mjs?v=18';
import {assignedTo,safeAcademic} from './auvo-academic.mjs?v=18';
import {mistakeItems,homeworkStreak} from './auvo-learning.mjs?v=18';
import {members,sessionUnits} from './auvo-daily.mjs?v=18';
export function emptyLiveState(){
 const s=initialState();
 return {...s,students:[],sessions:[],attendance:[],ledger:[],questions:[],assignments:[],attempts:[],materials:[],certificates:[],monthlyPlans:[],groupCatalog:[],weeklyTimetable:[],paymentAllocations:[],teacherTodos:[],groupProfiles:[],questionBank:[],termArchives:[],activeTerm:'Term 1',availability:[],bookChecks:{},notes:''};
}
export function projectStudent(s,student){
 if(!student?.id)throw Error('No student selected.');
 if(student.replacedBy)return {name:student.name,group:student.group,grade:student.grade,active:false,assignments:{},materials:[],results:[],attendance:[]};
 const assignments={};
 for(const a of s.assignments) {
  if(!a.published||a.termArchiveId||a.cancelled||!assignedTo(a,student))continue;
  const projection=safeAcademic(a,student);
  if(projection){const recorded=s.attempts.find(t=>t.studentId===student.id&&t.assignmentId===a.id);if(recorded){projection.submitted=true;if(Number.isFinite(recorded.submittedAt))projection.submittedAt=recorded.submittedAt;}assignments[a.id]=projection;}
 }
 const finance=privateFinanceProjection(s,student);
 const groupCard=groupIdentity(s,student.group),mistakes=mistakeItems(s,student.id),streak=homeworkStreak(s,student);const learning=mistakes.length||streak.verified||streak.unknown||streak.count?{kind:'privateLearning',id:'private-learning',mistakes,streak}:null;
 return {
  name:student.name,group:student.group,grade:student.grade,active:student.active!==false,
  assignments,materials:[...s.materials.filter(m=>materialVisible(m,student)).map(safeMaterial),...certificateProjection(s,student.id),...(groupCard?[{kind:'groupIdentity',id:'group-identity',...groupCard}]:[]),...(student.avatar?[{kind:'studentAvatar',id:'student-avatar',avatar:personalAvatarProjection(student)}]:[]),...(student.carriedBookChecks?[{kind:'carriedBookChecks',id:'carried-book-checks',checks:Object.fromEntries(Object.entries(student.carriedBookChecks).filter(([id])=>assignments[id]?.mode==='book'&&assignments[id]?.type==='homework'))}]:[]),...(learning?[learning]:[]),...(finance?[finance]:[]),...(birthdayValue(student.birthday)&&student.active!==false?[{kind:'personalBirthday',id:'personal-birthday',date:birthdayValue(student.birthday)}]:[]),...(vacationPeriods(s).length?[{kind:'vacationPeriods',id:'vacation-periods',periods:vacationPeriods(s)}]:[])],
  results:s.attempts.filter(t=>t.studentId===student.id&&t.published&&!needsWrittenReview(t)&&!t.termArchiveId&&!s.assignments.find(a=>a.id===t.assignmentId)?.termArchiveId).map(t=>({assignmentId:t.assignmentId,title:s.assignments.find(a=>a.id===t.assignmentId)?.title??'Assignment',score:t.score,max:t.max,published:true,...(typeof t.feedback==='string'?{feedback:t.feedback}:{}),...(Number.isFinite(t.submittedAt)?{submittedAt:t.submittedAt}:{})})),
  attendance:s.sessions.filter(sess=>!sess.termArchiveId&&(members(s,sess).some(m=>m.id===student.id)||s.attendance.some(a=>a.studentId===student.id&&a.sessionId===sess.id))).map(sess=>({sessionId:sess.id,title:sess.title,date:sess.date,time:sess.time,duration:sess.duration,units:sessionUnits(sess,s.attendance.find(a=>a.studentId===student.id&&a.sessionId===sess.id)),status:vacationPaused(s,sess)?'vacation':sess.status==='cancelled'?'cancelled':(s.attendance.find(a=>a.studentId===student.id&&a.sessionId===sess.id)?.status??'scheduled'),meetingUrl:!vacationPaused(s,sess)&&sess.shareLink&&sess.status!=='cancelled'?sess.meetingUrl??'':'',...(sess.shareSummary&&sess.status!=='cancelled'&&sess.lessonSummary?{summary:sess.lessonSummary}:{}),...(sess.status!=='cancelled'&&sess.evaluations?.[student.id]?.shared&&s.attendance.some(a=>a.studentId===student.id&&a.sessionId===sess.id&&a.status==='present')?{evaluation:sess.evaluations[student.id].score}:{})}))
 };
}
export function validateSubmission(s,studentId,assignmentId,answers,{includeCancelled=false}={}){
 const st=s.students.find(x=>x.id===studentId&&x.active!==false),a=s.assignments.find(x=>x.id===assignmentId&&(x.published||(includeCancelled&&(x.cancelled||x.termArchiveId))));
 if(!st||!a||!assignedTo(a,st)||a.mode==='book'||a.timed||a.availability==='upcoming')throw Error('Submission not authorized.');
 return gradeAttempt(a,studentId,answers);
}
export function projectedState(studentId,view,submissions){
 const s=emptyLiveState();
 s.students=[{id:studentId,name:view.name,grade:view.grade,group:view.group,avatar:view.materials.find(m=>m.kind==='studentAvatar')?.avatar??null,birthday:birthdayValue(view.materials.find(m=>m.kind==='personalBirthday')?.date)}];
 s.assignments=Object.values(view.assignments).map(a=>({...a,group:view.group,published:true,questions:a.questions.map(safeQuestion)}));
 s.groupIdentity=view.materials.find(m=>m.kind==='groupIdentity')??null;
 s.bookCompletion=Object.fromEntries(Object.entries(view.materials.find(m=>m.kind==='carriedBookChecks')?.checks??{}).map(([id,v])=>[id,v.completed===true]));
 s.vacationPeriods=view.materials.find(m=>m.kind==='vacationPeriods')?.periods??[];
 s.privateLearning=view.materials.find(m=>m.kind==='privateLearning')??null;
 s.privateFinance=view.materials.find(m=>m.kind==='privateFinance')??null;
 s.profilePreferences={...EMPTY_PROFILE};
 s.materials=view.materials.filter(m=>m.kind!=='certificate'&&m.kind!=='groupIdentity'&&m.kind!=='studentAvatar'&&m.kind!=='carriedBookChecks'&&m.kind!=='privateLearning'&&m.kind!=='vacationPeriods'&&m.kind!=='personalBirthday'&&m.kind!=='privateFinance').map(m=>({...m,group:view.group}));
 s.certificates=view.materials.filter(m=>m.kind==='certificate').map(m=>({id:m.id,studentId,name:m.studentName,template:m.template,reason:m.reason,date:m.date,issuedAt:m.issuedAt,revoked:false}));
 s.attempts=submissions.filter(a=>Object.hasOwn(view.assignments,a.id)).map(a=>({id:a.id,studentId,assignmentId:a.id,published:false,...(Number.isFinite(a.submittedAt)?{submittedAt:a.submittedAt}:{})}));
 for(const a of s.assignments.filter(x=>x.submitted))if(!s.attempts.some(t=>t.assignmentId===a.id))s.attempts.push({id:a.id,studentId,assignmentId:a.id,published:false,...(Number.isFinite(a.submittedAt)?{submittedAt:a.submittedAt}:{})});
 for(const r of view.results){
  let prior=s.attempts.find(t=>t.assignmentId===r.assignmentId);
  if(!prior){prior={id:r.assignmentId,studentId,assignmentId:r.assignmentId};s.attempts.push(prior)}
  Object.assign(prior,{score:r.score,max:r.max,published:true,feedback:r.feedback??'',...(Number.isFinite(r.submittedAt)?{submittedAt:r.submittedAt}:{})});
 }
 s.attendance=view.attendance.filter(a=>a.status!=='scheduled'&&a.status!=='vacation').map(a=>({sessionId:a.sessionId,studentId,status:a.status}));s.sessions=view.attendance.map(a=>({id:a.sessionId,title:a.title,date:a.date,time:a.time??'',duration:a.duration??0,lessonUnits:a.units===2?2:1,status:a.status,meetingUrl:a.meetingUrl??'',summary:a.summary??'',evaluation:a.evaluation??null}));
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
 if(s.students.filter(st=>!st.replacedBy).length>100)throw Error('Pilot group limit reached. Migrate to the full data model.');
}
