import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
import {simpleFinance} from './auvo-payments-simple.mjs?v=29';
import {money} from './core.mjs?v=24';
import {studentFile} from './auvo-student-file.mjs?v=29';
import {monthSummary,cairoDate,sessionUnits} from './auvo-daily.mjs?v=29';
// User-controlled private report, drawn only from actual saved records.
export function academicReport(s,studentId,includeArchived=false){
 const st=s.students.find(st=>st.id===studentId);if(!st||isPreviewStudent(st))throw Error('Choose a real student. Test accounts are excluded from reports.');
 const attendance=s.attendance.filter(a=>a.studentId===studentId&&(includeArchived||!s.sessions.find(x=>x.id===a.sessionId)?.termArchiveId));
 const records=s.attempts.filter(t=>t.studentId===studentId&&t.published&&(includeArchived||!t.termArchiveId&&!s.assignments.find(a=>a.id===t.assignmentId)?.termArchiveId)).map(t=>{const a=s.assignments.find(a=>a.id===t.assignmentId);return {title:a?.title??'Assessment',status:'Released',date:a?.examDate||a?.dueDate||a?.createdAt?.slice(0,10)||'',score:t.score+'/'+t.max}});
 for(const a of s.assignments.filter(a=>a.mode==='book'&&a.reviews?.[studentId]?.released&&(includeArchived||!a.termArchiveId))){
  const r=a.reviews[studentId].released;records.push({title:a.title,status:r.status,date:a.examDate||a.dueDate,score:r.score===null?'—':r.score+'/'+r.max});
 }
 records.sort((a,b)=>b.date.localeCompare(a.date));
 return {name:st.name,group:st.group,grade:st.grade,date:cairoDate(),present:attendance.filter(a=>a.status==='present').reduce((n,a)=>n+sessionUnits(s.sessions.find(x=>x.id===a.sessionId),a),0),absent:attendance.filter(a=>a.status==='absent').reduce((n,a)=>n+sessionUnits(s.sessions.find(x=>x.id===a.sessionId),a),0),cancelled:attendance.filter(a=>a.status==='cancelled').length,records,awards:(s.certificates??[]).filter(c=>c.studentId===studentId&&!c.revoked&&(includeArchived||!c.termArchiveId)).length};
}
export function parentReport(s,studentId,month,includeFinance=false){
 const base=academicReport(s,studentId,true),f=studentFile(s,studentId,month),auto=new Map(simpleFinance(s,studentId).rows.map(r=>[r.sessionId,r.payment]));
 const attendance=f.rows.filter(x=>x.status!=='unmarked').map(x=>({title:'Lesson · '+x.title+(x.units===2?' (Double)':''),date:x.date,status:x.status,score:(x.status==='present'?'Present':x.status==='absent'?'Absent':'Cancelled')+(includeFinance&&x.status==='present'?' · '+(auto.get(x.sessionId)??x.payment):'')}));
 const financial=includeFinance?[{title:'Opening balance',date:month,score:money(f.summary.opening)},{title:'Net charges (month)',date:month,score:money(f.summary.charges)},{title:'Payments received (month)',date:month,score:money(f.summary.paid)},{title:'Closing balance',date:month,score:money(f.summary.closing)}]:[];
 return {...base,title:'Parent Report',period:month,present:f.present,absent:f.absent,cancelled:f.cancelled,awards:(s.certificates??[]).filter(c=>c.studentId===studentId&&!c.revoked&&String(c.date).startsWith(month)).length,records:[...attendance,...base.records.filter(r=>r.date?.startsWith(month)),...financial],includeFinance:!!includeFinance,parent:true};
}
function image(src){return new Promise((resolve,reject)=>{let i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src})}
function fit(c,s,x,y,max,size=37,color='#342458',font='400 %px "Patrick Hand"'){let t=String(s??'');c.fillStyle=color;c.textBaseline='middle';c.textAlign='left';c.font=font.replace('%',size);while(c.measureText(t).width>max&&size>17){size--;c.font=font.replace('%',size)}c.fillText(t,x,y,max)}
export async function reportCanvases(report){
 await Promise.all([document.fonts.load('700 55px Caveat'),document.fonts.load('400 37px "Patrick Hand"')]);
 const logo=await image('auvo-logo.png'),pages=Math.max(1,Math.ceil(report.records.length/14)),canvases=[];
 for(let pg=0;pg<pages;pg++){
  const canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;const c=canvas.getContext('2d');
  c.fillStyle='#fffdf9';c.fillRect(0,0,1240,1754);c.strokeStyle='#bc9854';c.lineWidth=5;c.strokeRect(30,30,1180,1694);
  c.fillStyle='#352658';c.fillRect(42,42,1156,240);
  const r=Math.min(320/logo.width,190/logo.height);c.drawImage(logo,67,65,logo.width*r,logo.height*r);
  fit(c,report.title??'Learning Progress',420,125,725,65,'#ffdf9e','700 %px Caveat');fit(c,report.parent?'Month: '+report.period:'Private academic report • '+report.date,420,205,730,34,'#f6eafa');
  fit(c,report.name,65,345,1110,63,'#36235b','700 %px Caveat');fit(c,report.grade+' · '+report.group,65,410,1110,37);
  const summary=[['Present',report.present],['Absent',report.absent],report.parent?['Cancelled',report.cancelled]:['Awards',report.awards]];
  summary.forEach(([label,val],i)=>{let x=65+i*376;c.fillStyle='#f3edfa';c.fillRect(x,460,350,120);fit(c,label,x+20,493,310,32);fit(c,val,x+20,548,310,49,'#775099','700 %px Caveat')});
  c.fillStyle='#e8dbf3';c.fillRect(65,625,1110,62);fit(c,'Activity',82,655,500,33);fit(c,'Date',650,655,218,33);fit(c,'Result',905,655,240,33);
  const rows=report.records.slice(pg*14,pg*14+14);
  if(!rows.length)fit(c,'No recorded activities yet.',82,755,1040,40);
  rows.forEach((r,i)=>{const y=690+i*62;if(i%2===0){c.fillStyle='#f8f3fc';c.fillRect(65,y,1110,60)}fit(c,r.title,82,y+29,540,31);fit(c,r.date||'—',650,y+29,215,28);fit(c,r.score==='—'?r.status:r.score,905,y+29,245,31)});
  fit(c,report.includeFinance?'Private parent copy • Includes payment summary • No teacher notes':'Released work only • No private notes or financial information',65,1630,1100,29);
  fit(c,'With love, Ayoya ♡',65,1680,750,41,'#775099','700 %px Caveat');fit(c,(pg+1)+' / '+pages,1080,1680,100,28);
  canvases.push(canvas);
 }
 return canvases;
}
// Multipage PDF, each rendered canvas is embedded once, with a print-safe portrait A4 margin.
export async function reportPdf(canvases){
 const enc=new TextEncoder(),parts=[],offsets=[0];let len=0;
 const put=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);len+=b.length};
 const obj=(i,b)=>{offsets[i]=len;put(i+' 0 obj\n'+b+'\nendobj\n')};
 const pages=canvases.length;put('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages+' /Kids ['+canvases.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<pages;i++){const c=canvases[i],p=3+i*3,imageId=p+1,contentId=p+2;
  const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PDF image failed')),'image/jpeg',.96)),jpg=new Uint8Array(await blob.arrayBuffer());
  const aspect=Math.min(559.276/c.width,805.89/c.height),w=c.width*aspect,h=c.height*aspect;
  obj(p,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /PageImage '+imageId+' 0 R >> >> /Contents '+contentId+' 0 R >>');
  offsets[imageId]=len;put(imageId+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');put(jpg);put('\nendstream\nendobj\n');
  const stream='q '+w+' 0 0 '+h+' '+(595.276-w)/2+' '+(841.89-h)/2+' cm /PageImage Do Q\n';obj(contentId,'<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'endstream');
 }
 const start=len,sz=3+3*pages;put('xref\n0 '+sz+'\n0000000000 65535 f \n');for(let i=1;i<sz;i++)put(String(offsets[i]).padStart(10,'0')+' 00000 n \n');put('trailer\n<< /Size '+sz+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
