// Server-backed fixed-window exam metadata. Cairo wall-time conversion rejects ambiguous DST times.
const cairo=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function cairoMillis(date,time){
 const target=date+' '+time;
 const guess=Date.parse(date+'T'+time+':00Z');
 if(!Number.isFinite(guess))throw Error('Choose a valid exam date and time.');
 const valid=[];
 for(let h=-14;h<=14;h++){
  let ms=guess+h*3600000;
  const p=Object.fromEntries(cairo.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
  if(p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute===target)valid.push(ms);
 }
 if(valid.length!==1)throw Error('That Cairo time is invalid or ambiguous. Choose another time.');
 return valid[0];
}
export function timedWindow(d){
 if(!d.examDate||!d.examTime)throw Error('Automatic exams need a date and time.');
 const minutes=Number(d.durationMinutes??30);
 if(!Number.isInteger(minutes)||minutes<1||minutes>180)throw Error('Duration must be 1–180 minutes.');
 const startMs=cairoMillis(d.examDate,d.examTime);
 return {timed:true,startMs,endMs:startMs+minutes*60000,durationMinutes:minutes};
}
export function timedExamDoc(a){
 return {openMs:a.startMs,closeMs:a.endMs,questions:a.questions.map(q=>({id:q.id,text:q.text,options:q.options.slice()})),questionIds:a.questions.map(q=>q.id)};
}
export function timedStatus(a,now){return now<a.startMs?'upcoming':now>=a.endMs?'closed':'open'}
export function gradeTimed(a,studentId,answers){
 if(!answers||typeof answers!=='object'||Array.isArray(answers))throw Error('Invalid saved answers.');
 for(const [id,v] of Object.entries(answers)){
  const q=a.questions.find(q=>q.id===id);
  if(!q||!Number.isInteger(v)||v<0||v>=q.options.length)throw Error('Invalid saved answer.');
 }
 return {id:studentId+'_'+a.id,studentId,assignmentId:a.id,answers:{...answers},score:a.questions.filter(q=>answers[q.id]===q.answer).length,max:a.questions.length,published:false,timed:true};
}
export function changeTimedWindow(state,id,action,now,minutes=0){
 const a=state.assignments.find(x=>x.id===id&&x.timed&&x.published&&!x.cancelled);
 if(!a||!Number.isSafeInteger(now))throw Error('Exam or verified time unavailable.');
 if(now>=a.endMs)throw Error('The exam has ended. Do not reopen a collected exam; make a new exam instead.');
 if(action==='open'){
  if(now>=a.startMs)throw Error('This exam is already open.');
  const duration=a.endMs-a.startMs;
  a.startMs=now;a.endMs=now+duration;
  const p=Object.fromEntries(cairo.formatToParts(new Date(now)).map(x=>[x.type,x.value]));
  a.examDate=p.year+'-'+p.month+'-'+p.day;a.examTime=p.hour+':'+p.minute;
 }else if(action==='extend'){
  if(now<a.startMs)throw Error('Open the exam before extending it.');
  minutes=Number(minutes);
  if(!Number.isInteger(minutes)||minutes<1||minutes>180||(a.endMs-a.startMs+minutes*60000)>10800000)throw Error('Choose a whole number of minutes; total duration cannot exceed 180 minutes.');
  a.endMs+=minutes*60000;a.durationMinutes=(a.endMs-a.startMs)/60000;
 }else throw Error('Invalid exam action.');
 return a;
}
