import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
import {cairoDate} from './auvo-daily.mjs?v=24';
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const student=(s,id)=>{const st=s.students.find(x=>x.id===id&&!x.replacedBy);if(!st||isPreviewStudent(st))throw Error('Choose a real student.');return st};
function earliestRecorded(s,id){
 const dates=new Map(s.sessions.filter(x=>x.status!=='cancelled').map(x=>[x.id,x.date]));
 return s.attendance.filter(a=>a.studentId===id&&a.status==='present').map(a=>dates.get(a.sessionId)).filter(validDate).sort()[0]??'';
}
export function startDateValue(value,today=cairoDate()){
 value=String(value??'').trim();if(!value)return '';
 if(!validDate(value)||value>today)throw Error('Choose the actual starting date, today or earlier.');return value;
}
export function historyStatus(s,id,today=cairoDate()){
 const st=student(s,id),start=validDate(st.startDate)&&st.startDate<=today?st.startDate:'',earliest=earliestRecorded(s,id),consistent=!!start&&(!earliest||start<=earliest);
 return {start,earliest,complete:consistent&&st.historySetup?.confirmed===true&&st.historySetup?.startDate===start,checkedAt:st.historySetup?.checkedAt??'',consistent};
}
export function setStudentStartDate(s,id,value,today=cairoDate()){
 const st=student(s,id),date=startDateValue(value,today),earliest=earliestRecorded(s,id);
 if(date&&earliest&&date>earliest)throw Error('Attendance is already recorded before this date ('+earliest+'). Choose the actual earlier start date.');
 if((st.startDate??'')!==date){st.startDate=date;delete st.historySetup;}
 return historyStatus(s,id,today);
}
export function confirmHistorySetup(s,id,complete,today=cairoDate()){
 const st=student(s,id),status=historyStatus(s,id,today);
 if(!complete){delete st.historySetup;return historyStatus(s,id,today);}
 if(!status.consistent)throw Error('Set a valid start date before marking the history complete.');
 // Explicit teacher verification: only she knows whether historical attendance and receipts are complete.
 // Zero receipts can be correct; this never declares a debt paid or invents attendance.
 st.historySetup={confirmed:true,startDate:status.start,checkedAt:new Date().toISOString()};
 return historyStatus(s,id,today);
}
