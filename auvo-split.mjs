// Splits the teacher workspace into many small documents so that a save only
// sends the pieces that changed. Array order is always preserved.
export const PART_TARGET=40000;   // start a new piece for new records after this size
export const PART_HARD=120000;    // never let a piece grow past this
const bytes=t=>new TextEncoder().encode(t).length;
const itemKey=x=>x&&typeof x==='object'?(x.id??(x.sessionId!=null&&x.studentId!=null?x.sessionId+'|'+x.studentId:JSON.stringify(x))):JSON.stringify(x);
export function newPartId(){return 'part_'+Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>b.toString(16).padStart(2,'0')).join('');}
// previous: the layout returned by the last split or join.
export function splitState(state,previous=[]){
 const header={},keys=[],layout=[];
 for(const [key,value] of Object.entries(state)){
  if(!Array.isArray(value)){header[key]=value;continue;}
  keys.push(key);
  const old=previous.filter(p=>p.key===key),position=new Map();
  old.forEach((p,i)=>p.itemKeys.forEach(k=>position.set(k,i)));
  let group=null,reached=-1;
  const open=id=>{group={key,id:id??newPartId(),rows:[],itemKeys:[],size:2};layout.push(group);};
  for(const item of value){
   const text=JSON.stringify(item??null),size=bytes(text)+1,k=itemKey(item),at=position.get(k);
   if(at!==undefined&&at>reached){reached=at;open(old[at].id);}
   else if(!group)open();
   else if(group.rows.length&&(group.size+size>PART_HARD||at!==reached&&group.size+size>PART_TARGET))open();
   group.rows.push(text);group.itemKeys.push(k);group.size+=size;
  }
 }
 for(const g of layout){g.data='['+g.rows.join(',')+']';delete g.rows;delete g.size;}
 return {header:JSON.stringify({keys,values:header}),layout};
}
export function joinState(headerText,list,dataById){
 const {keys,values}=JSON.parse(headerText),state={...values},layout=[];
 for(const key of keys)state[key]=[];
 for(const {key,id} of list){
  const data=dataById.get(id);
  if(data===undefined||!Array.isArray(state[key]))throw Error('Part of your saved data is missing. Refresh and try again.');
  const rows=JSON.parse(data);state[key].push(...rows);
  layout.push({key,id,data,itemKeys:rows.map(itemKey)});
 }
 return {state,layout};
}
