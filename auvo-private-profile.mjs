import {isPreviewStudent} from './auvo-preview-account.mjs?v=24';
// Personal student preferences are private to the owning student and teacher.
// They never replace the teacher's official learner identity or avatar record.
import {studentAvatars} from './auvo-student-avatar.mjs?v=24';
import {simpleFinance,paymentBlocks} from './auvo-payments-simple.mjs?v=24';
export const EMPTY_PROFILE=Object.freeze({displayName:'',avatarChoice:'',photo:''});
export const PROFILE_PHOTO_MAX=24000;
const choices=new Set(['','custom',...studentAvatars.map(([id])=>id)]);
export function validProfilePhoto(photo){
 if(typeof photo!=='string'||photo.length>PROFILE_PHOTO_MAX)return false;
 const match=photo.match(/^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);if(!match)return false;
 try{const decoded=atob(match[2]);if(match[1]==='webp')return decoded.length>=12&&decoded.slice(0,4)==='RIFF'&&decoded.slice(8,12)==='WEBP';
 return decoded.length>=6&&decoded.charCodeAt(0)===255&&decoded.charCodeAt(1)===216&&decoded.charCodeAt(2)===255&&decoded.charCodeAt(decoded.length-2)===255&&decoded.charCodeAt(decoded.length-1)===217;
 }catch{return false;}
}
export function validateProfilePreferences(raw){
 if(!raw||typeof raw.displayName!=='string'||typeof raw.avatarChoice!=='string'||typeof raw.photo!=='string')throw Error('Invalid profile details.');
 const displayName=raw.displayName.trim(),avatarChoice=raw.avatarChoice,photo=raw.photo;
 if(displayName.length>60||/[\u0000-\u001f\u007f]/.test(displayName))throw Error('Use a display name of up to 60 characters.');
 if(!choices.has(avatarChoice))throw Error('Choose a valid avatar.');
 if(avatarChoice==='custom'?!validProfilePhoto(photo):photo!=='')throw Error('Choose a valid profile photo (JPEG or WebP).');
 return {displayName,avatarChoice,photo};
}
export function safeProfilePreferences(raw){
 try{return validateProfilePreferences(raw);}catch{return {...EMPTY_PROFILE};}
}

// Only the same student's actual attended lesson dates and derived payment status.
// Explicit whitelist prevents receipt IDs/notes, student IDs, group records or teacher metadata leaking.
export function privateFinanceProjection(s,student,today){
 if(student.active===false||student.replacedBy||isPreviewStudent(student))return null;
 const f=simpleFinance(s,student.id,today);
 const blocks=paymentBlocks(s,student.id,today,f).map(b=>({
   index:b.index,target:b.target,complete:b.complete,payment:b.payment,total:b.total,paid:b.paid,remaining:b.remaining,
   rows:b.rows.map(r=>({date:r.date,time:r.time??'',units:r.units,unitIndex:r.unitIndex,payment:r.payment,charge:r.charge,allocated:r.allocated,remaining:r.remaining}))
 }));
 return {kind:'privateFinance',id:'private-finance',frequency:f.frequency,attended:f.attended,paidLessons:f.paidLessons,unpaidLessons:f.unpaidLessons,charged:f.charged,cash:f.cash,remaining:f.remaining,credit:f.credit,balance:f.balance,blocks};
}
