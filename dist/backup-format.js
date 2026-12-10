export const backupFormat = 'tanda-1';
export const chunkBytes = 4 * 1024 * 1024;
export const journalBytes = 16 * 1024 * 1024;
export const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;
export const hashPattern = /^[a-f0-9]{64}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const object = value => value != null && typeof value === 'object' && !Array.isArray(value);
const arrayOf = (value, valid) => Array.isArray(value) && value.every(valid);
const optional = (value, valid) => value == null || valid(value);
const named = value => object(value) && typeof value.name === 'string';
const id = value => typeof value === 'string' && idPattern.test(value);
const day = value => typeof value === 'string' && datePattern.test(value);
const unit = value => value === 'kg' || value === 'lbs';

function safeTree(value, depth = 0) {
  if (depth > 18) return false;
  if (Array.isArray(value)) return value.every(row => safeTree(row, depth + 1));
  if (!object(value)) return value == null || ['string','number','boolean'].includes(typeof value);
  return Object.entries(value).every(([key, row]) =>
    !['__proto__','prototype','constructor'].includes(key) && safeTree(row, depth + 1));
}

function plan(value) {
  return named(value) && optional(value.templateId, id) && arrayOf(value.items, item =>
    object(item) && id(item.id) && id(item.code) && unit(item.unit) && optional(item.group, id) &&
    optional(item.definition, named) && arrayOf(item.sets, set => object(set) && id(set.id)));
}
function foodLibrary(value) {
  const food = item => named(item) && id(item.id) && optional(item.nutrients, object);
  return object(value) && arrayOf(value.foods, food) && arrayOf(value.meals, food) &&
    object(value.days) && Object.entries(value.days).every(([date, log]) =>
      day(date) && object(log) && arrayOf(log.entries, food));
}
function todoJournal(value) {
  const text=value=>typeof value==='string';
  const title=value=>object(value)&&id(value.id)&&text(value.title);
  const time=value=>text(value)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  const progress=value=>object(value)&&optional(value.status,status=>['todo','doing','done'].includes(status))&&
    optional(value.completedOn,day)&&optional(value.checked,checks=>object(checks)&&Object.entries(checks).every(([key,checked])=>id(key)&&checked===true));
  const task=value=>title(value)&&optional(value.place,text)&&optional(value.listId,id)&&optional(value.sectionId,id)&&optional(value.due,day)&&optional(value.time,time)&&
    optional(value.endTime,time)&&optional(value.repeat,repeat=>['none','daily','weekdays','weekly','monthly'].includes(repeat))&&
    optional(value.priority,priority=>Number.isInteger(priority)&&priority>=0&&priority<=3)&&
    optional(value.reminder,minutes=>[0,5,15,30,60,1440].includes(minutes))&&optional(value.tags,values=>arrayOf(values,text))&&
    optional(value.steps,rows=>arrayOf(rows,title))&&optional(value.attachments,rows=>arrayOf(rows,row=>named(row)&&id(row.id)))&&
    optional(value.log,log=>object(log)&&Object.entries(log).every(([key,row])=>(key==='once'||day(key))&&progress(row)));
  return object(value)&&arrayOf(value.tasks,task)&&arrayOf(value.lists,row=>named(row)&&id(row.id)&&optional(row.sectionId,id))&&
    optional(value.sections,rows=>arrayOf(rows,row=>named(row)&&id(row.id)))&&optional(value.prefs,object)&&
    optional(value.deletedTasks,rows=>arrayOf(rows,id))&&optional(value.deletedLists,rows=>arrayOf(rows,id))&&optional(value.deletedSections,rows=>arrayOf(rows,id))&&
    optional(value.taskSections,rows=>arrayOf(rows,row=>named(row)&&id(row.id)&&optional(row.listId,id)))&&optional(value.deletedTaskSections,rows=>arrayOf(rows,id));
}
function journalValid(journal) {
  return object(journal) && object(journal.settings) && unit(journal.settings.unit) &&
    plan(journal.routine) && optional(journal.active, value => id(value.id) && plan(value)) &&
    arrayOf(journal.history, value => named(value) && id(value.id) && day(value.day) && (value.kind === 'cardio' || plan(value))) &&
    arrayOf(journal.habits, habit => named(habit) && id(habit.id) && arrayOf(habit.days, day)) &&
    optional(journal.savedRoutines, value => arrayOf(value, row => id(row.id) && plan(row))) &&
    optional(journal.exerciseEdits, value => object(value) && Object.keys(value).every(id)) &&
    optional(journal.food, foodLibrary) && optional(journal.todos,todoJournal) && safeTree(journal);
}

// Lists the byte lengths that belong to the content hashes in the manifest.
export function backupChunks(snapshot) {
  if (!object(snapshot) || snapshot.format !== backupFormat || !journalValid(snapshot.journal) ||
    !Array.isArray(snapshot.files)) throw new Error('Copia de Tanda inválida.');
  const chunks = new Map(), files = new Set();
  for (const file of snapshot.files) {
    if (!object(file) || !id(file.id) || files.has(file.id) || !['photo','exercise'].includes(file.kind) ||
      typeof file.mime !== 'string' || !/^(image|video)\/[a-zA-Z0-9.+-]{1,70}$/.test(file.mime) ||
      !Number.isSafeInteger(file.size) || file.size < 0 || !Array.isArray(file.chunks) ||
      file.chunks.length !== Math.ceil(file.size / chunkBytes)) throw new Error('La copia tiene un archivo inválido.');
    files.add(file.id);
    for (const [i, hash] of file.chunks.entries()) {
      const length = Math.min(chunkBytes, file.size - i * chunkBytes);
      if (typeof hash !== 'string' || !hashPattern.test(hash) ||
        chunks.has(hash) && chunks.get(hash) !== length) throw new Error('La copia tiene un archivo incompleto.');
      chunks.set(hash, length);
    }
  }
  return chunks;
}

export async function sha256(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
}
