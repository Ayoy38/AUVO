import {examReviewItems} from './auvo-exam-review.mjs?v=29';
import {isPreviewStudent,previewSessionVisible,previewGroupNames,previewAudienceGroups} from './auvo-preview-account.mjs?v=24';
import {privateFinanceProjection,EMPTY_PROFILE} from './auvo-private-profile.mjs?v=29';
import {gradeAttempt,needsWrittenReview,safeQuestion} from './auvo-written.mjs?v=24';
import {vacationPeriods,vacationPaused} from './auvo-vacation.mjs?v=24';
import {birthdayValue} from './auvo-birthday.mjs?v=29';
import {personalAvatarProjection} from './auvo-student-avatar.mjs?v=24';
import {groupIdentity} from './auvo-group-rewards.mjs?v=29';
import {materialVisible,safeMaterial} from './auvo-library.mjs?v=29';
import {certificateProjection} from './auvo-certificates.mjs?v=24';
import {initialState} from './core.mjs?v=24';
import {assignedTo,safeAcademic} from './auvo-academic.mjs?v=29';
import {mistakeItems,homeworkStreak} from './auvo-learning.mjs?v=29';
import {members,sessionUnits} from './auvo-daily.mjs?v=29';
export function emptyLiveState(){
 const s=initialState();
 return {...s,students:[],sessions:[],attendance:[],ledger:[],questions:[],assignments:[],attempts:[],materials:[],certificates:[],monthlyPlans:[],groupCatalog:[],weeklyTimetable:[],paymentAllocations:[],teacherTodos:[],groupProfiles:[],questionBank:[],termArchives:[],activeTerm:'Term 1',availability:[],bookChecks:{},notes:''};
}
function groupPreviewProjection(s,student){
 if(!isPreviewStudent(student)||student.active===false||student.replacedBy)return null;
 const groupEntries=previewGroupNames(s).map(group=>({group,assignmentIds:[],materialIds:[],sessionIds:[],groupIdentity:groupIdentity(s,group)}));
 const byGroup=new Map(groupEntries.map(g=>[g.group,g])),assignments={},materials={},sessions={};
 for(const a of s.assignments){
  if(!a.published||a.cancelled||a.termArchiveId)continue;
  const groups=previewAudienceGroups(s,a).map(g=>byGroup.get(g)).filter(Boolean);
  if(!groups.length)continue;
  const projection=safeAcademic(a,student);if(!projection)continue;
  const assigned=assignedTo(a,student);
  if(!assigned){delete projection.questionIds;projection.previewOnly=true;}
  else{
   const recorded=s.attempts.find(t=>t.studentId===student.id&&t.assignmentId===a.id);
   if(recorded)projection.submitted=true;
  }
  assignments[a.id]=projection;
  for(const group of groups)group.assignmentIds.push(a.id);
 }
 for(const m of s.materials){
  if(m.published===false||m.termArchiveId)continue;
  const groups=previewAudienceGroups(s,m).map(g=>byGroup.get(g)).filter(Boolean);
  if(!groups.length)continue;
  materials[m.id]={...safeMaterial(m),...(!materialVisible(m,student)&&m.kind==='file'?{previewOnly:true}:{})};
  for(const group of groups)group.materialIds.push(m.id);
 }
 for(const sess of s.sessions){
  if(sess.termArchiveId||sess.scope==='individual'||sess.studentId||sess.historical||!byGroup.has(sess.group))continue;
  const at=s.attendance.find(a=>a.studentId===student.id&&a.sessionId===sess.id),paused=vacationPaused(s,sess);
  sessions[sess.id]={id:sess.id,sessionId:sess.id,title:sess.title,date:sess.date,time:sess.time??'',duration:sess.duration??0,units:sessionUnits(sess,at),lessonUnits:sessionUnits(sess,at),status:paused?'vacation':sess.status==='cancelled'?'cancelled':at?.status??'scheduled',meetingUrl:!paused&&sess.shareLink&&sess.status!=='cancelled'?sess.meetingUrl??'':'',summary:sess.shareSummary&&sess.status!=='cancelled'?sess.lessonSummary??'':'',evaluation:null};
  byGroup.get(sess.group).sessionIds.push(sess.id);
 }
 return {kind:'previewGroups',id:'preview-groups',groups:groupEntries,assignments,materials,sessions};
}
export function projectStudent(s,student,{reviewNow=Number.isFinite(s.reviewViewsAt)?s.reviewViewsAt:0}={}){
 if(!student?.id)throw Error('No student selected.');
 if(student.replacedBy)return {name:student.name,group:student.group,grade:student.grade,active:false,assignments:{},materials:[],results:[],attendance:[]};
 const assignments={};
 for(const a of s.assignments) {
  if(!a.published||a.termArchiveId||a.cancelled||!assignedTo(a,student))continue;
  const projection=safeAcademic(a,student);
  if(projection){const recorded=s.attempts.find(t=>t.studentId===student.id&&t.assignmentId===a.id);if(recorded){projection.submitted=true;if(Number.isFinite(recorded.submittedAt))projection.submittedAt=recorded.submittedAt;}assignments[a.id]=projection;}
 }
 const finance=privateFinanceProjection(s,student),groupPreview=groupPreviewProjection(s,student);
 const groupCard=groupIdentity(s,student.group),mistakes=mistakeItems(s,student.id,reviewNow),streak=homeworkStreak(s,student),examReviews=examReviewItems(s,student,reviewNow);const learning=mistakes.length||examReviews.length||streak.verified||streak.unknown||streak.count?{kind:'privateLearning',id:'private-learning',mistakes,streak,examReviews}:null;
 return {
  name:student.name,group:student.group,grade:student.grade,active:student.active!==false,
  assignments,materials:[...s.materials.filter(m=>materialVisible(m,student)).map(safeMaterial),...certificateProjection(s,student.id),...(groupCard?[{kind:'groupIdentity',id:'group-identity',...groupCard}]:[]),...(student.avatar?[{kind:'studentAvatar',id:'student-avatar',avatar:personalAvatarProjection(student)}]:[]),...(student.carriedBookChecks?[{kind:'carriedBookChecks',id:'carried-book-checks',checks:Object.fromEntries(Object.entries(student.carriedBookChecks).filter(([id])=>assignments[id]?.mode==='book'&&assignments[id]?.type==='homework'))}]:[]),...(learning?[learning]:[]),...(finance?[finance]:[]),...(isPreviewStudent(student)?[{kind:'previewAccount',id:'preview-account',enabled:true}]:[]),...(groupPreview?[groupPreview]:[]),...(birthdayValue(student.birthday)&&student.active!==false?[{kind:'personalBirthday',id:'personal-birthday',date:birthdayValue(student.birthday)}]:[]),...(vacationPeriods(s).length?[{kind:'vacationPeriods',id:'vacation-periods',periods:vacationPeriods(s)}]:[])],
  results:s.attempts.filter(t=>t.studentId===student.id&&t.published&&!needsWrittenReview(t)&&!t.termArchiveId&&!s.assignments.find(a=>a.id===t.assignmentId)?.termArchiveId).map(t=>({assignmentId:t.assignmentId,title:s.assignments.find(a=>a.id===t.assignmentId)?.title??'Assignment',score:t.score,max:t.max,published:true,...(typeof t.feedback==='string'?{feedback:t.feedback}:{}),...(Number.isFinite(t.submittedAt)?{submittedAt:t.submittedAt}:{})})),
  attendance:s.sessions.filter(sess=>!sess.termArchiveId&&(previewSessionVisible(student,sess)||members(s,sess).some(m=>m.id===student.id)||s.attendance.some(a=>a.studentId===student.id&&a.sessionId===sess.id))).map(sess=>({sessionId:sess.id,title:sess.title,date:sess.date,time:sess.time,duration:sess.duration,units:sessionUnits(sess,s.attendance.find(a=>a.studentId===student.id&&a.sessionId===sess.id)),status:vacationPaused(s,sess)?'vacation':sess.status==='cancelled'?'cancelled':(s.attendance.find(a=>a.studentId===student.id&&a.sessionId===sess.id)?.status??'scheduled'),meetingUrl:!vacationPaused(s,sess)&&sess.shareLink&&sess.status!=='cancelled'?sess.meetingUrl??'':'',...(sess.shareSummary&&sess.status!=='cancelled'&&sess.lessonSummary?{summary:sess.lessonSummary}:{}),...(sess.status!=='cancelled'&&sess.evaluations?.[student.id]?.shared&&s.attendance.some(a=>a.studentId===student.id&&a.sessionId===sess.id&&a.status==='present')?{evaluation:sess.evaluations[student.id].score}:{})}))
 };
}
export function validateSubmission(s,studentId,assignmentId,answers,{includeCancelled=false}={}){
 const st=s.students.find(x=>x.id===studentId&&x.active!==false),a=s.assignments.find(x=>x.id===assignmentId&&(x.published||(includeCancelled&&(x.cancelled||x.termArchiveId))));
 if(!st||!a||!assignedTo(a,st)||a.mode==='book'||a.timed||a.availability==='upcoming')throw Error('Submission not authorized.');
 return gradeAttempt(a,studentId,answers);
}
export function projectedState(studentId,view,submissions){
 const s=emptyLiveState();
 s.students=[{id:studentId,...(view.materials.some(m=>m.kind==='previewAccount'&&m.enabled===true)?{testAccount:true}:{}),name:view.name,grade:view.grade,group:view.group,avatar:view.materials.find(m=>m.kind==='studentAvatar')?.avatar??null,birthday:birthdayValue(view.materials.find(m=>m.kind==='personalBirthday')?.date)}];
 s.assignments=Object.values(view.assignments).map(a=>({...a,group:view.group,published:true,questions:a.questions.map(safeQuestion)}));
 s.groupIdentity=view.materials.find(m=>m.kind==='groupIdentity')??null;
 s.bookCompletion=Object.fromEntries(Object.entries(view.materials.find(m=>m.kind==='carriedBookChecks')?.checks??{}).map(([id,v])=>[id,v.completed===true]));
 s.vacationPeriods=view.materials.find(m=>m.kind==='vacationPeriods')?.periods??[];
 s.privateLearning=view.materials.find(m=>m.kind==='privateLearning')??null;
 s.privateFinance=view.materials.find(m=>m.kind==='privateFinance')??null;
 const preview=view.materials.find(m=>m.kind==='previewGroups');
 s.previewGroups=(s.students[0].testAccount&&preview&&Array.isArray(preview.groups))?preview.groups.map(g=>({group:g.group,groupIdentity:g.groupIdentity??null,assignments:(g.assignmentIds??[]).map(id=>preview.assignments?.[id]).filter(Boolean).map(a=>({...a,group:g.group,published:true,questions:(a.questions??[]).map(safeQuestion)})),materials:(g.materialIds??[]).map(id=>preview.materials?.[id]).filter(Boolean).map(m=>({...m,group:g.group})),sessions:(g.sessionIds??[]).map(id=>preview.sessions?.[id]).filter(Boolean)})):[];

 s.profilePreferences={...EMPTY_PROFILE};
 s.materials=view.materials.filter(m=>m.kind!=='certificate'&&m.kind!=='groupIdentity'&&m.kind!=='studentAvatar'&&m.kind!=='carriedBookChecks'&&m.kind!=='privateLearning'&&m.kind!=='vacationPeriods'&&m.kind!=='personalBirthday'&&m.kind!=='privateFinance'&&m.kind!=='previewAccount'&&m.kind!=='previewGroups').map(m=>({...m,group:view.group}));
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
 if(s.storage!=='split'&&bytes>600000)throw Error('Storage is full. Open Reports and press Upgrade storage.');
 if(bytes>5000000)throw Error('Storage limit reached. Download a full backup before continuing.');
 if(s.students.filter(st=>!st.replacedBy).length>100)throw Error('Pilot group limit reached. Migrate to the full data model.');
}
