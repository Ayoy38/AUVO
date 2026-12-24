// Vacation is a date-range overlay; it never mutates lessons, attendance or fees.
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const shift=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const localToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const vacationPeriods=s=>(s.vacationPeriods??[]).filter(p=>validDate(p.start)&&validDate(p.end)&&p.end>=p.start);
export function onVacation(s,date=localToday()){return vacationPeriods(s).some(p=>p.start<=date&&date<=p.end);}
export function vacationPaused(s,session){
 return !!session&&session.status!=='cancelled'&&onVacation(s,session.date)&&!session.lessonSummary&&!session.lessonPrivate&&!session.nextLesson&&!Object.keys(session.evaluations??{}).length&&!(s.attendance??[]).some(a=>a.sessionId===session.id)&&!(s.ledger??[]).some(a=>a.sessionId===session.id);
}
export function startVacation(s,start,today=localToday()){
 if(!validDate(start)||start<today)throw Error('Choose today or a future start date.');
 const end=shift(start,6),periods=vacationPeriods(s);
 if(periods.some(p=>p.start<=end&&start<=p.end))throw Error('A vacation already overlaps those dates.');
 s.vacationPeriods=[...periods,{start,end}].sort((a,b)=>a.start.localeCompare(b.start));return {start,end};
}
export function endVacation(s,start,today=localToday()){
 const p=vacationPeriods(s).find(x=>x.start===start);if(!p||today>p.end)throw Error('This vacation is over.');
 s.vacationPeriods=vacationPeriods(s).flatMap(x=>x.start!==start?[x]:today<=x.start?[]:[{start:x.start,end:shift(today,-1)}]);
}
