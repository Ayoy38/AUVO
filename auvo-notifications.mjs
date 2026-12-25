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
 return n.sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title));
}
