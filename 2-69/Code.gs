/**
 * ระบบเก็บคะแนน ภาคการศึกษา 2/2569 — หลังบ้าน (Google Apps Script)
 * ติดตั้ง: ผูกกับ Google Sheet ไฟล์ใหม่ → รัน setup() หนึ่งครั้ง
 * รหัสผ่านอาจารย์: Project Settings > Script properties > TEACHER_PASSWORD (ไม่เก็บในโค้ด)
 */
const TABLES = {
  Courses: ['courseId', 'nameEN', 'nameTH', 'code', 'groupName'],
  Students: ['courseId', 'studentId', 'no', 'name', 'pin'],
  Assignments: ['assignmentId', 'courseId', 'name', 'maxScore', 'date', 'visible'],
  Scores: ['assignmentId', 'studentId', 'score', 'updatedAt']
};
const SESSION_SECONDS = 21600; // 6 ชั่วโมง
const LOCK_SECONDS = 600;      // ล็อก 10 นาทีเมื่อกรอกผิดเกินกำหนด

/* ---------- ติดตั้ง ---------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), TABLES[name].length).setNumberFormat('@'); // กันรหัส/วันที่ถูกแปลงค่า
    sh.getRange(1, 1, 1, TABLES[name].length).setValues([TABLES[name]]);
    sh.setFrozenRows(1);
  });
  if (readTable('Courses').length === 0) {
    writeTable('Courses', [
      { courseId: 'PHON', nameEN: 'Communicative English Phonology', nameTH: '', code: '', groupName: '' },
      { courseId: 'TRAN', nameEN: 'Thai to English Translation', nameTH: '', code: '', groupName: '' }
    ]);
  }
}

/** ทางเลือก: สร้าง PIN สุ่ม 6 หลักให้นักศึกษาที่ยังไม่มี (หลังรัน นักศึกษาต้องใช้ PIN แทนรหัสนักศึกษา) */
function generatePins() {
  withLock(function () {
    const rows = readTable('Students');
    rows.forEach(function (s) {
      if (!s.pin) s.pin = String(Math.floor(100000 + Math.random() * 900000));
    });
    writeTable('Students', rows);
  });
}

/* ---------- ตาราง ---------- */
function readTable(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('ไม่พบชีต ' + name + ' (ยังไม่ได้รัน setup)');
  const values = sh.getDataRange().getValues();
  return values.slice(1).map(function (row) {
    const o = {};
    TABLES[name].forEach(function (key, i) { o[key] = cell(row[i]); });
    return o;
  }).filter(function (o) { return o[TABLES[name][0]] !== ''; });
}

function cell(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v).trim();
}

// เขียนข้อมูลใหม่ก่อน แล้วค่อยล้างแถวส่วนเกิน เพื่อไม่ให้ข้อมูลหายถ้าสคริปต์หยุดกลางทาง
function writeTable(name, rows) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const cols = TABLES[name].length;
  const oldLast = sh.getLastRow();
  if (rows.length + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  if (rows.length) {
    const range = sh.getRange(2, 1, rows.length, cols);
    range.setNumberFormat('@');
    range.setValues(rows.map(function (o) {
      return TABLES[name].map(function (k) { return safe(o[k]); });
    }));
  }
  if (oldLast > rows.length + 1) sh.getRange(rows.length + 2, 1, oldLast - rows.length - 1, cols).clearContent();
}

function safe(v) { return String(v === null || v === undefined ? '' : v).replace(/^[=+]+/, ''); }

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- Web API ---------- */
function doGet() { return json({ success: true, message: 'Tracker 2/69 API พร้อมใช้งาน' }); }

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const open = { courses: apiCourses, roster: apiRoster, student: apiStudent, teacherLogin: apiTeacherLogin };
    const teacher = {
      teacherData: apiTeacherData, saveAssignment: apiSaveAssignment, deleteAssignment: apiDeleteAssignment,
      saveScores: apiSaveScores, importStudents: apiImportStudents
    };
    if (Object.prototype.hasOwnProperty.call(open, req.action)) return json(open[req.action](req));
    if (Object.prototype.hasOwnProperty.call(teacher, req.action)) {
      if (!req.token || !CacheService.getScriptCache().get('session:' + req.token)) {
        return json({ success: false, auth: false, message: 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าใหม่' });
      }
      return json(teacher[req.action](req));
    }
    return json({ success: false, message: 'ไม่รู้จักคำสั่ง' });
  } catch (err) {
    return json({ success: false, message: String(err.message || err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- จำกัดการเดารหัส ---------- */
function failCount(key) { return Number(CacheService.getScriptCache().get('fail:' + key) || 0); }
function addFail(key) { CacheService.getScriptCache().put('fail:' + key, String(failCount(key) + 1), LOCK_SECONDS); }

/* ---------- นักศึกษา ---------- */
function apiCourses() {
  return { success: true, courses: readTable('Courses') };
}

// ส่งเฉพาะเลขที่กับชื่อ ห้ามส่งรหัสนักศึกษาหรือ PIN ออกไป
function rosterOf(courseId) {
  return readTable('Students')
    .filter(function (s) { return s.courseId === courseId; })
    .map(function (s, i) { s.key = s.no || 'r' + i; return s; })
    .sort(function (a, b) { return Number(a.no) - Number(b.no); });
}

function apiRoster(req) {
  return { success: true, students: rosterOf(req.courseId).map(function (s) { return { key: s.key, no: s.no, name: s.name }; }) };
}

function apiStudent(req) {
  const id = req.courseId + ':' + req.key;
  if (failCount(id) >= 5) return { success: false, message: 'กรอกผิดหลายครั้ง กรุณารอ 10 นาที' };
  const secret = String(req.secret || '').trim();
  const me = rosterOf(req.courseId).filter(function (s) {
    return s.key === String(req.key) && secret !== '' && secret === (s.pin || s.studentId);
  })[0];
  if (!me) { addFail(id); return { success: false, message: 'รหัสไม่ตรงกับชื่อที่เลือก' }; }

  const mine = {};
  readTable('Scores').forEach(function (r) { if (r.studentId === me.studentId) mine[r.assignmentId] = r.score; });
  const items = readTable('Assignments')
    .filter(function (a) { return a.courseId === req.courseId && a.visible !== 'FALSE'; })
    .sort(function (a, b) { return a.date.localeCompare(b.date); })
    .map(function (a) {
      return {
        name: a.name, maxScore: Number(a.maxScore), date: a.date,
        score: mine[a.assignmentId] === undefined ? null : Number(mine[a.assignmentId])
      };
    });
  const course = readTable('Courses').filter(function (c) { return c.courseId === req.courseId; })[0];
  return { success: true, name: me.name, studentId: me.studentId, course: course, items: items };
}

/* ---------- อาจารย์ ---------- */
function apiTeacherLogin(req) {
  const real = PropertiesService.getScriptProperties().getProperty('TEACHER_PASSWORD');
  if (!real || real.length < 8) return { success: false, message: 'ยังไม่ได้ตั้ง TEACHER_PASSWORD (อย่างน้อย 8 ตัว) ใน Script properties' };
  if (failCount('teacher') >= 10) return { success: false, message: 'กรอกผิดหลายครั้ง กรุณารอ 10 นาที' };
  if (String(req.password || '') !== real) { addFail('teacher'); return { success: false, message: 'รหัสผ่านไม่ถูกต้อง' }; }
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('session:' + token, '1', SESSION_SECONDS);
  return { success: true, token: token, data: allData() };
}

function allData() {
  return {
    courses: readTable('Courses'),
    students: readTable('Students').map(function (s) {
      return { courseId: s.courseId, studentId: s.studentId, no: s.no, name: s.name };
    }),
    assignments: readTable('Assignments'),
    scores: readTable('Scores')
  };
}

function apiTeacherData() { return { success: true, data: allData() }; }

function apiSaveAssignment(req) {
  return withLock(function () {
    const a = req.assignment || {};
    const name = String(a.name || '').trim();
    const max = Number(a.maxScore);
    if (!name) throw new Error('กรุณาตั้งชื่องาน');
    if (!(max > 0)) throw new Error('คะแนนเต็มต้องมากกว่า 0');
    if (!readTable('Courses').some(function (c) { return c.courseId === a.courseId; })) throw new Error('ไม่พบรายวิชา');
    const rows = readTable('Assignments');
    if (rows.some(function (x) { return x.courseId === a.courseId && x.name === name && x.assignmentId !== a.assignmentId; })) {
      throw new Error('มีงานชื่อนี้ในวิชานี้แล้ว');
    }
    let row = rows.filter(function (x) { return x.assignmentId === a.assignmentId; })[0];
    if (a.assignmentId && !row) throw new Error('ไม่พบงานนี้ (อาจถูกลบแล้ว)');
    if (row && readTable('Scores').some(function (s) { return s.assignmentId === row.assignmentId && Number(s.score) > max; })) {
      throw new Error('มีคะแนนที่สูงกว่าคะแนนเต็มใหม่ กรุณาแก้คะแนนก่อน');
    }
    if (!row) { row = { assignmentId: Utilities.getUuid(), courseId: a.courseId }; rows.push(row); }
    row.name = name;
    row.maxScore = max;
    row.date = a.date || '';
    row.visible = a.visible === false ? 'FALSE' : 'TRUE';
    writeTable('Assignments', rows);
    return { success: true, data: allData() };
  });
}

function apiDeleteAssignment(req) {
  return withLock(function () {
    writeTable('Assignments', readTable('Assignments').filter(function (a) { return a.assignmentId !== req.assignmentId; }));
    writeTable('Scores', readTable('Scores').filter(function (s) { return s.assignmentId !== req.assignmentId; }));
    return { success: true, data: allData() };
  });
}

// changes: [{assignmentId, studentId, score}]  score = '' หมายถึงลบคะแนน (ยังไม่มีคะแนน)
function apiSaveScores(req) {
  return withLock(function () {
    const assignments = {};
    readTable('Assignments').forEach(function (a) { assignments[a.assignmentId] = a; });
    const enrolled = {};
    readTable('Students').forEach(function (s) { enrolled[s.courseId + '|' + s.studentId] = true; });
    const map = {};
    readTable('Scores').forEach(function (s) { map[s.assignmentId + '|' + s.studentId] = s; });
    const now = new Date().toISOString();

    // ตรวจทุกรายการก่อน ถ้ามีรายการผิดจะไม่บันทึกเลย
    (req.changes || []).forEach(function (c) {
      const a = assignments[c.assignmentId];
      if (!a) throw new Error('ไม่พบงาน (อาจถูกลบแล้ว) กรุณาโหลดข้อมูลใหม่');
      if (!enrolled[a.courseId + '|' + c.studentId]) throw new Error('ไม่พบนักศึกษา ' + c.studentId + ' ในวิชานี้');
      const key = c.assignmentId + '|' + c.studentId;
      if (String(c.score).trim() === '') { delete map[key]; return; }
      const n = Number(c.score);
      if (!(n >= 0 && n <= Number(a.maxScore))) throw new Error('คะแนนของ "' + a.name + '" ต้องอยู่ระหว่าง 0 ถึง ' + a.maxScore);
      map[key] = { assignmentId: c.assignmentId, studentId: c.studentId, score: n, updatedAt: now };
    });
    writeTable('Scores', Object.keys(map).map(function (k) { return map[k]; }));
    return { success: true, data: allData() };
  });
}

function apiImportStudents(req) {
  return withLock(function () {
    if (!readTable('Courses').some(function (c) { return c.courseId === req.courseId; })) throw new Error('ไม่พบรายวิชา');
    const rows = readTable('Students');
    const inCourse = rows.filter(function (s) { return s.courseId === req.courseId; });
    let no = inCourse.reduce(function (m, s) { return Math.max(m, Number(s.no) || 0); }, 0);
    const have = {};
    inCourse.forEach(function (s) { have[s.studentId] = true; });
    let added = 0;
    (req.rows || []).forEach(function (r) {
      const sid = String(r.studentId || '').trim();
      const name = String(r.name || '').trim();
      if (!/^\d{6,15}$/.test(sid) || !name || have[sid]) return;
      have[sid] = true;
      rows.push({ courseId: req.courseId, studentId: sid, no: ++no, name: name, pin: '' });
      added++;
    });
    writeTable('Students', rows);
    return { success: true, added: added, skipped: (req.rows || []).length - added, data: allData() };
  });
}
