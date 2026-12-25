import {cairoDate} from './auvo-daily.mjs?v=14';
export function birthdayValue(value){
 if(typeof value!=='string'||!/^\d{2}-\d{2}$/.test(value))return '';
 const [m,d]=value.split('-').map(Number),dt=new Date(Date.UTC(2000,m-1,d));
 return dt.getUTCMonth()===m-1&&dt.getUTCDate()===d?value:'';
}
export function setBirthday(s,id,month,day){
 const st=s.students.find(x=>x.id===id&&!x.replacedBy);
 if(!st)throw Error('Student not found.');
 if(!month&&!day){delete st.birthday;return;}
 const b=birthdayValue(String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0'));
 if(!b)throw Error('Choose a valid month and day, or leave both empty to remove the birthday.');
 st.birthday=b;
}
export function upcomingBirthdays(students,today=cairoDate(),days=7){
 const [y,m,d]=today.split('-').map(Number),start=Date.UTC(y,m-1,d);
 return students.filter(st=>st.active!==false&&!st.replacedBy&&birthdayValue(st.birthday)).flatMap(st=>{
  for(let offset=0;offset<=days;offset++){
   const date=new Date(start+offset*86400000).toISOString().slice(0,10);
   if(date.slice(5)===st.birthday)return [{id:st.id,name:st.name,days:offset,date}];
  }
  return [];
 }).sort((a,b)=>a.days-b.days||a.name.localeCompare(b.name));
}
export function birthdayKey(student,today=cairoDate()){
 return student?.id&&birthdayValue(student.birthday)===today.slice(5)?'AUVO:birthday:'+student.id+':'+today.slice(0,4):'';
}
