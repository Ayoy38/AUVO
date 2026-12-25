import {validAnswer} from './auvo-written.mjs?v=16';
// Private browser recovery, scoped to the authenticated learner and assignment.
// Only student responses are stored; never model answers, keys, names or credentials.
const prefix='auvo-answer-draft-v1:';
const key=(uid,id)=>prefix+encodeURIComponent(uid)+':'+encodeURIComponent(id);
export function validAnswers(questions,values){
 const out=Object.create(null);
 for(const q of questions)if(Object.hasOwn(values??{},q.id)&&validAnswer(q,values[q.id]))out[q.id]=values[q.id];
 return {...out};
}
export function readDraft(uid,id,questions,storage=globalThis.localStorage){
 try{return validAnswers(questions,JSON.parse(storage.getItem(key(uid,id)))??{})}catch{return {}}
}
export function writeDraft(uid,id,values,storage=globalThis.localStorage){
 try{storage.setItem(key(uid,id),JSON.stringify(values));return true}catch{return false}
}
export function clearDraft(uid,id,storage=globalThis.localStorage){
 try{storage.removeItem(key(uid,id))}catch{}
}
export function clearLearnerDrafts(uid,storage=globalThis.localStorage){
 try{let p=prefix+encodeURIComponent(uid)+':';for(let i=storage.length-1;i>=0;i--){let k=storage.key(i);if(k.startsWith(p))storage.removeItem(k)}}catch{}
}
