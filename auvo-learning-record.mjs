import {realStudents,isPreviewStudentId} from './auvo-preview-account.mjs?v=24';
import {cairoDate,members,sessionUnits} from './auvo-daily.mjs?v=24';
export const validRecordMonth = m => typeof m==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const dateOf = a => a?.examDate || a?.dueDate || a?.createdAt?.slice(0,10) || '';
const numberOrNull = n => typeof n==='number' && Number.isFinite(n) ? n : null;
const sortDate = (a,b) => String(b.date).localeCompare(String(a.date));
export function learningRecord(s,id,month=''){
 const st=s.students.find(v=>v.id===id&&!v.replacedBy);
 if(!st)throw Error('Student unavailable.');
 if(month&&!validRecordMonth(month))throw Error('Choose a valid month.');
 const dateMatches=d=>!month||String(d).startsWith(month);
 const records=[];
 const add=(a,r,visibility,source)=>{if(!dateMatches(dateOf(a)))return;records.push({assignmentId:a.id,title:a.title??'Assessment',date:dateOf(a),type:a.type??'quiz',source,visibility,status:r.status??(visibility==='released'?'Released':'Pending review'),score:numberOrNull(r.score),max:numberOrNull(r.max),cancelled:!!a.cancelled});};
 for(const t of (s.attempts??[]).filter(t=>t.studentId===id)){
  const a=s.assignments.find(a=>a.id===t.assignmentId)??{id:t.assignmentId,title:'Assessment'};
  add(a,t,t.published?'released':'private','Online');
 }
 for(const a of s.assignments){
  const review=a.reviews?.[id];
  if(review?.released)add(a,review.released,'released',a.type==='quiz'?'Paper / book exam':'Book homework');
  const r=review?.draft,b=review?.released;
  if(r&&(!b||['status','score','max','feedback','noScore'].some(k=>r[k]!==b[k])))add(a,r,'private',a.type==='quiz'?'Paper / book exam':'Book homework');
 }
 const timeline=(s.sessions??[]).filter(x=>x.date<=cairoDate()&&dateMatches(x.date)&&(s.attendance.some(a=>a.studentId===id&&a.sessionId===x.id)||members(s,x).some(p=>p.id===id))).map(x=>{
  const at=s.attendance.find(a=>a.studentId===id&&a.sessionId===x.id),e=x.evaluations?.[id];
  return {lessonId:x.id,units:sessionUnits(x,at),title:x.title,date:x.date,time:x.time??'',attendance:x.status==='cancelled'?'cancelled':at?.status??'unmarked',evaluation:numberOrNull(e?.score),visibility:e?.shared?'released':'private'};
 }).sort(sortDate);
 const released=records.filter(r=>r.visibility==='released'&&!r.cancelled);
 const scored=released.filter(r=>r.score!==null&&r.max>0&&r.score>=0&&r.score<=r.max);
 const awards=(s.certificates??[]).filter(c=>c.studentId===id&&!c.revoked&&dateMatches(c.date)).map(c=>({date:c.date,reason:c.reason??'Certificate'}));
 return {student:{id:st.id,name:st.name,group:st.group,grade:st.grade},month,records:records.sort(sortDate),timeline,awards,present:timeline.filter(x=>x.attendance==='present').reduce((n,x)=>n+x.units,0),absent:timeline.filter(x=>x.attendance==='absent').reduce((n,x)=>n+x.units,0),cancelled:timeline.filter(x=>x.attendance==='cancelled').length,unmarked:timeline.filter(x=>x.attendance==='unmarked').length,average:scored.length?Math.round(scored.reduce((n,r)=>n+r.score/r.max*100,0)/scored.length*10)/10:null,releasedCount:released.length,scoredCount:scored.length};
}
export function gradeBackup(s){
 const records=[],evaluations=[];
 for(const st of realStudents(s)){
  const rec=learningRecord(s,st.id),identity={studentId:st.id,studentName:st.name,group:st.group};
  for(const r of rec.records)records.push({...identity,...r});
  for(const x of rec.timeline.filter(x=>x.evaluation!==null))evaluations.push({...identity,...x});
 }
 return {format:'AUVO private grade backup v1',exportedAt:new Date().toISOString(),records,evaluations};
}
function csvValue(v){const s=String(v??'');return '"'+(/^[\s\uFEFF]*[=+\-@]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';}
export function gradeBackupCsv(s){
 const b=gradeBackup(s),header=['studentId','studentName','group','recordId','title','date','type','source','visibility','status','score','max','cancelled'];
 const rows=b.records.map(r=>[r.studentId,r.studentName,r.group,r.assignmentId,r.title,r.date,r.type,r.source,r.visibility,r.status,r.score,r.max,r.cancelled]);
 for(const r of b.evaluations)rows.push([r.studentId,r.studentName,r.group,r.lessonId,r.title,r.date,'session','Lesson evaluation',r.visibility,r.attendance,r.evaluation,100,r.attendance==='cancelled']);
 return '\uFEFF'+[header,...rows].map(row=>row.map(csvValue).join(',')).join('\r\n');
}
export function monthlyAchievement(s,id,month){
 if(isPreviewStudentId(s,id))throw Error('Test accounts are excluded from reports.');
 if(!validRecordMonth(month))throw Error('Choose a valid month.');
 const r=learningRecord(s,id,month);
 // Strict allowlist: absolutely no draft/private evaluation, payment, credential or other learner data.
 return {name:r.student.name,group:r.student.group,grade:r.student.grade,month,present:r.present,absent:r.absent,releasedCount:r.releasedCount,scoredCount:r.scoredCount,average:r.average,awardCount:r.awards.length,awards:r.awards.slice(0,4),work:r.records.filter(x=>x.visibility==='released'&&!x.cancelled).slice(0,3).map(x=>({title:x.title,score:x.score,max:x.max,status:x.status}))};
}
export async function achievementCanvas(r){
 await document.fonts.load('400 40px "Patrick Hand"');
 const cv=document.createElement('canvas');cv.width=1240;cv.height=1754;const c=cv.getContext('2d');
 const round=(x,y,w,h,radius,fill)=>{c.beginPath();c.roundRect(x,y,w,h,radius);c.fillStyle=fill;c.fill();};
 const fit=(value,x,y,max,size=38,color='#39265b',bold=false)=>{c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font=(bold?'700':'400')+' '+size+'px "Patrick Hand"';let v=String(value??'');while(c.measureText(v).width>max&&size>20){size--;c.font=(bold?'700':'400')+' '+size+'px "Patrick Hand"';}c.fillText(v,x,y,max);};
 const bg=c.createLinearGradient(0,0,1240,1754);bg.addColorStop(0,'#fff6e4');bg.addColorStop(.5,'#f7edfc');bg.addColorStop(1,'#fffdf9');c.fillStyle=bg;c.fillRect(0,0,1240,1754);c.strokeStyle='#be9755';c.lineWidth=5;c.strokeRect(35,35,1170,1684);
 round(65,65,1110,265,42,'#39265b');
 const logo=new Image();await new Promise(resolve=>{logo.onload=resolve;logo.onerror=resolve;logo.src='auvo-logo.png';});if(logo.naturalWidth){let scale=Math.min(420/logo.naturalWidth,150/logo.naturalHeight);c.drawImage(logo,620-logo.naturalWidth*scale/2,80,logo.naturalWidth*scale,logo.naturalHeight*scale);}
 fit('Monthly Achievement',620,270,1030,64,'#ffe1a0',true);
 fit(r.name,620,410,1050,80,'#39265b',true);
 fit(r.month+'  •  '+r.grade+'  •  '+r.group,620,490,1050,39);
 [['Attended',r.present],['Released results',r.releasedCount],['Awards',r.awardCount]].forEach(([label,num],i)=>{let x=77+i*366;round(x,560,354,178,30,'#fffdf9');fit(label,x+177,610,324,36,'#6d548a',true);fit(num,x+177,680,305,76,'#39265b',true);});
 round(77,780,1086,155,30,'#e8d9f4');fit('Average of '+r.scoredCount+' released scored '+(r.scoredCount===1?'result':'results'),620,822,1020,36);fit(r.average===null?'Not recorded':r.average+'%',620,882,1020,64,'#39265b',true);
 fit('Learning highlights',620,1010,1050,52,'#39265b',true);
 const rows=[...r.work.map(x=>x.title+'  •  '+(x.score!==null&&x.max!==null?x.score+' / '+x.max:x.status)),...r.awards.map(a=>'Award: '+a.reason)].slice(0,7);
 if(!rows.length)fit('Your learning story is just beginning!',620,1100,1050,40);
 rows.forEach((v,i)=>{round(95,1055+i*79,1050,65,22,'#fffdf9');fit(v,620,1088+i*79,990,38)});
 fit('Keep growing, one little step at a time. ♡',620,1620,1080,42,'#74578e',true);
 fit('With love, Miss Ayoya  •  Released progress only',620,1676,1070,33,'#74578e');
 return cv;
}
