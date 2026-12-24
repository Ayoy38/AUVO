// Loaded only from the real AUVO login, not the existing demo.
// All credentials stay in Firebase Auth; no password written to Firestore or localStorage.
import {LIBRARY_MAX,fileAcl,assembleFile} from './auvo-library.mjs';
import {assignedTo} from './auvo-academic.mjs';
import {timedExamDoc,gradeTimed,timedStatus} from './auvo-timed.mjs';
import {firebaseConfig,ownerUid} from './auvo-firebase-config.mjs';
import {emptyLiveState,projectStudent,projectedState,validateSubmission,studentAlias,sizeGuard} from './auvo-live-model.mjs';
const base='https://www.gstatic.com/firebasejs/12.6.0/';
const [{initializeApp,deleteApp},{getAuth,signInWithEmailAndPassword,signOut,createUserWithEmailAndPassword,setPersistence,inMemoryPersistence,deleteUser,browserLocalPersistence,browserSessionPersistence,onAuthStateChanged},{getFirestore,doc,getDoc,getDocFromServer,getDocs,getDocsFromServer,collection,runTransaction,serverTimestamp,setDoc,query,orderBy,limit,writeBatch,Bytes}]=await Promise.all([
 import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')
]);
if(firebaseConfig.projectId!=='auro-fa65a')throw Error('AUVO configuration is not the independent project.');
if(ownerUid==='AUVO_OWNER_UID_PENDING')throw Error('AUVO account setup is not complete yet.');
const app=initializeApp(firebaseConfig,'auvo-live'),auth=getAuth(app),db=getFirestore(app);
// Keep Firebase’s previously selected persistence. Choose explicitly on sign-in.
const privateDoc=doc(db,'auvoAdmin','workspace');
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
export async function logout(){revision=0;lastProjections.clear();lastTimedDocs.clear();lastFileAcls.clear();await signOut(auth)}
export async function loadTeacher({collectResults=true}={}){
 teacher();const snap=await getDoc(privateDoc);
 let s=snap.exists()?snap.data().state:emptyLiveState();
 revision=snap.exists()?snap.data().revision:0;
 if(!s||s.version!==1||!Array.isArray(s.students))throw Error('Unsupported AUVO data format.');
 s=plain(s);lastFileAcls=new Map(s.materials.filter(m=>m.kind==='file').map(m=>[m.id,JSON.stringify(fileAcl(m))]));lastTimedDocs=new Map(s.assignments.filter(a=>a.timed).map(a=>[a.id,JSON.stringify(timedExamDoc(a))]));lastProjections=new Map(s.students.map(st=>[st.id,JSON.stringify(projectStudent(s,st))]));
 // Open the workspace first; collect fresh results when academic pages are opened or on Refresh.
 if(collectResults)await Promise.all([collectTeacherResults(s),loadBookChecks(s)]);
 return s;
}
export async function loadBookChecks(s){
 teacher();const students=s.students.filter(st=>st.active!==false&&s.assignments.some(a=>a.published&&a.mode==='book'&&a.type==='homework'&&!a.cancelled&&assignedTo(a,st)));
 try{const rows=await Promise.all(students.map(async st=>({id:st.id,entries:await getDocsFromServer(bookColl(st.id))})));s.bookChecks={};for(const {id,entries} of rows){s.bookChecks[id]={};for(const d of entries.docs){const a=s.assignments.find(a=>a.id===d.id&&a.mode==='book'&&a.type==='homework'&&a.published&&assignedTo(a,s.students.find(st=>st.id===id)));if(a)s.bookChecks[id][d.id]={completed:d.data().completed===true,updatedAt:d.data().updatedAt?.toMillis()??0};}}s.bookChecksUnavailable=false;}catch(e){s.bookChecksUnavailable=true;/* older rules must not block ordinary AUVO */}return s.bookChecks;
}
export async function setBookCompletion(id,completed){
 const uid=student(),snap=await getDocFromServer(viewDoc(uid));const a=snap.data()?.assignments?.[id];if(!snap.exists()||!snap.data().active||a?.mode!=='book'||a?.type!=='homework'||typeof completed!=='boolean')throw Error('This book homework is not assigned.');
 const ref=bookDoc(uid,id);try{await runTransaction(db,async tx=>{const prior=await tx.get(ref);if(!prior.exists()||prior.data().completed!==completed)tx.set(ref,{completed,updatedAt:serverTimestamp()});});}catch(e){if(e.code==='permission-denied')throw Error('Book completion is not enabled yet. Ask Miss Ayoya.');throw e;}
 return completed;
}
async function collectTeacherResults(s){
 teacher();
 const known=new Set(s.attempts.map(t=>t.studentId+':'+t.assignmentId));
 const need=(st,timed)=>s.assignments.some(a=>a.mode!=='book'&&Boolean(a.timed)===timed&&assignedTo(a,st)&&!known.has(st.id+':'+a.id));
 const ordinary=s.students.filter(st=>st.active!==false&&need(st,false));
 const timed=s.students.filter(st=>need(st,true));
 // Start independent network reads together, not one after another.
 const [groups,timedData]=await Promise.all([
   Promise.all(ordinary.map(async st=>({uid:st.id,items:await getDocs(subColl(st.id))}))),
   timed.length?Promise.all([verifiedClock(),Promise.all(timed.map(async st=>({st,items:await getDocsFromServer(timedColl(st.id))})))]):Promise.resolve(null)
 ]);
 for(const g of groups)for(const item of g.items.docs){
  if(s.attempts.some(x=>x.studentId===g.uid&&x.assignmentId===item.id))continue;
  try{s.attempts.push(validateSubmission(s,g.uid,item.id,item.data().answers,{includeCancelled:true}))}
  catch(e){console.warn('Invalid submission requires review: '+item.id)}
 }
 if(timedData){const [now,drafts]=timedData;
  for(const {st,items} of drafts)for(const item of items.docs){
   const a=s.assignments.find(a=>a.timed&&a.id===item.id&&assignedTo(a,st)),v=item.data();
   if(!a||(!v.final&&(a.cancelled||now<a.endMs))||s.attempts.some(t=>t.studentId===st.id&&t.assignmentId===a.id))continue;
   try{s.attempts.push(gradeTimed(a,st.id,v.answers))}catch(e){console.warn('Invalid timed submission requires review: '+item.id)}
  }
 }
}
export async function saveTeacher(s,{deleteFileId=null}={}){
 teacher();let clean=plain(s);delete clean.bookChecks;delete clean.bookChecksUnavailable;sizeGuard(clean);
 const next=new Map(),changes=[];
 for(const st of clean.students){
  let projection=projectStudent(clean,st),json=JSON.stringify(projection);
  next.set(st.id,json);
  if(lastProjections.get(st.id)!==json)changes.push([st.id,projection]);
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
 await runTransaction(db,async tx=>{
  let existing=await tx.get(privateDoc);let r=existing.exists()?existing.data().revision:0;
  if(r!==expected)throw Error('Another device saved changes. Refresh before editing again.');
  if(deleteRef){
   const manifest=await tx.get(deleteRef);
   if(manifest.exists()&&manifest.data().published)throw Error('This file was published again. Refresh.');
   if(manifest.exists()){for(const ref of deleteChunks)tx.delete(ref);tx.delete(deleteRef);}
  }
  tx.set(privateDoc,{state:clean,revision:expected+1,updatedAt:serverTimestamp()});
  for(const [id,v] of fileWrites)tx.update(doc(db,'auvoLibraryFiles',id),{...v,updatedAt:serverTimestamp()});
  for(const [id,v] of timedWrites)tx.set(examDoc(id),v);
  for(const [id,v] of changes)tx.set(viewDoc(id),{...v,updatedAt:serverTimestamp()});
 });
 revision=expected+1;lastProjections=next;lastTimedDocs=timedNext;lastFileAcls=fileNext;
}
export async function loadStudent(preloadedView=null){
 const uid=student();
 const [view,submissions]=await Promise.all([preloadedView?Promise.resolve(preloadedView):getDocFromServer(viewDoc(uid)).then(s=>s.exists()?s.data():null),getDocs(subColl(uid))]);
 if(!view||!view.active)throw Error('Account inactive.');
 const s=projectedState(uid,view,submissions.docs.map(d=>({id:d.id})));
 if(s.assignments.some(a=>a.mode==='book'&&a.type==='homework')){try{const docs=await getDocsFromServer(bookColl(uid));s.bookCompletion=Object.fromEntries(docs.docs.filter(d=>s.assignments.some(a=>a.id===d.id&&a.mode==='book'&&a.type==='homework')).map(d=>[d.id,d.data().completed===true]));}catch{ s.bookCompletion={};s.bookChecksUnavailable=true; }}
 if(s.assignments.some(a=>a.timed)){
  const [now,drafts]=await Promise.all([verifiedClock(),getDocsFromServer(timedColl(uid))]);
  s.timedServerNow=now;s.timedDraftIds=[];
  for(const d of drafts.docs){const a=s.assignments.find(a=>a.id===d.id&&a.timed);if(!a)continue;
   if(d.data().final||now>=a.endMs){if(!s.attempts.some(t=>t.assignmentId===a.id))s.attempts.push({id:a.id,assignmentId:a.id,studentId:uid,published:false});}
   else s.timedDraftIds.push(a.id);
  }
 }
 return s;
}
export async function submitStudent(assignmentId,answers){
 const uid=student();
 const view=await getDoc(viewDoc(uid));if(!view.exists()||!view.data().active)throw Error('Account inactive.');
 const a=view.data().assignments[assignmentId];if(!a||a.mode==='book'||(a.availability??'open')!=='open'||!a.questionIds?.length)throw Error('This assignment is not open.');
 if(Object.keys(answers).length!==a.questions.length||a.questions.some(q=>!Object.hasOwn(answers,q.id)||!Number.isInteger(answers[q.id])||answers[q.id]<0||answers[q.id]>=q.options.length))throw Error('Answer each question.');
 const ref=doc(db,'auvoStudentViews',uid,'submissions',assignmentId);
 await runTransaction(db,async tx=>{const prior=await tx.get(ref);if(!prior.exists())tx.set(ref,{answers:{...answers},submittedAt:serverTimestamp()});});
 return loadStudent();
}
export async function startTimed(id){
 const uid=student(),view=await getDocFromServer(viewDoc(uid)),a=view.data()?.assignments?.[id];
 if(!a?.timed)throw Error('This exam is not assigned.');
 const now=await verifiedClock();
 if(timedStatus(a,now)!=='open')throw Error(now<a.startMs?'The exam has not opened yet.':'The exam has ended.');
 const q=await getDocFromServer(examDoc(id));if(!q.exists())throw Error('Exam unavailable.');
 const ref=timedDoc(uid,id);
 const saved=await runTransaction(db,async tx=>{
  const prior=await tx.get(ref);
  if(prior.exists()){if(prior.data().final)throw Error('Your exam has already been submitted.');return prior.data().answers;}
  tx.set(ref,{answers:{},final:false,updatedAt:serverTimestamp()});return {};
 });
 return {questions:q.data().questions,answers:saved,endMs:a.endMs,serverNow:now};
}
export async function saveTimed(id,answers,final=false){
 const uid=student(),ref=timedDoc(uid,id);
 await runTransaction(db,async tx=>{
  const prior=await tx.get(ref);
  if(prior.exists()&&prior.data().final)throw Error('This exam is already submitted.');
  tx.set(ref,{answers:{...answers},final:!!final,updatedAt:serverTimestamp()});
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
 teacher();const saved=await getDocFromServer(privateDoc);
 if(saved.exists()&&saved.data().state.materials.some(m=>m.id===id))return false;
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
