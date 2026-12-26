// Written questions use a conservative local similarity suggestion, not autonomous grading.
export const writtenTypes=['Complete','Compare','What Happens If','Give Reason','Written Answer'];
export const isWritten=q=>q?.kind==='written';
export const maxMarks=q=>q.marks==null||q.marks===''?1:Number(q.marks);
export function validatedTotalMarks(v){
 if(v==null||v==='')return null;
 if(typeof v!=='number'&&typeof v!=='string'||typeof v==='string'&&!v.trim())throw Error('Enter a valid exam total.');
 const n=Number(v);
 if(!Number.isFinite(n)||n<.01||n>1000||Math.abs(n*100-Math.round(n*100))>1e-7)throw Error('Exam total must be 0.01–1000 marks (up to two decimal places).');
 return n;
}
const scaleGrade=(a,rawScore,rawMax)=>{
 const max=validatedTotalMarks(a.totalMarks)??rawMax;
 return {rawScore,rawMax,score:Math.round(rawScore/rawMax*max*100)/100,max};
};
export const answerLimit=1200;
export function alternatives(q){return String(q.modelAnswer??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);}
export function validQuestion(q){
 if(!q?.verified||typeof q.text!=='string'||!q.text.trim()||q.text.length>1000)return false;
 if(isWritten(q))return writtenTypes.includes(q.format)&&Number.isInteger(Number(q.marks))&&Number(q.marks)>=1&&Number(q.marks)<=10&&typeof q.modelAnswer==='string'&&q.modelAnswer.length<=3000&&alternatives(q).length>=1&&alternatives(q).length<=10;
 return Number.isInteger(maxMarks(q))&&maxMarks(q)>=1&&maxMarks(q)<=10&&Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=6&&q.options.every(o=>typeof o==='string'&&o.trim()&&o.length<=500)&&Number.isInteger(q.answer)&&q.answer>=0&&q.answer<q.options.length;
}
export function safeQuestion(q){return isWritten(q)?{id:q.id,text:q.text,kind:'written',format:q.format,marks:maxMarks(q),options:[]}:{id:q.id,text:q.text,options:q.options.slice(),...(q.marks!=null&&q.marks!==''?{marks:maxMarks(q)}:{})};}
export function validAnswer(q,v){return isWritten(q)?typeof v==='string'&&v.length<=answerLimit:Number.isInteger(v)&&v>=0&&v<q.options?.length;}
export function validateAnswers(questions,answers,partial=false){
 if(!answers||typeof answers!=='object'||Array.isArray(answers)||Object.keys(answers).some(id=>!questions.some(q=>q.id===id&&validAnswer(q,answers[id])))||(!partial&&questions.some(q=>!Object.hasOwn(answers,q.id)||!validAnswer(q,answers[q.id])||isWritten(q)&&!answers[q.id].trim())))throw Error(partial?'Invalid saved answers.':'Answer each question with a valid response.');
}
function normalize(x){return String(x??'').normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0670]/g,'').replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}'%+−-]+/gu,' ').trim().replace(/\s+/g,' ');}
function distance(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n.push(Math.min(n[j-1]+1,p[j]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)));p=n;}return p[b.length];}
const negation=x=>x.match(/\b(?:not|no|never|without|can't|cannot|doesn't|don't|isn't|won't|neither|nor|non)\b|(?:^|\s)(?:لا|ليس|لم|لن|غير|بدون|مش)(?=\s|$)/g)?.sort().join(' ')??'';
const numbers=x=>(x.match(/[+−-]?\p{N}+(?:[.,]\p{N}+)?%?/gu)??[]).join('|');
export function suggestWritten(q,answer){
 const raw=String(answer??'').trim(),a=normalize(raw),max=maxMarks(q);
 if(!a)return {marks:0,reason:'No answer'};
 // Preserve numeric and negation differences; near matches are only hints for teacher.
 for(const model of alternatives(q)){const b=normalize(model);if(!b||negation(a)!==negation(b)||numbers(raw)!==numbers(model))continue;
  if(a===b)return {marks:max,reason:'Exact normalized match'};
  if(a.length>=10&&b.length>=10&&Math.abs(a.length-b.length)<=Math.ceil(b.length*.1)&&distance(a,b)<=Math.max(1,Math.floor(Math.max(a.length,b.length)*.1)))return {marks:max,reason:'Very close wording — check meaning'};
  const aw=a.split(' '),bw=b.split(' '),unused=[...bw];let shared=0;for(const token of aw){const i=unused.indexOf(token);if(i!==-1){shared++;unused.splice(i,1);}}
  if(Math.min(aw.length,bw.length)>=6&&2*shared/(aw.length+bw.length)>=.9)return {marks:max,reason:'High word overlap — check meaning and order'};
 }
 return {marks:0,reason:'Different wording — review meaning / partial credit'};
}
export function gradeAttempt(a,studentId,answers,partial=false){
 validateAnswers(a.questions,answers,partial);
 const objective=a.questions.filter(q=>!isWritten(q)&&answers[q.id]===q.answer).reduce((n,q)=>n+maxMarks(q),0);
 const written=a.questions.filter(isWritten).map(q=>({id:q.id,...suggestWritten(q,answers[q.id]),max:maxMarks(q)}));
 return {id:studentId+'_'+a.id,studentId,assignmentId:a.id,answers:{...answers},...scaleGrade(a,objective+written.reduce((n,r)=>n+r.marks,0),a.questions.reduce((n,q)=>n+maxMarks(q),0)),published:false,...(written.length?{writtenGrades:written,writtenReviewed:false}:{}),...(partial?{timed:true}:{})};
}
export const needsWrittenReview=t=>Array.isArray(t?.writtenGrades)&&t.writtenGrades.length>0&&!t.writtenReviewed;
export function assertRelease(t){if(needsWrittenReview(t))throw Error('Review and approve every written answer before releasing the result.');}
export function reviewWritten(s,id,grades,release=false){
 const t=s.attempts.find(x=>x.id===id),a=s.assignments.find(x=>x.id===t?.assignmentId);
 if(!t||!a||t.published||!a.questions.some(isWritten))throw Error('Written review unavailable.');
 const rows=a.questions.filter(isWritten).map(q=>{const input=grades[q.id],marks=Number(input),max=maxMarks(q);if(input==null||String(input).trim()===''||!Number.isFinite(marks)||marks<0||marks>max||!Number.isInteger(marks*2))throw Error('Enter marks for every written answer (whole or half marks).');return {id:q.id,marks,max,reason:'Teacher approved'};});
 t.writtenGrades=rows;t.writtenReviewed=true;Object.assign(t,scaleGrade(a,a.questions.filter(q=>!isWritten(q)&&t.answers[q.id]===q.answer).reduce((n,q)=>n+maxMarks(q),0)+rows.reduce((n,r)=>n+r.marks,0),a.questions.reduce((n,q)=>n+maxMarks(q),0)));
 if(release)t.published=true;return t;
}
