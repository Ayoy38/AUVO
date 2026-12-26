import {validQuestion,safeQuestion,gradeAttempt} from './auvo-written.mjs?v=18';
export const money=n=>new Intl.NumberFormat('en-EG',{style:'currency',currency:'EGP'}).format(n/100);
export const uid=()=>globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
export function initialState(){
 const day=new Date().toISOString().slice(0,10);
 return {version:1,students:[{id:'trial1',name:'Demo Explorer',group:'Science Explorers',grade:'Grade 6',rate:15000},{id:'trial2',name:'Demo Scholar',group:'Science Explorers',grade:'Grade 6',rate:15000}],sessions:[{id:'session1',title:'Properties of materials',date:day,time:'16:00',duration:45,group:'Science Explorers',status:'planned'}],attendance:[],ledger:[],questions:[],assignments:[],attempts:[],materials:[],notes:'',settings:{theme:'ninja',motion:25,reflection:100,opacity:18,sound:false,layout:'Daily'},widgets:['studio','exams','homework','payments','balance','notes','actions','attendance','revenue','students','reports','progress','sessions']};
}
export function validateText(s,max=120){if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('Please check the text.');return s.trim()}
export function addStudent(state,data){let name=validateText(data.name),group=validateText(data.group),grade=validateText(data.grade); let rate=Number(data.rate);if(!Number.isInteger(rate)||rate<0||rate>10000000)throw Error('Enter a valid session rate.');let item={id:uid(),name,group,grade,rate};state.students.push(item);return item;}
export function addSession(state,data){let title=validateText(data.title),group=validateText(data.group);if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!/^\d{2}:\d{2}$/.test(data.time))throw Error('Choose date and time.');let duration=Number(data.duration);if(!Number.isInteger(duration)||duration<5||duration>360)throw Error('Choose 5–360 minutes.');const item={id:uid(),title,group,date:data.date,time:data.time,duration,status:'planned'};state.sessions.push(item);return item;}
export function recordAttendance(state,sid,studentId,status){
 if(!['present','absent','cancelled'].includes(status))throw Error('Invalid attendance.');
 const s=state.sessions.find(x=>x.id===sid), st=state.students.find(x=>x.id===studentId);if(!s||!st||s.group!==st.group)throw Error('Not in this session.');
 const old=state.attendance.find(x=>x.sessionId===sid&&x.studentId===studentId);if(old?.status===status)return false;
 const base=state.ledger.filter(x=>x.kind==='charge'&&x.sessionId===sid&&x.studentId===studentId).reduce((sum,x)=>sum+x.amount,0);
 const target=status==='present'?(old?.rate??st.rate):0;
 state.ledger.push(...(target!==base?[{id:uid(),kind:'charge',sessionId:sid,studentId,amount:target-base,at:new Date().toISOString()}]:[]));
 if(old){old.status=status}else{state.attendance.push({sessionId:sid,studentId,status,rate:st.rate})}
 return true;
}
export function payment(state,id,amount){if(!state.students.some(s=>s.id===id)||!Number.isInteger(amount)||amount<=0)throw Error('Enter a valid payment.');state.ledger.push({id:uid(),kind:'payment',studentId:id,amount,at:new Date().toISOString()});}
export function balance(state,id){return state.ledger.filter(e=>e.studentId===id).reduce((a,e)=>a+(e.kind==='payment'?-e.amount:e.amount),0)}
export function parseQuestions(raw){let sections=raw.trim().split(/\n(?=\s*\d+[.)]\s+)/);return sections.filter(s=>s.trim()).map((s,i)=>{let lines=s.trim().split('\n').map(x=>x.trim());let question=lines[0].replace(/^\d+[.)]\s*/,'');let opts=[],answer=null;for(let l of lines.slice(1)){let o=l.match(/^([A-D])[.)]\s*(.+)/i);if(o)opts.push(o[2]);let a=l.match(/^Answer\s*:\s*([A-D])\b/i);if(a)answer=a[1].toUpperCase().charCodeAt(0)-65;}return {id:uid(),text:question,options:opts,answer:answer!==null&&answer<opts.length?answer:null,verified:false,source:i+1};});}
export function publishAssignment(state,draft){const title=validateText(draft.title), group=validateText(draft.group);if(!['homework','quiz'].includes(draft.type))throw Error('Choose Homework or Quiz.');if(!draft.questions.length||draft.questions.some(q=>!validQuestion(q)))throw Error('Review every question and confirm the correct answer first.');const item={id:uid(),title,group,type:draft.type,questions:structuredClone(draft.questions),createdAt:new Date().toISOString(),published:true};state.assignments.push(item);return item}
export function studentAssignments(state,studentId){const s=state.students.find(x=>x.id===studentId);if(!s)return [];return state.assignments.filter(a=>a.published&&(Array.isArray(a.memberIds)?a.memberIds.includes(s.id):a.group===s.group)).map(a=>({id:a.id,title:a.title,type:a.type,questions:a.questions.map(safeQuestion)}));}
export function submit(state,studentId,assignmentId,answers){const shown=studentAssignments(state,studentId).find(a=>a.id===assignmentId);if(!shown)throw Error('Assignment unavailable.');let existing=state.attempts.find(a=>a.studentId===studentId&&a.assignmentId===assignmentId);if(existing)return existing;const original=state.assignments.find(a=>a.id===assignmentId);const rec={...gradeAttempt(original,studentId,answers),id:uid(),at:new Date().toISOString()};state.attempts.push(rec);return rec;}
