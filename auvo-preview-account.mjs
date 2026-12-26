// A test learner keeps the normal private student login but is never a real roster entry.
// The flag is reversible: deliberately preserve historical records rather than deleting them.
export const isPreviewStudent=st=>st?.testAccount===true;
export const realStudents=s=>(s.students??[]).filter(st=>!st.replacedBy&&!st.removedAt&&!isPreviewStudent(st));
export function setPreviewAccount(s,id,enabled){
 if(typeof enabled!=='boolean')throw Error('Choose whether this is a test account.');
 const st=(s.students??[]).find(x=>x.id===id&&!x.replacedBy);
 if(!st)throw Error('Choose an existing student account.');
 st.testAccount=enabled;
 return st;
}
export const isPreviewStudentId=(s,id)=>isPreviewStudent((s.students??[]).find(st=>st.id===id));
export const isRealStudentId=(s,id)=>realStudents(s).some(st=>st.id===id);
// Preview accounts can still see their own authorized schedule even though daily attendance
// excludes them from group operations. Never show another individual's lesson.
export function previewSessionVisible(student,sess){
 if(!isPreviewStudent(student))return false;
 if(sess.studentId)return sess.studentId===student.id;
 if(sess.scope==='individual')return Array.isArray(sess.memberIds)&&sess.memberIds.length===1&&sess.memberIds[0]===student.id;
 // Scope 'group' is explicit; legacy rows have group and member IDs, no individual target.
 return typeof sess.group==='string'&&sess.group===student.group;
}

// All real groups available to the teacher's designated preview account.
// A test-only placeholder group is not added merely because its learner exists.
export function previewGroupNames(s){
 return [...new Set([...(s.groupCatalog??[]),...realStudents(s).map(st=>st.group)].filter(g=>typeof g==='string'&&g.trim()&&!(s.removedGroups??[]).includes(g)))].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
}
// Current audienceGroups is authoritative teacher-only metadata. Legacy group targets
// identify the audience through a group label; avoid guessing any ambiguous name.
export function previewAudienceGroups(s,item){
 const groups=previewGroupNames(s),known=new Set(groups);
 if(Array.isArray(item.audienceGroups))return [...new Set(item.audienceGroups.filter(g=>known.has(g)))];
 if(!Array.isArray(item.memberIds))return known.has(item.group)?[item.group]:[];
 if(typeof item.targetLabel!=='string')return [];
 const selected=s.students.filter(st=>item.memberIds.includes(st.id)&&!st.replacedBy);
 const label=item.targetLabel;
 if(selected.length===1&&selected[0].name===label)return [];
 const matching=g=>selected.some(st=>st.group===g)&&
  (selected.filter(st=>st.group===g).length>=2||selected.some(st=>st.group===g&&st.name!==g));
 if(known.has(label)&&matching(label))return [label];
 // A combined old label may contain individual names at its end. Only unambiguous
 // leading group labels known in the selected membership are accepted.
 const parts=label.split(' + '),out=[];
 if(parts.length<=1)return out;
 for(const part of parts){
  if(!known.has(part)||!matching(part)||/^\d+ individual learners$/.test(part))break;
  if(selected.some(st=>st.name===part&&st.group!==part))break;
  out.push(part);
 }
 return out;
}
