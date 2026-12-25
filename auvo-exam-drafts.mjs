// Private teacher-only draft collection. This module does not publish any question or answer.
const PREFIX='auvo-exam-drafts-v1:';
export const DRAFT_CLOUD_CHARS=240000;
export const DRAFT_CLOUD_BYTES=850000;
export function newExamDraftId(){
 return globalThis.crypto?.randomUUID?.()??('draft-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
}
export function validExamDraftId(id){return typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)}
function validUid(uid){if(typeof uid!=='string'||!uid||uid.length>128)throw Error('Sign in to access your own drafts.');return uid}
function time(v){return Number.isSafeInteger(v)&&v>=0}
function recordCopy(record){
 if(!record||!validExamDraftId(record.id)||!time(record.modifiedAt))return null;
 if(record.deleted===true)return {id:record.id,modifiedAt:record.modifiedAt,deleted:true};
 if(!record.draft||typeof record.draft!=='object'||Array.isArray(record.draft))return null;
 if(record.ai!=null&&(typeof record.ai!=='object'||Array.isArray(record.ai)))return null;
 try{return JSON.parse(JSON.stringify(record))}catch{return null}
}
function key(uid){return PREFIX+validUid(uid)}
export function readExamDrafts(uid,storage=globalThis.localStorage){
 const k=key(uid);
 try{const raw=storage?.getItem(k);if(!raw)return [];const list=JSON.parse(raw);return Array.isArray(list)?mergeExamDrafts(list,[]):[]}
 catch{return []}
}
export function writeExamDrafts(uid,records,storage=globalThis.localStorage){
 if(!storage)throw Error('Local draft storage is unavailable.');
 const clean=mergeExamDrafts(records,[]);
 storage.setItem(key(uid),JSON.stringify(clean));
 return true;
}
// A discarded or published ID is permanently retired; this prevents an old offline
// device resurrecting it, even when that device's wall clock is ahead.
export function chooseExamDraft(a,b){
 const x=recordCopy(a),y=recordCopy(b);
 if(!x)return y;if(!y)return x;
 if(x.deleted!==y.deleted){
  if(x.deleted)return x;if(y.deleted)return y;
 }
 if(x.modifiedAt!==y.modifiedAt)return x.modifiedAt>y.modifiedAt?x:y;
 // Identical timestamps from different devices use a deterministic tie-break.
 return JSON.stringify(x)>=JSON.stringify(y)?x:y;
}
export function mergeExamDrafts(local=[],cloud=[]){
 const byId=new Map();
 for(const item of [...(Array.isArray(local)?local:[]),...(Array.isArray(cloud)?cloud:[])]){
  const clean=recordCopy(item);if(!clean)continue;
  byId.set(clean.id,chooseExamDraft(byId.get(clean.id),clean));
 }
 return [...byId.values()].sort((a,b)=>b.modifiedAt-a.modifiedAt||a.id.localeCompare(b.id));
}
export function encodeExamDraft(record){
 const r=recordCopy(record);if(!r)throw Error('Invalid private exam draft.');
 const payload=r.deleted?'':JSON.stringify(r);
 if(payload.length>DRAFT_CLOUD_CHARS||new TextEncoder().encode(payload).length>DRAFT_CLOUD_BYTES)
  throw Error('Draft is too large to sync. Keep your local copy and split this exam into smaller drafts.');
 return {payload,modifiedAt:r.modifiedAt,deleted:r.deleted===true};
}
export function decodeExamDraft(id,data){
 if(!validExamDraftId(id)||!data||!time(data.modifiedAt)||typeof data.deleted!=='boolean'||typeof data.payload!=='string')return null;
 if(data.deleted)return {id,modifiedAt:data.modifiedAt,deleted:true};
 try{const r=JSON.parse(data.payload);if(r.id!==id||r.modifiedAt!==data.modifiedAt||r.deleted===true)return null;return recordCopy(r)}catch{return null}
}
