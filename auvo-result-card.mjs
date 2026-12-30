import {isPreviewStudentId} from './auvo-preview-account.mjs?v=31';
import {needsWrittenReview} from './auvo-written.mjs?v=31';

export const scoredResult=r=>!!r&&r.noScore!==true&&typeof r.score==='number'&&typeof r.max==='number'&&Number.isFinite(r.score)&&Number.isFinite(r.max)&&r.max>0&&r.score>=0&&r.score<=r.max;
export function gradeCardTheme(score,max){
 const ratio=score/max;
 if(score===max)return {label:'Perfect score!',message:'You did it! Keep shining and inspiring others.',accent:'#977020',dark:'#654716',pale:'#fff0bf',light:'#fff8e7',symbol:'crown'};
 if(ratio>=.90)return {label:'Outstanding work!',message:'Your hard work is shining through. So proud of you!',accent:'#8053ba',dark:'#4b317d',pale:'#e8d8ff',light:'#faf3ff',symbol:'star'};
 if(ratio>=.75)return {label:'Great progress!',message:'You are growing with every challenge. Keep up your wonderful effort!',accent:'#2e887c',dark:'#235d55',pale:'#d5f1e7',light:'#f0fcf6',symbol:'spark'};
 if(ratio>=.60)return {label:'Keep growing!',message:'You are on your way! Let’s review together and take the next step.',accent:'#407bb1',dark:'#27547f',pale:'#dceeff',light:'#f1f8ff',symbol:'sun'};
 return {label:'Every step counts!',message:'One result does not define you. We will practise together and try again. I believe in you!',accent:'#b45b79',dark:'#813c53',pale:'#ffe3eb',light:'#fff5f8',symbol:'heart'};
}
export function gradeCardData(state,assignmentId,studentId,{releasedOnly=false}={}){
 const a=state.assignments.find(x=>x.id===assignmentId),st=state.students.find(x=>x.id===studentId&&!x.replacedBy);
 if(!a||a.cancelled||a.termArchiveId||!st||isPreviewStudentId(state,studentId))throw Error('Result unavailable.');
 let r, released=false;
 if(a.mode==='book'){
  const rec=a.reviews?.[studentId];
  r=releasedOnly?rec?.released:rec?.draft??rec?.released;
  released=!!r&&JSON.stringify(r)===JSON.stringify(rec?.released);
  if(['missing','not-recorded'].includes(r?.status))throw Error('Record a corrected score first.');
 }else{
  r=state.attempts.find(t=>t.assignmentId===assignmentId&&t.studentId===studentId&&!t.termArchiveId);
  if(needsWrittenReview(r))throw Error('Approve the written answers before creating a result card.');
  released=!!r?.published;
 }
 if(!scoredResult(r)||releasedOnly&&!released)throw Error('Record a corrected score first.');
 const theme=gradeCardTheme(r.score,r.max);
 return {name:st.name,title:a.title,kind:a.type==='homework'?'HOMEWORK RESULT':'ASSESSMENT RESULT',date:a.examDate||a.dueDate||a.createdAt?.slice(0,10)||'',score:r.score,max:r.max,percentage:r.score===r.max?100:Math.min(99.9,Math.round(r.score/r.max*1000)/10),released,theme};
}
export const gradeCardAvailable=(s,a,id,options)=>{try{gradeCardData(s,a,id,options);return true}catch{return false}};
export function gradeCardName(data){return 'AUVO_Result_'+String(data.name??'Student').replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,70);}
const num=v=>String(Number(v.toFixed(4)));
export async function resultCardCanvas(data,customMessage=data.theme.message){
 const cv=document.createElement('canvas');cv.width=1080;cv.height=1350;
 const c=cv.getContext('2d'), W=cv.width,H=cv.height, t=data.theme;
 try{await document.fonts.load('400 40px "Patrick Hand"')}catch{}
 const round=(x,y,w,h,r,fill,stroke='',sw=2)=>{
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}
 };
 function font(size,bold=false){return (bold?'700 ':'400 ')+size+'px "Patrick Hand", Arial, sans-serif';}
 function fit(v,x,y,w,size,color='#39265b',bold=false,min=24){
  c.font=font(size,bold);v=String(v??'');while(c.measureText(v).width>w&&size>min)c.font=font(--size,bold);
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(v,x,y,w);
 }
 function wrap(v,x,y,w,size,color,maxLines=4){
  const words=String(v??'').trim().split(/\s+/u);let lines=[];
  while(size>=17){
   c.font=font(size);lines=[];let line='';
   for(const word of words){const next=line?line+' '+word:word;if(line&&c.measureText(next).width>w){lines.push(line);line=word}else line=next;}
   if(line)lines.push(line);if(lines.length<=maxLines&&lines.every(l=>c.measureText(l).width<=w))break;
   size--;
  }
  const shown=lines.slice(0,maxLines);
  if(lines.length>maxLines)shown[shown.length-1]+='…';
  const height=size*1.25;shown.forEach((line,i)=>fit(line,x,y+(i-(shown.length-1)/2)*height,w,size,color,false,17));
 }
 function star(x,y,r,fill,points=4){
  c.beginPath();for(let i=0;i<points*2;i++){let a=i*Math.PI/points-Math.PI/2,rad=i%2?r*.34:r;c[i?'lineTo':'moveTo'](x+Math.cos(a)*rad,y+Math.sin(a)*rad)}c.closePath();c.fillStyle=fill;c.fill();
 }
 function emblem(x,y,s){
  if(t.symbol==='heart'){
   c.beginPath();c.moveTo(x,y+s*.7);c.bezierCurveTo(x-s*1.3,y-s*.16,x-s*.5,y-s*1.02,x,y-s*.42);c.bezierCurveTo(x+s*.5,y-s*1.02,x+s*1.3,y-s*.16,x,y+s*.7);c.fillStyle=t.accent;c.fill();
  }else if(t.symbol==='crown'){
   c.beginPath();c.moveTo(x-s,y-s*.3);c.lineTo(x-s*.52,y+s*.48);c.lineTo(x+s*.52,y+s*.48);c.lineTo(x+s,y-s*.3);c.lineTo(x+s*.32,y+s*.02);c.lineTo(x,y-s*.7);c.lineTo(x-s*.32,y+s*.02);c.closePath();c.fillStyle=t.accent;c.fill();
   round(x-s*.54,y+s*.52,s*1.08,s*.12,6,t.dark);
   for(const [dx,dy] of [[-1,-.3],[0,-.7],[1,-.3]]){c.beginPath();c.arc(x+s*dx,y+s*dy,s*.09,0,Math.PI*2);c.fill()}
  }else star(x,y,s,t.accent,t.symbol==='star'?5:t.symbol==='sun'?8:4);
 }
 const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#fffdfa');bg.addColorStop(.5,t.light);bg.addColorStop(1,t.pale);
 c.fillStyle=bg;c.fillRect(0,0,W,H);
 c.strokeStyle='#d9c190';c.lineWidth=3;c.beginPath();c.roundRect(34,34,W-68,H-68,64);c.stroke();
 round(62,62,W-124,H-124,52,'rgba(255,255,255,.65)','#ffffff',4);
 [[105,195,20],[965,205,22],[150,395,14],[930,360,15],[112,1010,14],[950,1080,16],[140,1220,13],[930,1210,17]].forEach(([x,y,s])=>star(x,y,s,t.accent));
 // Use the original AUVO logo; no student photo or identifying records other than the name.
 const logo=new Image();await new Promise(resolve=>{logo.onload=resolve;logo.onerror=resolve;logo.src='auvo-logo-ui.webp';});
 if(logo.naturalWidth){const scale=Math.min(400/logo.naturalWidth,150/logo.naturalHeight);c.drawImage(logo,540-logo.naturalWidth*scale/2,94,logo.naturalWidth*scale,logo.naturalHeight*scale)}
 else fit('AUVO by Ayoya',540,153,780,65,t.dark,true);
 fit(data.kind,540,280,850,30,t.dark,true);
 fit(data.name,540,350,860,86,'#39265b',true,28);
 wrap(data.title,540,427,820,37,'#635479',2);
 if(data.date)fit(data.date,540,487,800,30,'#77678b');
 round(132,528,816,402,52,'rgba(255,255,255,.92)',t.pale,5);
 c.fillStyle=t.pale;c.beginPath();c.arc(540,615,58,0,2*Math.PI);c.fill();emblem(540,615,34);
 fit(t.label,540,699,720,52,t.dark,true);
 fit(num(data.score)+' / '+num(data.max),540,799,728,116,'#39265b',true,42);
 fit(num(data.percentage)+'%',540,880,700,45,t.dark,true);
 round(230,949,620,14,7,t.pale);
 if(data.score>0)round(230,949,Math.max(9,620*data.score/data.max),14,7,t.accent);
 wrap(String(customMessage??t.message).slice(0,220),540,1067,770,42,t.dark,4);
 c.strokeStyle='#ddc99e';c.lineWidth=2;c.beginPath();c.moveTo(240,1184);c.lineTo(840,1184);c.stroke();
 fit('With love, Miss Ayoya',540,1234,760,43,'#71578f',true);
 return cv;
}
