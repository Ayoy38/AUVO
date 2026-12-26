// Derived only from information already authorized for the current learner.
export function studentNotices(s,studentId){
 const n=[];
 for(const r of (s.groupIdentity?.rewards??[]))n.push({id:'group-reward:'+r.id,kind:'certificates',title:'Your group earned a reward!',detail:r.title+(r.reason?' · '+r.reason:''),date:r.createdAt??r.date});
 for(const a of s.assignments.filter(a=>a.published)){
  n.push({id:'assignment:'+a.id,kind:a.type==='quiz'?'exams':'homework',title:a.type==='quiz'?'Exam available':'Homework assigned',detail:a.title+(a.examDate?' · '+a.examDate+' '+a.examTime+' Cairo':a.dueDate?' · Due '+a.dueDate:''),date:a.createdAt??''});
  if(a.mode==='book'&&a.review)n.push({id:'book-review:'+a.id+':'+JSON.stringify(a.review),kind:'homework',title:'Homework reviewed',detail:a.title,date:a.createdAt??''});
 }
 for(const t of s.attempts.filter(t=>t.studentId===studentId&&t.published))n.push({id:'result:'+t.assignmentId+':'+t.score+':'+t.max,kind:'progress',title:'New result released',detail:s.assignments.find(a=>a.id===t.assignmentId)?.title??'Assessment',date:s.assignments.find(a=>a.id===t.assignmentId)?.createdAt??''});
 for(const c of (s.certificates??[]).filter(c=>c.studentId===studentId&&!c.revoked))n.push({id:'certificate:'+c.id,kind:'certificates',title:'You earned a certificate!',detail:c.reason,date:c.issuedAt??c.date});
 for(const m of s.materials)n.push({id:'material:'+m.id,kind:'library',title:'Learning material',detail:m.title,date:m.createdAt??''});
 for(const a of s.sessions.filter(x=>['scheduled','planned'].includes(x.status)&&x.time&&x.date>=new Date().toISOString().slice(0,10)))n.push({id:'session:'+a.id,kind:'sessions',title:'Upcoming lesson',detail:a.title+' · '+a.date+' '+a.time,date:a.date});
 return n.sort((a,b)=>String(b.date??'').localeCompare(String(a.date??''))||a.title.localeCompare(b.title));
}

// Exam alerts use the verified server-anchored clock for timed exams, never a device-time guess.
export function activeStudentExam(a,now,studentState){
 if(!a?.published||a.type!=='quiz'||a.cancelled||a.mode==='book'||a.submitted||(studentState.attempts??[]).some(t=>t.assignmentId===a.id))return false;
 return a.timed?Number.isFinite(now)&&Number.isFinite(a.startMs)&&Number.isFinite(a.endMs)&&a.startMs<=now&&now<a.endMs:a.availability==='open';
}
export function accountAlerts(s,seen,serverNow,{examSeen=new Set()}={}){
 const items=[];
 for(const a of s.assignments??[]){
  if(activeStudentExam(a,serverNow,s)){
   const id='exam-open:'+a.id+':'+(a.startMs??a.examDate??'')+':'+(a.endMs??'');
   if(!examSeen.has(id))items.push({id,noticeId:'assignment:'+a.id,kind:'exam',title:a.title,page:'exams',assignmentId:a.id});
  }
  if(a.published&&!a.cancelled&&!a.submitted&&a.type==='homework'&&!seen.has('assignment:'+a.id)&&!(s.attempts??[]).some(t=>t.assignmentId===a.id)&&!s.bookCompletion?.[a.id]&&!s.paperSubmissions?.[a.id]&&!['complete','late'].includes(a.review?.status)){
   items.push({id:'assignment:'+a.id,noticeId:'assignment:'+a.id,kind:'homework',title:a.title,page:'homework',assignmentId:a.id});
  }
 }
 return items.sort((a,b)=>Number(b.kind==='exam')-Number(a.kind==='exam'));
}
export function incomingMessageNotices(threads,role){
 const out=[];
 for(const [uid,entry] of threads)for(const m of entry.messages??[]){
  if(m.sender===(role==='teacher'?'student':'teacher'))out.push({id:'message:'+uid+':'+m.id,kind:'messages',title:'New message from '+(role==='teacher'?entry.name:'Miss Ayoya'),detail:String(m.text??'').slice(0,120),date:m.at?new Date(m.at).toISOString():'',thread:uid});
 }
 return out;
}
