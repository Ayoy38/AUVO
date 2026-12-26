// Smart offline import. It never fabricates marks or answers, and all imported
// questions are deliberately unverified until the teacher reviews them.
const uid=()=>globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2);
const types=[
 ['tf',/^(?:true\s*(?:or|and|\/)\s*false|true\s*false|t\s*\/\s*f|t\s*\/\s*f questions|mark (?:each|the) statements? (?:as )?true or false|write (?:true|t) (?:or|and) (?:false|f))(?:\s+(?:questions?|statements?))?\s*(?:[.:–—-]\s*)?$/i],
 ['mcq',/^(?:(?:multiple[- ]choice|mcqs?)(?:\s+questions?)?|choose (?:the )?(?:correct|right|best) (?:answer|choice|option)(?:s)?|select (?:the )?(?:correct|right|best) (?:answer|choice|option)(?:s)?)\s*(?:[.:–—-]\s*)?$/i],
 ['Give Reason',/^(?:give (?:a )?reasons?(?: for (?:the )?following(?: statements?| sentences?| questions?)?)?|explain why)(?:\s+questions?)?\s*(?:[.:–—-]\s*)?$/i],
 ['Complete',/^(?:complete(?: (?:the )?(?:following(?: sentences?| statements?| blanks?| questions?)?|sentences?|statements?|blanks?))?|fill (?:in )?(?:the )?blanks?)(?:\s+questions?)?\s*(?:[.:–—-]\s*)?$/i],
 ['Compare',/^(?:compare(?: (?:between|(?:the )?following(?: pairs?| items?| things?| cases?)?))?|comparison)(?:\s+questions?)?\s*(?:[.:–—-]\s*)?$/i],
 ['What Happens If',/^(?:what happens?(?: if| when)?|what would happen(?: if| when)?)(?:\s+(?:questions?|in (?:the )?following(?: situations?| cases?)?))?\s*(?:[.:–—-]\s*)?$/i],
 ['Written Answer',/^(?:(?:written|essay|open[- ]ended|short[- ]answer|long[- ]answer|free[- ]response|descriptive|subjective)(?: questions?| answers?| section)?|answer (?:the )?following(?: questions?)?|scientific terms?|write (?:the )?scientific terms?|explain|define|mention|describe|list)(?:\s*[:.\-–—])?$/i]
];
const tidy=x=>x.trim().replace(/^\s*#{1,6}\s+/,'').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/__([^_]+)__/g,'$1').replace(/^[-•]\s+(?=(?:[A-Fa-f][.)]|\([A-Fa-f]\)|(?:correct |model )?answer\b))/i,'').trim();
const normalized=x=>x.trim().replace(/[.?!)]+$/,'').toLowerCase().replace(/\s+/g,' ').trim();
const isWritten=t=>!['tf','mcq',null,undefined].includes(t);
export function classifyHeader(s){let h=s.replace(/^\s*(?:section|part)\s+(?:[A-Z]|[IVX]+|\d+|one|two|three|four|five)\s*[:.\-–—]\s*/i,'').replace(/^\s*\[|\]\s*$/g,'').replace(/\s*[\[(]\s*\d+(?:\s*[x×]\s*\d+)?\s*(?:marks?|points?)\s*[\])]\s*[:.]?$/i,'').replace(/\s*[_-]+\s*/g,' ').trim();for(const [t,re] of types)if(re.test(h))return t;return null;}
function tagged(s){
 const m=s.match(/^\s*\[([^\]]+)\]\s*[:–—-]?\s*(.*)$/);
 if(m){const type=classifyHeader(m[1]);if(type)return {type,text:m[2]};}
 const colon=s.match(/^([^:–—]+)\s*[:–—]\s*(.+)$/);
 if(colon){const type=classifyHeader(colon[1]);if(type)return {type,text:colon[2]};}
 return null;
}
function labelOf(s){return s.match(/^(?:\(?([A-Fa-f])\)?\s*[.)\]:–—-]\s*|\(([A-Fa-f])\)\s+)(.*)$/);}
const ansRe=/^(?:correct\s+answer|model\s+answer|suggested\s+answer|expected\s+answer|sample\s+answer|answers?|solution)\s*(?:[:.\-–—=]\s*|\s+)(.*)$/i;
const shortAns=s=>s.match(/^(?:ans\.?|key)\s*[:.\-–—=]\s*(.*)$/i);
const inlineAnswer=/\s+(?:correct\s+answer|model\s+answer|suggested\s+answer|answer|ans\.?)\s*[:=]\s*(.+)$/i;
function questionLine(s){
 const q=s.match(/^(?:question\s*|q\s*\.?\s*)(\d+)(?:\s*[:.)\-–—]\s*|\s+)(.*)$/i);
 if(q)return {n:q[1],text:q[2].trim()};
 const n=s.match(/^\(?([0-9]+)\)?\s*[.)\]:\-–—]\s*(.+)$/);
 if(n)return {n:n[1],text:n[2].trim()};
 return null;
}
export function inferWritten(s){
 if(/^give (?:a )?reasons?\b|^explain why\b|^why\b/i.test(s))return 'Give Reason';
 if(/^compare\b/i.test(s))return 'Compare';
 if(/^what (?:would happen|happens?) (?:if|when)\b/i.test(s))return 'What Happens If';
 if(/^complete\b|^fill (?:in )?the blanks?\b|_{3,}/i.test(s))return 'Complete';
 if(/^(?:explain|define|describe|mention|list|write (?:the )?scientific term|how\b|what (?:is|are)\b)/i.test(s))return 'Written Answer';
 return null;
}
function smartAnswer(raw,opts,labels,isTF){
 const value=normalized(raw).replace(/^\(\s*([a-f])\s*\)$/,'$1');
 if(isTF){if(/^(?:true|t)(?:$|\s*[.,;:–—(])/i.test(value))return 0;if(/^(?:false|f)(?:$|\s*[.,;:–—(])/i.test(value))return 1;}
 const letter=value.match(/^([a-f])(?:\s*[:.)\-–—]\s*.*)?$/);
 if(letter){const n=labels.indexOf(letter[1].toUpperCase());if(n>=0)return n;}
 const exact=opts.findIndex(o=>normalized(o)===value);return exact>=0?exact:null;
}
function splitChoiceLine(line){
 // Break only when explicit, punctuated letter labels are present in order.
 const re=/(^|\s+)(?:\(([A-F])\)|([A-F])[.)\]:])\s+/g;
 const matches=[...line.matchAll(re)];
 if(!matches.length)return null;
 const choices=matches.map((m,i)=>({label:m[2]??m[3],text:line.slice(m.index+m[0].length,matches[i+1]?.index??line.length).trim()}));
 if(matches.length>1&&choices.some((x,i)=>i&&x.label<=choices[i-1].label))return null;
 return {prefix:line.slice(0,matches[0].index).trim(),choices};
}
export function parseMixedQuestions(raw){
 if(typeof raw!=='string'||!raw.trim())return [];
 if(raw.length>100000)throw Error('Question text is too large. Import up to 100,000 characters at a time.');
 const questions=[];
 let section=null,cur=null,pendingHeader='',unresolved=[];
 const start=(text,type=section)=>({type,text:[text],options:[],labels:[],answer:[],warnings:[],answerMode:false,marks:null});
 const flush=()=>{
  if(!cur)return;
  const q=cur;cur=null;
  const text=q.text.filter(Boolean).join('\n').trim(),answer=q.answer.join('\n').trim();
  if(!text){
   if(answer)unresolved.push('Unattached answer: '+answer);
   if(q.options.length)unresolved.push('Unattached choices: '+q.options.join('; '));
   return;
  }
  let type=q.type;
  if(!type){const inferred=inferWritten(text);if(q.options.length)type='mcq';else if(['true','false'].includes(normalized(answer)))type='tf';else if(inferred)type=inferred;else if(answer&&!/^[a-f](?:[.)]|$)/i.test(answer))type='Written Answer';}
  if(type==='Written Answer')type=inferWritten(text)??type;
  // An inherited section can be stale when ChatGPT switches format mid-list.
  // Never turn a question with actual choices into written, or change an explicit MCQ/TF tag.
  if(type==='mcq'&&!q.explicit&&!q.options.length&&inferWritten(text)&&!['true','false'].includes(normalized(answer)))type=inferWritten(text);
  const warnings=[...q.warnings];
  if(unresolved.length){warnings.unshift(...unresolved);unresolved=[];}
  let out={id:uid(),text,options:[],answer:null,verified:false,...(q.marks!=null?{marks:q.marks}:{})};
  if(isWritten(type)){
   out={...out,kind:'written',format:type,marks:q.marks??1,modelAnswer:answer};
   if(!answer)warnings.push('Missing model answer.');
   if(q.options.length){warnings.push('Extra choice lines were retained in the question.');out.text+='\n'+q.options.map((x,i)=>q.labels[i]+') '+x).join('\n');}
  }else{
   let opts=q.options.slice(),labels=q.labels.slice();
   if(type==='tf'){
    // Canonical order; existing explicitly labeled reversed choices still work.
    if(opts.length&&!(opts.length===2&&opts.map(normalized).every(x=>x==='true'||x==='false')&&new Set(opts.map(normalized)).size===2)){
      warnings.push('Unexpected True/False choices retained in question for review.');out.text+='\n'+opts.map((x,i)=>labels[i]+') '+x).join('\n');
    }
    const mapped=opts.length===2&&new Set(opts.map(normalized)).size===2&&opts.every(x=>['true','false'].includes(normalized(x)))?smartAnswer(answer,opts,labels,false):null;
    opts=['True','False'];labels=['A','B'];
    if(mapped!==null&&/^[a-f](?:\s*[.)\-:]|$)/i.test(answer))out.answer=normalized(q.options[mapped])==='true'?0:1;
   }
   out.options=opts;
   if(out.answer===null&&answer)out.answer=smartAnswer(answer,opts,labels,type==='tf');
   if(!type){warnings.push('Question type unclear; choose a format and add choices or model answer.');}
   if(type!=='tf'&&opts.length<2)warnings.push('Fewer than two choices; review the question format/options.');
   if(out.answer===null){warnings.push(answer?'Answer could not be matched: '+answer:'Missing correct answer.');}
   if(opts.length>6)warnings.push('More than six choices; review before publishing.');
  }
  if(warnings.length)out.importWarning=warnings.join(' ');
  questions.push(out);
 };
 const addOption=(label,text)=>{
  if(!cur){unresolved.push(label+') '+text);return;}
  if(cur.labels.includes(label)){cur.warnings.push('Repeated choice label '+label+'; wording retained.');const at=cur.labels.lastIndexOf(label);cur.options[at]+='\n'+text;}
  else{cur.labels.push(label);cur.options.push(text);}
  cur.answerMode=false;
 };
 for(const rawLine of raw.replace(/\r\n?/g,'\n').split('\n')){
  let line=tidy(rawLine).replace(/^([٠-٩]+)(?=[.)\]:\-–—])/,m=>m.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))).replace(/^[-•]\s+(?=(?:\d+[.)]|\[|(?:give|compare|complete|what|why|explain|define|describe)\b))/i,'');if(!line||/^[-*_]{3,}$/.test(line))continue;
  // Remove simple markdown around a structural label, not formatting within content.
  line=line.replace(/^\*\*([^*]+)\*\*\s*:?\s*/, '$1 ');
  const mark=line.match(/^(?:marks?|points?)\s*[:=]\s*(\d+)\s*$/i);if(mark&&cur){const n=Number(mark[1]);if(n>=1&&n<=10)cur.marks=n;else cur.warnings.push('Marks must be 1–10.');continue;}
  const qline=questionLine(line);let content=qline?qline.text:line;
  const head=classifyHeader(content);
  if(head){flush();if(pendingHeader)unresolved.push('Section without questions: '+pendingHeader);section=head;pendingHeader=content;continue;}
  const tag=tagged(content);
  if(tag&&tag.text){flush();cur=start(tag.text,tag.type);cur.explicit=true;pendingHeader='';}
  else if(qline){flush();cur=start(content,section);pendingHeader='';}
  else{
   const ans=line.match(ansRe)||shortAns(line);
   if(ans){if(!cur){unresolved.push(line);continue;}cur.answer.push(ans[1]);cur.answerMode=true;continue;}
   // Explicit choice lines; plain option continuations are attached later.
   const inlineAns=line.match(inlineAnswer);const choiceSource=inlineAns?line.slice(0,inlineAns.index).trim():line;const choiceLine=splitChoiceLine(choiceSource);
   if(choiceLine&&!(cur?.answerMode&&(isWritten(cur.type)||inferWritten(cur.text.join(' '))))&&(!choiceLine.prefix||cur&&!cur.answerMode)){
    if(choiceLine.prefix){if(!cur)cur=start(choiceLine.prefix,section);else cur.text.push(choiceLine.prefix);}
    for(const ch of choiceLine.choices)addOption(ch.label,ch.text);
    if(cur&&inlineAns){cur.answer.push(inlineAns[1]);cur.answerMode=true;}
    continue;
   }
   const choice=labelOf(choiceSource);
   if(choice&&(!cur?.answerMode||!(isWritten(cur.type)||inferWritten(cur.text.join(' '))))){addOption((choice[1]??choice[2]).toUpperCase(),choice[3].trim());if(cur&&inlineAns){cur.answer.push(inlineAns[1]);cur.answerMode=true;}continue;}
   if(!cur){cur=start(line,section);pendingHeader='';}
   else if(cur.answerMode){
    // In a typed section, consecutive unnumbered exam items often follow their answers.
    // Only split a clearly recognizable question; preserve everything else as model answer.
    if(cur.answer.some(Boolean)&&((cur.type==='tf'&&smartAnswer(cur.answer.join(' '),['True','False'],['A','B'],true)!==null)||(cur.type==='mcq'&&smartAnswer(cur.answer.join(' '),cur.options,cur.labels,false)!==null)||/[?]$/.test(line)||inferWritten(line))){flush();cur=start(line,section);}
    else cur.answer.push(line);
   }
   else if(cur.options.length)cur.options[cur.options.length-1]+='\n'+line;
   else cur.text.push(line);
  }
  // A numbered or tagged item may contain inline choices/answer.
  if(cur&&!cur.answerMode&&cur.text.length){
   let tail=cur.text[cur.text.length-1],m=tail.match(inlineAnswer);
   if(m){cur.answer.push(m[1]);tail=tail.slice(0,m.index).trim();cur.answerMode=true;}
   const inline=splitChoiceLine(tail);
   if(inline&&inline.prefix&&inline.choices.length>=2){cur.text[cur.text.length-1]=inline.prefix;for(const ch of inline.choices)addOption(ch.label,ch.text);}
   else cur.text[cur.text.length-1]=tail;
   if(m)cur.answerMode=true;
  }
 }
 flush();
 if(pendingHeader)unresolved.push('Section without questions: '+pendingHeader);
 if(unresolved.length){if(questions.length){const q=questions.at(-1);q.importWarning=[q.importWarning,...unresolved].filter(Boolean).join(' ');}else questions.push({id:uid(),text:unresolved.join('\n'),options:[],answer:null,verified:false,importWarning:'Unrecognized question text; review manually.'});}
 if(questions.length>100)throw Error('More than 100 questions found. Import a smaller section.');
 return questions;
}
