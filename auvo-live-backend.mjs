import {REVIEW_VERSION,awaitingReviewClock,reviewSyncDue} from './auvo-exam-review.mjs?v=31';
import {isPreviewStudent,realStudents} from './auvo-preview-account.mjs?v=31';
import {validateProfilePreferences,safeProfilePreferences,EMPTY_PROFILE} from './auvo-private-profile.mjs?v=31';
import {chooseExamDraft,encodeExamDraft,decodeExamDraft,validExamDraftId} from './auvo-exam-drafts.mjs?v=31';
import {validateAnswers} from './auvo-written.mjs?v=31';
import {PAPER_MAX,paperMeta,readPaper} from './auvo-paper-submissions.mjs?v=31';
// Loaded only from the real AUVO login, not the existing demo.
// All credentials stay in Firebase Auth; no password written to Firestore or localStorage.
import {LIBRARY_MAX,fileAcl,assembleFile} from './auvo-library.mjs?v=31';
import {assignedTo} from './auvo-academic.mjs?v=31';
import {splitState,joinState} from './auvo-split.mjs?v=31';
import {timedExamDoc,gradeTimed,timedStatus,policyFor,roundOf,sameRound,personalDeadline,attemptDone} from './auvo-timed.mjs?v=31';
import {firebaseConfig,ownerUid} from './auvo-firebase-config.mjs';
import {emptyLiveState,projectStudent,projectedState,validateSubmission,studentAlias,sizeGuard} from './auvo-live-model.mjs?v=31';
const base='https://www.gstatic.com/firebasejs/12.6.0/';
const [{initializeApp,deleteApp},{getAuth,signInWithEmailAndPassword,signOut,createUserWithEmailAndPassword,setPersistence,inMemoryPersistence,deleteUser,browserLocalPersistence,browserSessionPersistence,onAuthStateChanged},{getFirestore,doc,getDoc,getDocFromServer,getDocs,getDocsFromServer,collection,runTransaction,serverTimestamp,setDoc,query,orderBy,limit,writeBatch,Bytes,onSnapshot}]=await Promise.all([
 import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')
]);
if(firebaseConfig.projectId!=='auro-fa65a')throw Error('AUVO configuration is not the independent project.');
if(ownerUid==='AUVO_OWNER_UID_PENDING')throw Error('AUVO account setup is not complete yet.');
const app=initializeApp(firebaseConfig,'auvo-live'),auth=getAuth(app),db=getFirestore(app);
// Keep Firebase’s previously selected persistence. Choose explicitly on sign-in.
const privateDoc=doc(db,'auvoAdmin','workspace');
const backupDoc=doc(db,'auvoAdmin','pre_split');
const partDoc=id=>doc(db,'auvoAdmin',id);
// Split storage: the workspace document only lists the pieces; each piece is its own document.
let lastLayout=[],lastRevs=new Map();
// Read the whole workspace from either storage format. Retries if another device saves mid-read.
async function readWorkspace(){
 for(let tries=0;tries<3;tries++){
  const snap=await getDoc(privateDoc);
  if(!snap.exists())return {state:null,revision:0,layout:[],revs:new Map()};
  const {state,revision}=snap.data();
  if(state?.split!==1)return {state,revision,layout:[],revs:new Map()};
  const found=await Promise.all(state.parts.map(x=>getDocFromServer(partDoc(x.id))));
  const byId=new Map(found.map((d,i)=>[state.parts[i].id,d.data()]));
  if(state.parts.some(x=>byId.get(x.id)?.rev!==x.rev))continue;
  const joined=joinState(state.header,state.parts,new Map(state.parts.map(x=>[x.id,byId.get(x.id).data])));
  return {state:joined.state,revision,layout:joined.layout,revs:new Map(state.parts.map(x=>[x.id,x.rev]))};
 }
 throw Error('Your data is being saved on another device. Refresh in a moment.');
}
let revision=0,lastProjections=new Map(),lastTimedDocs=new Map(),lastFileAcls=new Map();
function teacher(){if(!auth.currentUser||auth.currentUser.uid!==ownerUid)throw Error('Teacher authorization required.')}
function student(){const u=auth.currentUser;if(!u||u.uid===ownerUid)throw Error('Student authorization required.');return u.uid;}
function viewDoc(uid){return doc(db,'auvoStudentViews',uid)}
function timedColl(uid){return collection(db,'auvoStudentViews',uid,'timedAttempts')}
function timedDoc(uid,id){return doc(db,'auvoStudentViews',uid,'timedAttempts',id)}
function examDoc(id){return doc(db,'auvoTimedExams',id)}
export async function verifiedClock(){
 const u=auth.currentUser;if(!u)throw Error('Sign in first.');
 const ref=doc(db,'auvoClock',u.uid);
 await runTransaction(db,async tx=>{tx.set(ref,{at:serverTimestamp()})});
 const snap=await getDocFromServer(ref);if(!snap.exists()||!snap.data().at)throw Error('Unable to verify server time.');
 return snap.data().at.toMillis();
}
function paperColl(uid){return collection(db,'auvoStudentViews',uid,'paperUploads')}
function paperDoc(uid,id){return doc(db,'auvoStudentViews',uid,'paperUploads',id)}
function bookColl(uid){return collection(db,'auvoStudentViews',uid,'bookChecks')}
function bookDoc(uid,id){return doc(db,'auvoStudentViews',uid,'bookChecks',id)}
function subColl(uid){return collection(db,'auvoStudentViews',uid,'submissions')}
function plain(s){return JSON.parse(JSON.stringify(s))}
export async function restore(){
 await new Promise(resolve=>{const off=onAuthStateChanged(auth,()=>{off();resolve()})});
 return auth.currentUser?{role:auth.currentUser.uid===ownerUid?'teacher':'student',uid:auth.currentUser.uid}:null;
}
export function watchAuth(handler){return onAuthStateChanged(auth,u=>handler(u?.uid??null))}
export async function login(role,identifier,password,remember=true){
 if(!['teacher','student'].includes(role))throw Error('Choose the correct portal.');
 const email=role==='student'?studentAlias(identifier):String(identifier).trim();
 await setPersistence(auth,remember?browserLocalPersistence:browserSessionPersistence);
 const cred=await signInWithEmailAndPassword(auth,email,password);
 const uid=cred.user.uid;
 if((role==='teacher')!==(uid===ownerUid)){await signOut(auth);throw Error('Use your correct login portal.')}
 if(role==='student'){
  let snap;
  try{snap=await getDocFromServer(viewDoc(uid))}catch(e){await signOut(auth);throw Error('This account is not activated. Ask your teacher.')}
  if(!snap.exists()||snap.data().active!==true){await signOut(auth);throw Error('This account is not activated. Ask your teacher.')}
  return {role,uid,studentView:snap.data()};
 }
 return {role,uid}
}
export async function logout(){activityThrottle.clear();previewActivityUid=null;revision=0;lastLayout=[];lastRevs=new Map();lastProjections.clear();lastTimedDocs.clear();lastFileAcls.clear();await signOut(auth)}
export async function loadTeacher({collectResults=true}={}){
 teacher();const stored=await readWorkspace();
 let s=stored.state??emptyLiveState();
 if(!s||s.version!==1||!Array.isArray(s.students))throw Error('Unsupported AUVO data format.');
 s=plain(s);const loaded={};loaded.acls=new Map(s.materials.filter(m=>m.kind==='file').map(m=>[m.id,JSON.stringify(fileAcl(m))]));loaded.timed=new Map(s.assignments.filter(a=>a.timed).map(a=>[a.id,JSON.stringify(timedExamDoc(a))]));loaded.views=new Map(s.students.map(st=>[st.id,JSON.stringify(projectStudent(s,st))]));
 // Open the workspace first; collect fresh results when academic pages are opened or on Refresh.
 if(collectResults)await Promise.all([collectTeacherResults(s),loadBookChecks(s)]);
 revision=stored.revision;lastLayout=stored.layout;lastRevs=stored.revs;lastFileAcls=loaded.acls;lastTimedDocs=loaded.timed;lastProjections=loaded.views;
 return s;
}
export async function loadBookChecks(s){
 teacher();const paperTask=loadPaperSubmissions(s);const students=s.students.filter(st=>st.active!==false&&s.assignments.some(a=>a.published&&a.mode==='book'&&a.type==='homework'&&!a.cancelled&&assignedTo(a,st)));
 try{const rows=await Promise.all(students.map(async st=>({id:st.id,entries:await getDocsFromServer(bookColl(st.id))})));s.bookChecks={};for(const {id,entries} of rows){s.bookChecks[id]={...(s.students.find(st=>st.id===id)?.carriedBookChecks??{})};for(const d of entries.docs){const a=s.assignments.find(a=>a.id===d.id&&a.mode==='book'&&a.type==='homework'&&a.published&&assignedTo(a,s.students.find(st=>st.id===id)));if(a)s.bookChecks[id][d.id]={completed:d.data().completed===true,updatedAt:d.data().updatedAt?.toMillis()??0};}}s.bookChecksUnavailable=false;}catch(e){s.bookChecksUnavailable=true;/* older rules must not block ordinary AUVO */}await paperTask;return s.bookChecks;
}
export async function loadPaperSubmissions(s){
 teacher();const students=s.students.filter(st=>!st.replacedBy&&s.assignments.some(a=>a.published&&a.mode==='book'&&a.type==='homework'&&!a.cancelled&&assignedTo(a,st)));
 try{
  const rows=await Promise.all(students.map(async st=>{const ids=[...(st.previousAccountIds??[]),st.id];const entries=await Promise.all(ids.map(async uid=>({uid,docs:(await getDocsFromServer(paperColl(uid))).docs})));return {st,entries};}));
  const out={};for(const {st,entries} of rows){out[st.id]={};for(const {uid,docs} of entries){for(const d of docs){if(!s.assignments.some(a=>a.id===d.id&&a.mode==='book'&&a.type==='homework'&&assignedTo(a,st)))continue;const meta=paperMeta(d.data(),uid);if(!out[st.id][d.id]||out[st.id][d.id].submittedAt>meta.submittedAt)out[st.id][d.id]=meta;}}}s.paperSubmissions=out;s.paperUnavailable=false;
 }catch{s.paperUnavailable=true;}
}
export async function submitPaper(id,file){
 const uid=student(),snap=await getDocFromServer(viewDoc(uid)),a=snap.data()?.assignments?.[id];
 if(!snap.exists()||!snap.data().active||a?.mode!=='book'||a?.type!=='homework')throw Error('This book homework is not assigned.');
 if(file.size<1||file.size>PAPER_MAX||file.count<1||file.count>2)throw Error('Paper upload must be up to 1 MB.');
 const ref=paperDoc(uid,id);
 await runTransaction(db,async tx=>{
  if((await tx.get(ref)).exists())throw Error('Your paper has already been submitted. Ask Miss Ayoya if it needs changing.');
  tx.set(ref,{fileName:file.fileName,mime:file.mime,size:file.size,count:file.count,hash:file.hash,submittedAt:serverTimestamp()});
  file.chunks.forEach((bytes,index)=>tx.set(doc(ref,'chunks',String(index)),{index,bytes:Bytes.fromUint8Array(bytes)}));
 });
 const saved=await getDocFromServer(ref);if(!saved.exists())throw Error('Upload could not be confirmed. Refresh before trying again.');
 return paperMeta(saved.data(),uid);
}
export async function deletePaper(uid,id){
 teacher();const ref=paperDoc(uid,id),snap=await getDocFromServer(ref);if(!snap.exists())throw Error('Paper unavailable.');
 const chunks=await getDocsFromServer(collection(ref,'chunks')),batch=writeBatch(db);
 chunks.docs.forEach(d=>batch.delete(d.ref));batch.delete(ref);await batch.commit();
}
export async function downloadPaper(uid,id){
 teacher();const ref=paperDoc(uid,id),snap=await getDocFromServer(ref);
 if(!snap.exists())throw Error('Paper unavailable.');
 const meta=snap.data(),chunks=await getDocsFromServer(collection(ref,'chunks'));
 return {fileName:meta.fileName,blob:await readPaper(meta,chunks.docs.map(d=>({index:d.data().index,bytes:d.data().bytes.toUint8Array()})))};
}

export async function setBookCompletion(id,completed){
 const uid=student(),snap=await getDocFromServer(viewDoc(uid));const a=snap.data()?.assignments?.[id];if(!snap.exists()||!snap.data().active||a?.mode!=='book'||a?.type!=='homework'||typeof completed!=='boolean')throw Error('This book homework is not assigned.');
 const ref=bookDoc(uid,id);try{await runTransaction(db,async tx=>{const prior=await tx.get(ref);if(!prior.exists()||prior.data().completed!==completed)tx.set(ref,{completed,updatedAt:serverTimestamp()});});}catch(e){if(e.code==='permission-denied')throw Error('Book completion is not enabled yet. Ask Miss Ayoya.');throw e;}
 return completed;
}
function withTerm(s,r){const term=s.assignments.find(x=>x.id===r.assignmentId)?.termArchiveId;return term?{...r,termArchiveId:term}:r;}
async function collectTeacherResults(s,{activeOnly=false}={}){
 teacher();
 const known=new Set(s.attempts.map(t=>t.studentId+':'+t.assignmentId));
 const need=(st,timed)=>s.assignments.some(a=>(!activeOnly||a.published&&!a.cancelled&&!a.termArchiveId)&&a.mode!=='book'&&Boolean(a.timed)===timed&&assignedTo(a,st)&&!known.has(st.id+':'+a.id));
 const ordinary=s.students.filter(st=>st.active!==false&&need(st,false));
 const timed=s.students.filter(st=>need(st,true));
 // Start independent network reads together, not one after another.
 const [groups,timedData]=await Promise.all([
   Promise.all(ordinary.map(async st=>({uid:st.id,items:await getDocs(subColl(st.id))}))),
   timed.length?Promise.all([verifiedClock(),Promise.all(timed.map(async st=>({st,items:await getDocsFromServer(timedColl(st.id))})))]):Promise.resolve(null)
 ]);
 for(const g of groups)for(const item of g.items.docs){
  if(s.attempts.some(x=>x.studentId===g.uid&&x.assignmentId===item.id))continue;
  try{s.attempts.push(withTerm(s,{...validateSubmission(s,g.uid,item.id,item.data().answers,{includeCancelled:true}),submittedAt:item.data().submittedAt?.toMillis()??null}))}
  catch(e){console.warn('Invalid submission requires review: '+item.id)}
 }
 if(timedData){const [now,drafts]=timedData;
  for(const {st,items} of drafts)for(const item of items.docs){
   const a=s.assignments.find(a=>a.timed&&a.id===item.id&&assignedTo(a,st)),v=item.data();
   if(!a||!attemptDone(a,st.id,v,now)||s.attempts.some(t=>t.studentId===st.id&&t.assignmentId===a.id))continue;
   try{s.attempts.push(withTerm(s,{...gradeTimed(a,st.id,v.answers),submittedAt:v.final?v.updatedAt?.toMillis()??null:personalDeadline(a,st.id,v),attemptEpoch:roundOf(v)}))}catch(e){console.warn('Invalid timed submission requires review: '+item.id)}
  }
 }
}
// Read student activity and submissions without loading or changing the workspace revision.
// The caller merges only new, validated attempts and transient metadata.
export async function loadAcademicUpdates(snapshot,{includeResults=true,includeBooks=true}={}){
 teacher();const s=plain(snapshot);
 const jobs=await Promise.allSettled([includeResults?collectTeacherResults(s,{activeOnly:true}):Promise.resolve(),includeBooks?loadBookChecks(s):Promise.resolve()]);
 return {attempts:includeResults&&jobs[0].status==='fulfilled'?s.attempts:[],resultsReady:includeResults&&jobs[0].status==='fulfilled',bookChecks:includeBooks&&jobs[1].status==='fulfilled'?s.bookChecks:undefined,bookChecksUnavailable:s.bookChecksUnavailable,paperSubmissions:includeBooks&&jobs[1].status==='fulfilled'?s.paperSubmissions:undefined,paperUnavailable:s.paperUnavailable,booksReady:includeBooks&&jobs[1].status==='fulfilled'};
}

// Read old account records only after its student view has been disabled, so no new submission can race recovery.
export async function recoverAccountHistory(s,uid){
 teacher();const st=s.students.find(x=>x.id===uid&&!x.replacedBy);if(!st||st.active!==false)throw Error('Disable the old account before recovery.');
 const oldView=await getDocFromServer(viewDoc(uid));if(!oldView.exists()||oldView.data().active!==false)throw Error('Old account access is still active.');
 const [ordinary,timed,book]=await Promise.all([getDocsFromServer(subColl(uid)),getDocsFromServer(timedColl(uid)),getDocsFromServer(bookColl(uid))]);
 // Use an in-memory validation snapshot only. Never activate the old account in Firestore.
 const snapshot={...s,students:s.students.map(x=>x.id===uid?{...x,active:true}:x)};
 const known=id=>s.attempts.some(t=>t.studentId===uid&&t.assignmentId===id);
 for(const item of ordinary.docs)if(!known(item.id)){const a=s.assignments.find(x=>x.id===item.id&&assignedTo(x,st));if(a)s.attempts.push(withTerm(s,{...validateSubmission(snapshot,uid,item.id,item.data().answers,{includeCancelled:true}),submittedAt:item.data().submittedAt?.toMillis()??null}));}
 if(timed.docs.length){const now=await verifiedClock();for(const item of timed.docs){const a=s.assignments.find(x=>x.id===item.id&&x.timed&&assignedTo(x,st)),v=item.data();if(!a||known(item.id)||!sameRound(a,uid,v))continue;if(!attemptDone(a,uid,v,now)&&a.published&&!a.cancelled)throw Error('A timed exam is still in progress. Wait until it ends.');if(attemptDone(a,uid,v,now))s.attempts.push(withTerm(s,{...gradeTimed(a,uid,v.answers),submittedAt:v.final?v.updatedAt?.toMillis()??null:personalDeadline(a,uid,v),attemptEpoch:roundOf(v)}));}}
 const checks={...(st.carriedBookChecks??{})};if(book)for(const item of book.docs){if(s.assignments.some(a=>a.id===item.id&&a.mode==='book'&&a.type==='homework'&&assignedTo(a,st)))checks[item.id]={completed:item.data().completed===true,updatedAt:item.data().updatedAt?.toMillis()??0};}
 return checks;
}
// Only in-app activity. Server time; one latest event per item to limit cost. 
const activityThrottle=new Map();let previewActivityUid=null;
function activityColl(uid){return collection(db,'auvoStudentViews',uid,'activity')}
export async function recordActivity(kind,target='account'){
 let uid;try{uid=student();}catch{return false;}
 if(uid===previewActivityUid)return false;
 if(!['first','login','visit','page','assignment','material'].includes(kind)||!(/^[A-Za-z0-9_-]{1,120}$/.test(target)))return false;
 const key=uid+':'+kind+':'+target,now=Date.now();
 if(kind!=='first'&&now-(activityThrottle.get(key)??0)<60000)return true;
 try{const ref=doc(db,'auvoStudentViews',uid,'activity',kind+'_'+target);
  if(kind==='first'){await runTransaction(db,async tx=>{const prior=await tx.get(ref);if(!prior.exists())tx.set(ref,{kind,target,at:serverTimestamp()});});}
  else await setDoc(ref,{kind,target,at:serverTimestamp()});
  activityThrottle.set(key,now);return true;
 }catch{return false;} // analytics must not block learning
}
export async function teacherActivity(students){
 teacher();
 return Promise.all(realStudents({students}).map(async st=>{const ids=[...new Set([st.id,...(st.previousAccountIds??[])])];const items=await Promise.all(ids.map(async id=>{try{
  const [latest,first,visit]=await Promise.all([getDocsFromServer(query(activityColl(id),orderBy('at','desc'),limit(30))),getDocFromServer(doc(db,'auvoStudentViews',id,'activity','first_account')),getDocFromServer(doc(db,'auvoStudentViews',id,'activity','visit_account'))]);
  return {events:latest.docs.map(x=>({kind:x.data().kind,target:x.data().target,at:x.data().at?.toMillis()??0})),first:first.exists()?first.data().at?.toMillis()??0:0,visit:visit.exists()?visit.data().at?.toMillis()??0:0,unavailable:false};
 }catch{return {events:[],first:0,visit:0,unavailable:true};}}));
 const firsts=items.map(x=>x.first).filter(Boolean);return {studentId:st.id,first:firsts.length?Math.min(...firsts):0,last:Math.max(0,...items.map(x=>x.visit)),events:items.flatMap(x=>x.events).sort((a,b)=>b.at-a.at).slice(0,50),unavailable:items.every(x=>x.unavailable)};
 }));
}
export async function saveTeacher(s,{deleteFileId=null,forceStudentViews=false,verifiedReviewTime=null}={}){
 teacher();const migrating=forceStudentViews||s.financeViewsVersion!==17||s.reviewViewsVersion!==REVIEW_VERSION;let clean=plain(s);clean.financeViewsVersion=17;clean.reviewViewsVersion=REVIEW_VERSION;let verified=Number.isFinite(s.reviewViewsAt)?s.reviewViewsAt:0;if(awaitingReviewClock(s).length){try{verified=Math.max(verified,verifiedReviewTime??await verifiedClock())}catch{/* Keep prior server-proven time; no early answer access. */}}clean.reviewViewsAt=verified;delete clean.bookChecks;delete clean.bookChecksUnavailable;delete clean.paperSubmissions;delete clean.paperUnavailable;sizeGuard(clean);
 const next=new Map(),changes=[];
 for(const st of clean.students){
  let projection=projectStudent(clean,st),json=JSON.stringify(projection);
  if(new TextEncoder().encode(json).length>800000)throw Error('The records for '+st.name+' are too large. Archive the old term, then try again.');
  next.set(st.id,json);
  if(migrating||lastProjections.get(st.id)!==json)changes.push([st.id,projection]);
 }
 // Never silently destroy access or a student profile.
 for(const id of lastProjections.keys())if(!next.has(id))throw Error('Archive students instead of deleting their records.');
 const timedNext=new Map(),timedWrites=[];
 for(const a of clean.assignments.filter(a=>a.timed)){const v=timedExamDoc(a),j=JSON.stringify(v);timedNext.set(a.id,j);if(lastTimedDocs.get(a.id)!==j)timedWrites.push([a.id,v]);}
 for(const id of lastTimedDocs.keys())if(!timedNext.has(id))throw Error('Keep timed exam history.');
 const fileNext=new Map(),fileWrites=[];
 for(const m of clean.materials.filter(m=>m.kind==='file')){const acl=fileAcl(m),j=JSON.stringify(acl);fileNext.set(m.id,j);if(lastFileAcls.get(m.id)!==j)fileWrites.push([m.id,acl]);}
 for(const id of lastFileAcls.keys())if(!fileNext.has(id)&&(JSON.parse(lastFileAcls.get(id)).published||id!==deleteFileId))throw Error('Use Delete file to remove a hidden upload.');
 let deleteRef=null,deleteChunks=[];
 if(deleteFileId){
  if(!lastFileAcls.has(deleteFileId)||fileNext.has(deleteFileId)||JSON.parse(lastFileAcls.get(deleteFileId)).published)throw Error('Hide the file before deleting it.');
  deleteRef=doc(db,'auvoLibraryFiles',deleteFileId);
  const [meta,chunks]=await Promise.all([getDocFromServer(deleteRef),getDocsFromServer(collection(deleteRef,'chunks'))]);
  if(meta.exists()&&meta.data().published)throw Error('This file was published again. Refresh before deleting.');
  if(!meta.exists()&&chunks.size)throw Error('File metadata is missing; cannot safely delete chunks.');
  deleteChunks=chunks.docs.map(d=>d.ref);
 }
 const expected=revision;
 const split=clean.storage==='split';
 const pieces=split?splitState(clean,lastLayout):null;
 const before=new Map(lastLayout.map(x=>[x.id,x.data]));
 const revs=new Map();
 if(split){for(const x of pieces.layout)revs.set(x.id,before.get(x.id)===x.data?lastRevs.get(x.id):expected+1);}
 await runTransaction(db,async tx=>{
  let existing=await tx.get(privateDoc);let r=existing.exists()?existing.data().revision:0;
  if(r!==expected)throw Error('Another device saved changes. Refresh before editing again.');
  // First upgrade only: keep an untouched copy of the old single document.
  let keepOld=null;
  if(split&&existing.exists()&&existing.data().state?.split!==1){const copy=await tx.get(backupDoc);if(!copy.exists())keepOld=existing.data().state;}
  if(deleteRef){
   const manifest=await tx.get(deleteRef);
   if(manifest.exists()&&manifest.data().published)throw Error('This file was published again. Refresh.');
   if(manifest.exists()){for(const ref of deleteChunks)tx.delete(ref);tx.delete(deleteRef);}
  }
  if(keepOld)tx.set(backupDoc,{state:keepOld,revision:expected,updatedAt:serverTimestamp()});
  if(split){
   for(const x of pieces.layout)if(before.get(x.id)!==x.data)tx.set(partDoc(x.id),{data:x.data,rev:expected+1,updatedAt:serverTimestamp()});
   for(const id of before.keys())if(!revs.has(id))tx.delete(partDoc(id));
   tx.set(privateDoc,{state:{version:1,split:1,header:pieces.header,parts:pieces.layout.map(x=>({key:x.key,id:x.id,rev:revs.get(x.id)}))},revision:expected+1,updatedAt:serverTimestamp()});
  }else tx.set(privateDoc,{state:clean,revision:expected+1,updatedAt:serverTimestamp()});
  for(const [id,v] of fileWrites)tx.update(doc(db,'auvoLibraryFiles',id),{...v,updatedAt:serverTimestamp()});
  for(const [id,v] of timedWrites)tx.set(examDoc(id),v);
  for(const [id,v] of changes)tx.set(viewDoc(id),{...v,updatedAt:serverTimestamp()});
 });
 revision=expected+1;if(split){lastLayout=pieces.layout;lastRevs=revs;}lastProjections=next;lastTimedDocs=timedNext;lastFileAcls=fileNext;s.financeViewsVersion=17;s.reviewViewsVersion=REVIEW_VERSION;s.reviewViewsAt=verified;
}
// First teacher open of v17 backfills existing view documents once, revision-checked.
// A regular teacher save also migrates, so an initial conflict never strands accounts.
export async function publishStudentFinanceViews(s){
 teacher();
 if(s.financeViewsVersion===17)return false;
 await saveTeacher(s,{forceStudentViews:true});
 return true;
}
export async function publishStudentReviewViews(s){
 teacher();let verified=Number.isFinite(s.reviewViewsAt)?s.reviewViewsAt:0;
 if(awaitingReviewClock(s).length){try{verified=Math.max(verified,await verifiedClock())}catch{}}
 if(!reviewSyncDue(s,verified))return false;
 await saveTeacher(s,{forceStudentViews:s.reviewViewsVersion!==REVIEW_VERSION,verifiedReviewTime:verified});
 return true;
}
function profilePreferencesDoc(uid){return doc(db,'auvoStudentViews',uid,'profilePreferences','profile');}
async function readOwnPreferences(uid){
 try{const snap=await getDocFromServer(profilePreferencesDoc(uid));return snap.exists()?safeProfilePreferences(snap.data()):{...EMPTY_PROFILE};}
 catch(e){return {...EMPTY_PROFILE};}
}
export async function saveProfilePreferences(raw){
 const uid=student(),value=validateProfilePreferences(raw);
 try{await setDoc(profilePreferencesDoc(uid),{...value,updatedAt:serverTimestamp()});}
 catch(e){if(e.code==='permission-denied')throw Error('Profile preferences are not enabled yet. Ask Miss Ayoya to update AUVO Rules.');throw e;}
 return value;
}
export async function verifyStudentActive(){const uid=student();try{const snap=await getDocFromServer(viewDoc(uid));return snap.exists()&&snap.data().active===true;}catch(e){if(e.code==='permission-denied')return false;throw e;}}
export async function loadStudent(preloadedView=null){
 const uid=student();
 const [view,submissions,preferences]=await Promise.all([preloadedView?Promise.resolve(preloadedView):getDocFromServer(viewDoc(uid)).then(s=>s.exists()?s.data():null),getDocs(subColl(uid)),readOwnPreferences(uid)]);
 if(!view||!view.active)throw Error('Account inactive.');
 const s=projectedState(uid,view,submissions.docs.map(d=>({id:d.id,submittedAt:d.data().submittedAt?.toMillis()??null})));
 s.profilePreferences=preferences;previewActivityUid=isPreviewStudent(s.students[0])?uid:null;
 const hasBook=s.assignments.some(a=>a.mode==='book'&&a.type==='homework');
 const checksTask=hasBook?getDocsFromServer(bookColl(uid)).then(d=>({docs:d.docs})).catch(()=>null):Promise.resolve(null);
 const papersTask=hasBook?getDocsFromServer(paperColl(uid)).then(d=>({docs:d.docs})).catch(()=>null):Promise.resolve(null);
 const timedTask=s.assignments.some(a=>a.timed&&!a.submitted)?Promise.all([verifiedClock(),getDocsFromServer(timedColl(uid))]):Promise.resolve(null);
 const [checks,papers,timed]=await Promise.all([checksTask,papersTask,timedTask]);
 if(hasBook){
  if(checks)s.bookCompletion={...s.bookCompletion,...Object.fromEntries(checks.docs.filter(d=>s.assignments.some(a=>a.id===d.id&&a.mode==='book'&&a.type==='homework')).map(d=>[d.id,d.data().completed===true]))};
  else{s.bookCompletion=s.bookCompletion??{};s.bookChecksUnavailable=true;}
  if(papers)s.paperSubmissions=Object.fromEntries(papers.docs.filter(d=>s.assignments.some(a=>a.id===d.id&&a.mode==='book'&&a.type==='homework')).map(d=>[d.id,paperMeta(d.data(),uid)]));else s.paperUnavailable=true;
 }
 if(timed){
  const [now,drafts]=timed;s.timedServerNow=now;s.timedDraftIds=[];
  for(const d of drafts.docs){const a=s.assignments.find(a=>a.id===d.id&&a.timed);if(!a)continue;
   const v=d.data();if(!sameRound(a,uid,v))continue;if(attemptDone(a,uid,v,now)){const submittedAt=v.final?v.updatedAt?.toMillis()??null:personalDeadline(a,uid,v);let prior=s.attempts.find(t=>t.assignmentId===a.id);if(!prior)s.attempts.push({id:a.id,assignmentId:a.id,studentId:uid,published:false,submittedAt});else if(!Number.isFinite(prior.submittedAt))prior.submittedAt=submittedAt;}
   else {s.timedDraftIds.push(a.id);a.personalDeadline=personalDeadline(a,uid,v);}
  }
 }
 return s;
}
function onlineDraftDoc(uid,id){return doc(db,'auvoStudentViews',uid,'onlineDrafts',id)}
export async function loadOnlineDraft(id){
 const uid=student(),snap=await getDocFromServer(onlineDraftDoc(uid,id));
 return snap.exists()?snap.data().answers:{};
}
export async function saveOnlineDraft(id,changes){
 const uid=student(),ref=onlineDraftDoc(uid,id),finalRef=doc(db,'auvoStudentViews',uid,'submissions',id);
 return runTransaction(db,async tx=>{
  const [prior,final]=await Promise.all([tx.get(ref),tx.get(finalRef)]);
  if(final.exists())throw Error('Assignment already submitted.');
  const answers={...prior.data()?.answers,...changes};
  tx.set(ref,{answers,updatedAt:serverTimestamp()});return answers;
 });
}
export async function submitStudent(assignmentId,answers){
 const uid=student();
 const view=await getDocFromServer(viewDoc(uid));if(!view.exists()||!view.data().active)throw Error('Account inactive.');
 const a=view.data().assignments[assignmentId];if(!a||a.submitted||a.timed||a.mode==='book'||(a.availability??'open')!=='open'||!a.questionIds?.length)throw Error('This assignment is not open.');
 validateAnswers(a.questions,answers);
 const ref=doc(db,'auvoStudentViews',uid,'submissions',assignmentId);
 await runTransaction(db,async tx=>{const prior=await tx.get(ref);if(!prior.exists())tx.set(ref,{answers:{...answers},submittedAt:serverTimestamp()});});
 return loadStudent();
}
export async function startTimed(id){
 const uid=student(),view=await getDocFromServer(viewDoc(uid)),a=view.data()?.assignments?.[id];
 if(!a?.timed||a.submitted||!view.data().active)throw Error('This exam is not available. Refresh to check.');
 const p=policyFor(a,uid),ref=timedDoc(uid,id),now=await verifiedClock();
 await runTransaction(db,async tx=>{
  const prior=await tx.get(ref),v=prior.data();
  if(v&&sameRound(a,uid,v)){
   if(v.final||now>=personalDeadline(a,uid,v))throw Error('Your exam has ended or has already been submitted.');
   if(p&&!v.startedAt)throw Error('This older attempt must be reopened by your teacher.');
   return;
  }
  if(timedStatus(a,now,uid)!=='open')throw Error('The exam is not open for new attempts.');
  if(!p){if(prior.exists())throw Error('Your exam has ended.');tx.set(ref,{answers:{},final:false,updatedAt:serverTimestamp()});return;}
  if(v&&roundOf(v)>=p.epoch)throw Error('Refresh to check the latest exam access.');
  tx.set(ref,{answers:p.keepAnswers&&v&&roundOf(v)===p.epoch-1?v.answers:{},final:false,epoch:p.epoch,startedAt:serverTimestamp(),windowCloseMs:p.closeMs,minutes:p.minutes,updatedAt:serverTimestamp()});
 });
 const snap=await getDocFromServer(ref),v=snap.data();
 if(!v||!sameRound(a,uid,v)||v.final)throw Error('Exam access changed. Refresh.');
 const q=await getDocFromServer(examDoc(id));if(!q.exists())throw Error('Exam unavailable.');
 const clock=await verifiedClock(),endMs=personalDeadline(a,uid,v);
 if(clock>=endMs)throw Error('Your exam time has ended.');
 return {questions:q.data().questions,answers:v.answers,endMs,serverNow:clock,epoch:p?.epoch??null};
}
export async function saveTimed(id,changes,final=false,epoch=null){
 const uid=student(),ref=timedDoc(uid,id);
 return runTransaction(db,async tx=>{
  const prior=await tx.get(ref),v=prior.data();
  if(!v||v.final)throw Error('This exam is already submitted or unavailable.');
  if((v.startedAt?v.epoch:null)!==epoch)throw Error('This attempt was replaced. Refresh and start the new attempt.');
  const answers={...v.answers,...changes};
  tx.set(ref,{...v,answers,final:!!final,updatedAt:serverTimestamp()});return answers;
 });
}
function randomDigits(n){const range=10**n,limit=Math.floor(2**32/range)*range,a=new Uint32Array(1);do{crypto.getRandomValues(a)}while(a[0]>=limit);return String(a[0]%range).padStart(n,'0')}
function randomHex(n){return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function provisioningStatus(uid){teacher();const snap=await getDocFromServer(viewDoc(uid));return snap.exists()&&snap.data().active===true;}
function randomSecurePassword(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let out='';const bytes=new Uint8Array(12);crypto.getRandomValues(bytes);for(const b of bytes)out+=alphabet[b&31];return out}
export async function provisionStudent(mode='secure'){
 teacher();const password=()=>mode==='trial'?randomDigits(6):randomSecurePassword();let code=randomDigits(4),secret=password();
 const secondary=initializeApp(firebaseConfig,'auvo-provision-'+randomHex(6));
 const secondAuth=getAuth(secondary);
 await setPersistence(secondAuth,inMemoryPersistence);
 let user;
 try{
  for(let i=0;i<30;i++){try{user=(await createUserWithEmailAndPassword(secondAuth,studentAlias(code),secret)).user;break}catch(e){if(e.code!=='auth/email-already-in-use')throw e;code=randomDigits(4);secret=password()}}if(!user)throw Error('Could not allocate a unique code; try again.');
  return {id:user.uid,code,secret,commit:async()=>{try{await signOut(secondAuth)}finally{await deleteApp(secondary)}},rollback:async()=>{try{await deleteUser(user)}finally{await deleteApp(secondary)}}}
 }catch(e){await deleteApp(secondary);throw e}
}

export async function getMessages(uid,count=50){
 if(auth.currentUser?.uid===ownerUid)teacher();else if(student()!==uid)throw Error('Not your conversation.');
 const snap=await getDocsFromServer(query(collection(db,'auvoStudentViews',uid,'messages'),orderBy('at','desc'),limit(Math.max(1,Math.min(50,count)))));
 return snap.docs.map(d=>({id:d.id,sender:d.data().sender,text:d.data().text,at:d.data().at?.toMillis()??0})).reverse();
}
// Subscribe only to a conversation already authorized for the current account.
export function subscribeMessages(uid,onChange,onError=()=>{}){
 if(auth.currentUser?.uid===ownerUid)teacher();else if(student()!==uid)throw Error('Not your conversation.');
 if(typeof onChange!=='function'||typeof onError!=='function')throw Error('Missing message listener.');
 const ref=query(collection(db,'auvoStudentViews',uid,'messages'),orderBy('at','desc'),limit(20));
 return onSnapshot(ref,snap=>onChange(snap.docs.map(d=>({id:d.id,sender:d.data().sender,text:d.data().text,at:d.data().at?.toMillis()??0})).reverse()),onError);
}
export async function sendPrivateMessage(uid,text){
 const asTeacher=auth.currentUser?.uid===ownerUid;
 if(asTeacher)teacher();else if(student()!==uid)throw Error('Not your conversation.');
 const clean=String(text??'').trim();if(!clean||clean.length>1000)throw Error('Write 1–1000 characters.');
 const ref=doc(collection(db,'auvoStudentViews',uid,'messages'));
 await runTransaction(db,async tx=>{tx.set(ref,{sender:asTeacher?'teacher':'student',text:clean,at:serverTimestamp()});});
}

// A group message is copied into each selected recipient's private conversation.
// One stable message ID per broadcast makes an uncertain retry idempotent.
export async function sendGroupMessages({id,text,recipients}){
 teacher();
 if(typeof id!=='string'||!(/^[a-f0-9-]{36}$/i.test(id))||!Array.isArray(recipients)||!recipients.length||recipients.length>100||new Set(recipients).size!==recipients.length||recipients.some(x=>typeof x!=='string'||!x||x.includes('/')))throw Error('Invalid group recipients.');
 const clean=String(text??'').trim();if(!clean||clean.length>1000)throw Error('Write 1–1000 characters.');
 const delivered=[],failed=[];
 for(let i=0;i<recipients.length;i+=8){
  await Promise.all(recipients.slice(i,i+8).map(async uid=>{
   try{
    const ref=doc(db,'auvoStudentViews',uid,'messages','group-'+id);
    await runTransaction(db,async tx=>{
     const existing=await tx.get(ref);
     if(existing.exists()){const data=existing.data();if(data.sender!=='teacher'||data.text!==clean)throw Error('Message ID conflict.');return}
     tx.set(ref,{sender:'teacher',text:clean,at:serverTimestamp()});
    });
    delivered.push(uid);
   }catch{failed.push(uid)}
  }));
 }
 return {delivered,failed};
}
export async function libraryUsage(){
 teacher();const found=await getDocsFromServer(collection(db,'auvoLibraryFiles'));
 return found.docs.reduce((n,d)=>n+(d.data().size??0),0);
}
export async function uploadLibraryFile(file){
 teacher();const usage=await libraryUsage();if(usage+file.size>LIBRARY_MAX)throw Error('The free pilot library limit is 32 MB. Use a link for more material.');
 const ref=doc(db,'auvoLibraryFiles',file.id),batch=writeBatch(db);
 batch.set(ref,{fileName:file.fileName,mime:file.mime,size:file.size,count:file.count,hash:file.hash,published:false,memberIds:[],createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 file.chunks.forEach((bytes,index)=>batch.set(doc(ref,'chunks',String(index)),{index,bytes:Bytes.fromUint8Array(bytes)}));
 await batch.commit();
}
export async function discardUnregisteredUpload(id){
 teacher();const saved=await readWorkspace();
 if(saved.state?.materials.some(m=>m.id===id))return false;
 const ref=doc(db,'auvoLibraryFiles',id),meta=await getDocFromServer(ref);
 if(!meta.exists()||meta.data().published)return false;
 const chunks=await getDocsFromServer(collection(ref,'chunks')),batch=writeBatch(db);
 chunks.docs.forEach(d=>batch.delete(d.ref));batch.delete(ref);await batch.commit();return true;
}
export async function downloadLibraryFile(id){
 if(auth.currentUser?.uid===ownerUid)teacher();else student();
 const ref=doc(db,'auvoLibraryFiles',id),snap=await getDocFromServer(ref);
 if(!snap.exists())throw Error('The file is unavailable.');
 const meta=snap.data(),chunks=await getDocsFromServer(collection(ref,'chunks'));
 return {fileName:meta.fileName,blob:await assembleFile(meta,chunks.docs.map(d=>({index:d.data().index,bytes:d.data().bytes.toUint8Array()})))};
}

// Academic drafts are private teacher documents, isolated from issued exams and grades.
export async function loadExamDrafts(){
 teacher();
 const snapshots=await getDocsFromServer(collection(db,'auvoExamDrafts'));
 return snapshots.docs.map(s=>decodeExamDraft(s.id,s.data())).filter(Boolean);
}
export async function saveExamDraft(record){
 teacher();
 if(!validExamDraftId(record?.id))throw Error('Invalid private draft ID.');
 const data=encodeExamDraft(record), candidate=decodeExamDraft(record.id,data);
 const ref=doc(db,'auvoExamDrafts',record.id);
 return runTransaction(db,async tx=>{
  const snap=await tx.get(ref),previous=snap.exists()?decodeExamDraft(record.id,snap.data()):null;
  const winner=chooseExamDraft(candidate,previous);
  // Only a new winning revision changes storage; retries are idempotent.
  if(previous&&JSON.stringify(winner)===JSON.stringify(previous))return previous;
  tx.set(ref,{...encodeExamDraft(winner),updatedAt:serverTimestamp()});
  return winner;
 });
}
export async function deleteExamDraft(id,modifiedAt=Date.now()){
 teacher();
 return saveExamDraft({id,modifiedAt,deleted:true});
}
