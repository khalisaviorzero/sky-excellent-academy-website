/* ==========================================================================
   Sky Excellent Academy - database layer
   The school database is a real SQLite database (sql.js = SQLite compiled to WebAssembly).
   It lives in this browser (IndexedDB) and is saved after every change.
   Use Backup & Restore (admin menu) to copy it to another computer.
   ========================================================================== */
(function (root) {
  'use strict';
  var SEA = root.SEA = root.SEA || {};

  var IDB_NAME = 'sky_excellent_academy', STORE = 'files', KEY = 'school.sqlite', LS_KEY = 'sea_db_b64';
  var SQLJS_SOURCES = ['vendor/', 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/'];
  var SQL = null, db = null, dirty = false, everSaved = false;

  var CLASSES = [
    ['Play Class', 'Nursery'], ['Nursery 1', 'Nursery'], ['Nursery 2', 'Nursery'],
    ['Primary 1', 'Primary'], ['Primary 2', 'Primary'], ['Primary 3', 'Primary'],
    ['Primary 4', 'Primary'], ['Primary 5', 'Primary'],
    ['JSS 1', 'Junior Secondary'], ['JSS 2', 'Junior Secondary'], ['JSS 3', 'Junior Secondary'],
    ['SS 1', 'Senior Secondary'], ['SS 2', 'Senior Secondary']
  ];
  var TERMS = ['First Term', 'Second Term', 'Third Term'];
  var DEFAULT_SESSION = '2026/2027';
  var MARKS = [['ca1', 15, 'CA1'], ['ca2', 15, 'CA2'], ['ca3', 10, 'CA3'], ['exam', 60, 'Exam']];

  var SCHEMA = [
    'CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password TEXT NOT NULL,' +
    ' first_name TEXT NOT NULL DEFAULT \'\', last_name TEXT NOT NULL DEFAULT \'\', email TEXT NOT NULL DEFAULT \'\',' +
    ' phone TEXT NOT NULL DEFAULT \'\', role TEXT NOT NULL DEFAULT \'teacher\', is_active INTEGER NOT NULL DEFAULT 1,' +
    ' must_change_password INTEGER NOT NULL DEFAULT 0, date_joined TEXT NOT NULL)',
    'CREATE TABLE classes(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, section TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE subjects(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE)',
    'CREATE TABLE subject_classes(subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,' +
    ' class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, PRIMARY KEY(subject_id, class_id))',
    'CREATE TABLE user_subjects(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,' +
    ' subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, PRIMARY KEY(user_id, subject_id))',
    'CREATE TABLE user_classes(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,' +
    ' class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE, PRIMARY KEY(user_id, class_id))',
    'CREATE TABLE students(id INTEGER PRIMARY KEY AUTOINCREMENT, admission_no TEXT NOT NULL UNIQUE,' +
    ' first_name TEXT NOT NULL, last_name TEXT NOT NULL, gender TEXT NOT NULL, date_of_birth TEXT,' +
    ' class_id INTEGER NOT NULL REFERENCES classes(id), guardian_name TEXT NOT NULL DEFAULT \'\',' +
    ' guardian_phone TEXT NOT NULL DEFAULT \'\', created_at TEXT NOT NULL)',
    'CREATE TABLE student_subjects(student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,' +
    ' subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, PRIMARY KEY(student_id, subject_id))',
    'CREATE TABLE results(id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,' +
    ' subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, term TEXT NOT NULL, session TEXT NOT NULL,' +
    ' ca1 INTEGER NOT NULL DEFAULT 0, ca2 INTEGER NOT NULL DEFAULT 0, ca3 INTEGER NOT NULL DEFAULT 0, exam INTEGER NOT NULL DEFAULT 0,' +
    ' entered_by INTEGER REFERENCES users(id) ON DELETE SET NULL, updated_at TEXT NOT NULL,' +
    ' UNIQUE(student_id, subject_id, term, session))',
    'CREATE TABLE result_log(id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER, student_name TEXT NOT NULL,' +
    ' admission_no TEXT NOT NULL, class_name TEXT NOT NULL, subject_name TEXT NOT NULL, term TEXT NOT NULL,' +
    ' session TEXT NOT NULL, action TEXT NOT NULL, old_marks TEXT NOT NULL DEFAULT \'\', new_marks TEXT NOT NULL DEFAULT \'\',' +
    ' changed_by INTEGER, changed_by_name TEXT NOT NULL, changed_at TEXT NOT NULL)',
    'CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, username TEXT NOT NULL, message TEXT NOT NULL)',
    'CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT)',
    'CREATE TABLE promotion_decisions(id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,' +
    ' session TEXT NOT NULL, term TEXT NOT NULL, status TEXT NOT NULL, target_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,' +
    " reason TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL, from_class_id INTEGER, UNIQUE(student_id, session, term))"
  ];

  /* ---------------- persistence (IndexedDB, with localStorage as a fallback) ---------------- */
  function idbOpen() {
    return new Promise(function (res, rej) {
      if (!root.indexedDB) return rej(new Error('no indexedDB'));
      var r = root.indexedDB.open(IDB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function toB64(bytes) {
    var s = '', i, n = 0x8000;
    for (i = 0; i < bytes.length; i += n) s += String.fromCharCode.apply(null, bytes.subarray(i, i + n));
    return btoa(s);
  }
  function fromB64(b64) {
    var s = atob(b64), out = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function storageLoad() {
    return idbOpen().then(function (d) {
      return new Promise(function (res, rej) {
        var q = d.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
        q.onsuccess = function () { d.close(); res(q.result ? new Uint8Array(q.result) : null); };
        q.onerror = function () { d.close(); rej(q.error); };
      });
    }).catch(function () {
      try { var v = root.localStorage.getItem(LS_KEY); return v ? fromB64(v) : null; } catch (e) { return null; }
    });
  }
  function storageSave(bytes) {
    return idbOpen().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(STORE, 'readwrite');
        t.objectStore(STORE).put(bytes, KEY);
        t.oncomplete = function () { d.close(); res(); };
        t.onerror = t.onabort = function () { d.close(); rej(t.error); };
      });
    }).catch(function () {
      try { root.localStorage.setItem(LS_KEY, toB64(bytes)); } catch (e) { SEA.storageBlocked = true; }
    });
  }

  /* ---------------- sql.js loading ---------------- */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function loadSqlJs() {
    if (SQL) return Promise.resolve(SQL);
    var i = 0;
    function attempt() {
      var base = SQLJS_SOURCES[i++];
      if (!base) return Promise.reject(new Error('SQLITE_LOAD_FAILED'));
      return loadScript(base + 'sql-wasm.js')
        .then(function () { return root.initSqlJs({ locateFile: function (f) { return base + f; } }); })
        .then(function (s) { SQL = s; return s; })
        .catch(attempt);
    }
    return attempt();
  }

  /* ---------------- low-level helpers ---------------- */
  function all(sql, params) {
    var st = db.prepare(sql), out = [];
    try {
      if (params && params.length) st.bind(params);
      while (st.step()) out.push(st.getAsObject());
    } finally { st.free(); }
    return out;
  }
  function one(sql, params) { var r = all(sql, params); return r.length ? r[0] : null; }
  function val(sql, params) { var r = one(sql, params); if (!r) return null; for (var k in r) return r[k]; return null; }
  function run(sql, params) { dirty = true; db.run(sql, params || []); }
  function insert(sql, params) { run(sql, params); return val('SELECT last_insert_rowid() AS id'); }
  function now() { return new Date().toISOString(); }
  function ph(n) { return new Array(n + 1).join('?').split('').join(',') || ''; }
  function setPragmas() { db.run('PRAGMA foreign_keys = ON'); }

  function openFrom(bytes) {
    if (db) { try { db.close(); } catch (e) { /* ignore */ } }
    db = bytes ? new SQL.Database(bytes) : new SQL.Database();
    setPragmas();
    if (bytes) {
      // upgrade older saved databases: promotion table (v2) and the class a decision was made in
      try { db.run("CREATE TABLE IF NOT EXISTS promotion_decisions(id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, session TEXT NOT NULL, term TEXT NOT NULL, status TEXT NOT NULL, target_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL, reason TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL, from_class_id INTEGER, UNIQUE(student_id, session, term))"); } catch (e) { /* ignore */ }
      var hasCol = false;
      try { var ti = db.exec('PRAGMA table_info(promotion_decisions)'); hasCol = !!(ti[0] && ti[0].values.some(function (r) { return r[1] === 'from_class_id'; })); } catch (e) { /* ignore */ }
      if (!hasCol) { try { db.run('ALTER TABLE promotion_decisions ADD COLUMN from_class_id INTEGER'); } catch (e) { /* ignore */ } }
    }
    dirty = false;
  }

  function save() {
    var bytes = db.export();
    setPragmas();                       // export() resets pragmas in sql.js
    dirty = false;
    return storageSave(bytes).then(function () { everSaved = true; });
  }

  function seed() {
    return SEA.auth.hashPassword('00000').then(function (hash) {
      SCHEMA.forEach(function (s) { db.run(s); });
      CLASSES.forEach(function (c, i) {
        db.run('INSERT INTO classes(name, section, ord) VALUES (?,?,?)', [c[0], c[1], i + 1]);
      });
      db.run('INSERT INTO users(username, password, first_name, last_name, role, is_active, must_change_password, date_joined)' +
             ' VALUES (?,?,?,?,?,1,1,?)', ['admin', hash, 'School', 'Admin', 'admin', now()]);
      db.run('INSERT INTO meta(key, value) VALUES (\'schema_version\', \'1\')');
      dirty = true;
    });
  }

  /* ---------------- public db object ---------------- */
  var DB = SEA.db = {
    TERMS: TERMS, DEFAULT_SESSION: DEFAULT_SESSION, DEFAULT_PASSWORD: 'sky0000', MARKS: MARKS,

    open: function () {
      return loadSqlJs().then(function () { return storageLoad(); }).then(function (bytes) {
        if (bytes) { openFrom(bytes); return save(); }
        openFrom(null);
        return seed().then(save);
      });
    },

    /* Re-read the latest saved copy (another tab may have saved since this page opened). */
    reload: function () {
      if (!everSaved && !dirty && !SEA.storageBlocked) { /* first use: fall through to a real read */ }
      return storageLoad().then(function (bytes) { if (bytes) openFrom(bytes); });
    },

    /* Run a set of changes as one all-or-nothing step on the freshest data, then save. */
    write: function (fn) {
      return DB.reload().then(function () {
        var result;
        db.run('BEGIN');
        try { result = fn(); db.run('COMMIT'); }
        catch (e) { try { db.run('ROLLBACK'); } catch (x) { /* ignore */ } dirty = false; throw e; }
        return dirty ? save().then(function () { return result; }) : result;
      });
    },

    exportBytes: function () { var b = db.export(); setPragmas(); return b; },

    /* Replace everything with an uploaded .sqlite file (after checking it looks like ours). */
    importBytes: function (bytes) {
      var probe;
      try {
        probe = new SQL.Database(bytes);
        var t = probe.exec("SELECT name FROM sqlite_master WHERE type='table'");
        var names = t.length ? t[0].values.map(function (r) { return r[0]; }) : [];
        probe.close();
        ['users', 'classes', 'subjects', 'students', 'results', 'result_log'].forEach(function (n) {
          if (names.indexOf(n) < 0) throw new Error('missing table ' + n);
        });
      } catch (e) {
        return Promise.reject(new Error('That file is not a Sky Excellent Academy backup.'));
      }
      openFrom(bytes);
      dirty = true;
      return save();
    },

    all: all, one: one, val: val
  };

  /* ---------------- grading ---------------- */
  function gradeFor(total) {
    if (total >= 70) return ['A', 'Excellent'];
    if (total >= 60) return ['B', 'Very Good'];
    if (total >= 50) return ['C', 'Good'];
    if (total >= 45) return ['D', 'Fair'];
    if (total >= 40) return ['E', 'Pass'];
    return ['F', 'Fail'];
  }
  function round1(x) {                  // same answer as Python's round(x, 1), including exact .x5 ties
    var t = x * 10;
    if (Math.abs(t - Math.round(t)) === 0.5) return 2 * Math.round(t / 2) / 10;
    return Number(x.toFixed(1));
  }
  function displayName(u) { return ((u.first_name || '') + ' ' + (u.last_name || '')).trim() || u.username; }
  function fullName(s) { return s.last_name + ' ' + s.first_name; }
  function titleCase(s) {               // like Python's str.title()
    return s.toLowerCase().replace(/\p{L}+/gu, function (w) { return w.charAt(0).toUpperCase() + w.slice(1); });
  }
  function isAdmin(u) { return !!u && u.role === 'admin'; }

  /* ---------------- data access + business rules ---------------- */
  var D = SEA.data = {
    gradeFor: gradeFor, displayName: displayName, fullName: fullName, titleCase: titleCase, isAdmin: isAdmin,
    CLASSES: CLASSES, TERMS: TERMS, MARKS: MARKS, DEFAULT_SESSION: DEFAULT_SESSION, DEFAULT_PASSWORD: 'sky0000', now: now,

    audit: function (username, message) {
      run('INSERT INTO audit_log(at, username, message) VALUES (?,?,?)', [now(), username || 'anonymous', String(message).slice(0, 300)]);
    },

    classes: function () { return all('SELECT * FROM classes ORDER BY ord'); },
    classById: function (id) { return one('SELECT * FROM classes WHERE id=?', [id]); },
    SECTIONS: ['Nursery', 'Primary', 'Junior Secondary', 'Senior Secondary'],
    classNameTaken: function (name) { return !!one('SELECT id FROM classes WHERE lower(replace(name, \' \', \'\'))=lower(replace(?, \' \', \'\'))', [name]); },
    addClass: function (name, section) {           // new classes go at the end of the list
      return insert('INSERT INTO classes(name, section, ord) VALUES (?,?,?)', [name, section, (val('SELECT COALESCE(MAX(ord),0) FROM classes') || 0) + 1]);
    },

    stats: function () {
      return {
        students: val('SELECT COUNT(*) FROM students'),
        staff: val('SELECT COUNT(*) FROM users WHERE is_active=1'),
        classes: val('SELECT COUNT(*) FROM classes'),
        results: val('SELECT COUNT(*) FROM results'),
        by_class: all('SELECT c.id, c.name, c.section, COUNT(s.id) AS n FROM classes c LEFT JOIN students s ON s.class_id=c.id GROUP BY c.id ORDER BY c.ord')
      };
    },

    /* ---- users ---- */
    users: function () { return all('SELECT * FROM users ORDER BY is_active DESC, role, first_name, id'); },
    user: function (id) { return one('SELECT * FROM users WHERE id=?', [id]); },
    userByUsername: function (name) { return one('SELECT * FROM users WHERE username=?', [name]); },
    userClasses: function (uid) {
      return all('SELECT c.* FROM classes c JOIN user_classes uc ON uc.class_id=c.id WHERE uc.user_id=? ORDER BY c.ord', [uid]);
    },
    userSubjects: function (uid) {
      return all('SELECT s.* FROM subjects s JOIN user_subjects us ON us.subject_id=s.id WHERE us.user_id=? ORDER BY s.name', [uid]);
    },
    activeTeachers: function () {
      return all("SELECT * FROM users WHERE role='teacher' AND is_active=1 ORDER BY first_name, last_name, username");
    },
    setUserLinks: function (uid, table, col, ids) {
      run('DELETE FROM ' + table + ' WHERE user_id=?', [uid]);
      ids.forEach(function (i) { run('INSERT OR IGNORE INTO ' + table + '(user_id, ' + col + ') VALUES (?,?)', [uid, i]); });
    },
    addUser: function (v, hash) {
      var id = insert('INSERT INTO users(username, password, first_name, last_name, email, phone, role, is_active, must_change_password, date_joined)' +
                      ' VALUES (?,?,?,?,?,?,?,1,1,?)',
                      [v.username, hash, v.first_name, v.last_name, v.email, v.phone, v.role, now()]);
      D.setUserLinks(id, 'user_subjects', 'subject_id', v.subjects || []);
      D.setUserLinks(id, 'user_classes', 'class_id', v.classes || []);
      return id;
    },
    setPassword: function (uid, hash, mustChange) {
      run('UPDATE users SET password=?, must_change_password=? WHERE id=?', [hash, mustChange ? 1 : 0, uid]);
    },
    toggleUser: function (uid) {
      run('UPDATE users SET is_active = 1 - is_active WHERE id=?', [uid]);
      return D.user(uid);
    },

    /* ---- subjects ---- */
    subjects: function () { return all('SELECT * FROM subjects ORDER BY name COLLATE NOCASE'); },
    subject: function (id) { return one('SELECT * FROM subjects WHERE id=?', [id]); },
    classOffersSubject: function (cid, sid) {
      return !!one('SELECT 1 AS x FROM subject_classes WHERE class_id=? AND subject_id=?', [cid, sid]);
    },
    subjectClasses: function (sid) {
      return all('SELECT c.* FROM classes c JOIN subject_classes sc ON sc.class_id=c.id WHERE sc.subject_id=? ORDER BY c.ord', [sid]);
    },
    subjectTeachers: function (sid) {
      return all('SELECT u.* FROM users u JOIN user_subjects us ON us.user_id=u.id WHERE us.subject_id=? ORDER BY u.first_name, u.last_name, u.username', [sid]);
    },
    subjectNameTaken: function (name, exceptId) {
      return !!one('SELECT id FROM subjects WHERE name=? COLLATE NOCASE' + (exceptId ? ' AND id<>?' : ''), exceptId ? [name, exceptId] : [name]);
    },
    saveSubject: function (id, name, classIds, teacherIds, shownTeacherIds) {
      if (id) run('UPDATE subjects SET name=? WHERE id=?', [name, id]);
      else id = insert('INSERT INTO subjects(name) VALUES (?)', [name]);
      run('DELETE FROM subject_classes WHERE subject_id=?', [id]);
      classIds.forEach(function (c) { run('INSERT OR IGNORE INTO subject_classes(subject_id, class_id) VALUES (?,?)', [id, c]); });
      // teachers: change only the ones shown on the form (inactive teachers are left untouched)
      var current = D.subjectTeachers(id).map(function (u) { return u.id; }).filter(function (u) { return shownTeacherIds.indexOf(u) >= 0; });
      current.forEach(function (u) { if (teacherIds.indexOf(u) < 0) run('DELETE FROM user_subjects WHERE user_id=? AND subject_id=?', [u, id]); });
      teacherIds.forEach(function (u) {
        run('INSERT OR IGNORE INTO user_subjects(user_id, subject_id) VALUES (?,?)', [u, id]);
        classIds.forEach(function (c) { run('INSERT OR IGNORE INTO user_classes(user_id, class_id) VALUES (?,?)', [u, c]); });
      });
      return id;
    },
    deleteSubject: function (id) {
      ['results', 'subject_classes', 'user_subjects', 'student_subjects'].forEach(function (t) {
        run('DELETE FROM ' + t + ' WHERE subject_id=?', [id]);
      });
      run('DELETE FROM subjects WHERE id=?', [id]);
    },

    /* ---- students ---- */
    students: function (q, cid) {
      var sql = 'SELECT s.*, c.name AS class_name FROM students s JOIN classes c ON c.id=s.class_id WHERE 1=1', p = [];
      if (q) {
        sql += ' AND (instr(lower(s.first_name), lower(?))>0 OR instr(lower(s.last_name), lower(?))>0 OR instr(lower(s.admission_no), lower(?))>0)';
        p.push(q, q, q);
      }
      if (cid) { sql += ' AND s.class_id=?'; p.push(cid); }
      return all(sql + ' ORDER BY c.ord, s.last_name, s.first_name', p);
    },
    student: function (id) {
      return one('SELECT s.*, c.name AS class_name FROM students s JOIN classes c ON c.id=s.class_id WHERE s.id=?', [id]);
    },
    studentByAdmission: function (adm) { return one('SELECT * FROM students WHERE admission_no=?', [adm]); },
    studentSubjectIds: function (sid) {
      return all('SELECT subject_id FROM student_subjects WHERE student_id=?', [sid]).map(function (r) { return r.subject_id; });
    },
    saveStudent: function (id, v, opts) {
      if (id) {
        // a hand-made class change (edit form) replaces any earlier promotion bookkeeping for this student
        if (!(opts && opts.fromPromotion)) { var cur = one('SELECT class_id FROM students WHERE id=?', [id]); if (cur && cur.class_id !== v.class_id) run('UPDATE promotion_decisions SET from_class_id=NULL WHERE student_id=?', [id]); }
        run('UPDATE students SET admission_no=?, first_name=?, last_name=?, gender=?, date_of_birth=?, class_id=?, guardian_name=?, guardian_phone=? WHERE id=?',
            [v.admission_no, v.first_name, v.last_name, v.gender, v.date_of_birth || null, v.class_id, v.guardian_name, v.guardian_phone, id]);
      } else {
        id = insert('INSERT INTO students(admission_no, first_name, last_name, gender, date_of_birth, class_id, guardian_name, guardian_phone, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
                    [v.admission_no, v.first_name, v.last_name, v.gender, v.date_of_birth || null, v.class_id, v.guardian_name, v.guardian_phone, now()]);
      }
      if (v.subjects) {
        run('DELETE FROM student_subjects WHERE student_id=?', [id]);
        v.subjects.forEach(function (s) { run('INSERT OR IGNORE INTO student_subjects(student_id, subject_id) VALUES (?,?)', [id, s]); });
      }
      return id;
    },
    deleteStudent: function (id) {
      run('UPDATE result_log SET student_id=NULL WHERE student_id=?', [id]);   // history survives as text
      run('DELETE FROM results WHERE student_id=?', [id]);
      run('DELETE FROM student_subjects WHERE student_id=?', [id]);
      run('DELETE FROM students WHERE id=?', [id]);
    },

    /* ---- results ---- */
    resultsFor: function (subjectId, classId, term, session) {
      var map = {};
      all('SELECT r.*, u.first_name AS ub_first, u.last_name AS ub_last, u.username AS ub_user FROM results r' +
          ' JOIN students s ON s.id=r.student_id LEFT JOIN users u ON u.id=r.entered_by' +
          ' WHERE s.class_id=? AND r.subject_id=? AND r.term=? AND r.session=?', [classId, subjectId, term, session])
        .forEach(function (r) { map[r.student_id] = r; });
      return map;
    },
    marksText: function (v) {
      var total = v.ca1 + v.ca2 + v.ca3 + v.exam;
      return 'CA1 ' + v.ca1 + ' · CA2 ' + v.ca2 + ' · CA3 ' + v.ca3 + ' · Exam ' + v.exam + ' = ' + total;
    },
    parseMark: function (raw, mx, label) {
      raw = (raw == null ? '' : String(raw)).trim();
      if (raw === '') return { value: null };
      if (!/^[0-9]{1,3}$/.test(raw)) return { error: label + ' must be a whole number' };
      var v = parseInt(raw, 10);
      if (v > mx) return { error: label + ' cannot be more than ' + mx };
      return { value: v };
    },
    logChange: function (user, student, subject, klass, term, session, action, oldV, newV) {
      run('INSERT INTO result_log(student_id, student_name, admission_no, class_name, subject_name, term, session, action, old_marks, new_marks, changed_by, changed_by_name, changed_at)' +
          ' VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [student.id, fullName(student), student.admission_no, klass.name, subject.name, term, session, action,
           oldV ? D.marksText(oldV) : '', newV ? D.marksText(newV) : '', user.id,
           displayName(user) + ' (' + user.username + ')', now()]);
    },

    /* Must be called inside DB.write(). posted = { 'ca1_12': '10', 'ver_12': '...', ... } */
    saveResults: function (user, klass, subject, term, session, posted) {
      if (!D.classOffersSubject(klass.id, subject.id)) return { status: 'notoffered', klass: klass, subject: subject };
      var students = D.students('', klass.id);
      var existing = D.resultsFor(subject.id, klass.id, term, session);
      var changes = [], errors = [], conflicts = [];
      students.forEach(function (s) {
        var cur = existing[s.id], vals = {}, blank = true;
        MARKS.forEach(function (m) {
          var p = D.parseMark(posted[m[0] + '_' + s.id], m[1], m[2]);
          if (p.error) errors.push(fullName(s) + ': ' + p.error + '.');
          if (p.value !== null && p.value !== undefined) blank = false;
          vals[m[0]] = p.value || 0;
        });
        if (blank && !cur) return;                                   // untouched row: never saved as zeros
        if (!blank && cur && MARKS.every(function (m) { return vals[m[0]] === cur[m[0]]; })) return;   // nothing changed
        var postedVer = posted['ver_' + s.id], curVer = cur ? cur.updated_at : '';
        if (postedVer !== undefined && postedVer !== curVer) {
          var who = cur && cur.entered_by ? displayName({ first_name: cur.ub_first, last_name: cur.ub_last, username: cur.ub_user }) : 'someone';
          conflicts.push(fullName(s) + "'s marks were changed by " + who + ' after you opened this page.');
          return;
        }
        changes.push({ s: s, cur: cur, vals: blank ? null : vals });
      });
      if (conflicts.length) return { status: 'conflict', conflicts: conflicts };
      if (errors.length) return { status: 'errors', errors: errors };
      changes.forEach(function (c) {
        var oldV = c.cur ? { ca1: c.cur.ca1, ca2: c.cur.ca2, ca3: c.cur.ca3, exam: c.cur.exam } : null;
        if (c.vals === null) {
          D.logChange(user, c.s, subject, klass, term, session, 'cleared', oldV, null);
          run('DELETE FROM results WHERE id=?', [c.cur.id]);
        } else {
          if (c.cur) {
            run('UPDATE results SET ca1=?, ca2=?, ca3=?, exam=?, entered_by=?, updated_at=? WHERE id=?',
                [c.vals.ca1, c.vals.ca2, c.vals.ca3, c.vals.exam, user.id, now(), c.cur.id]);
          } else {
            run('INSERT INTO results(student_id, subject_id, term, session, ca1, ca2, ca3, exam, entered_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
                [c.s.id, subject.id, term, session, c.vals.ca1, c.vals.ca2, c.vals.ca3, c.vals.exam, user.id, now()]);
          }
          D.logChange(user, c.s, subject, klass, term, session, c.cur ? 'updated' : 'created', oldV, c.vals);
        }
      });
      return { status: 'ok', count: changes.length };
    },

    history: function (q) {
      var sql = 'SELECT * FROM result_log', p = [];
      if (q) {
        sql += ' WHERE instr(lower(student_name), lower(?))>0 OR instr(lower(admission_no), lower(?))>0' +
               ' OR instr(lower(subject_name), lower(?))>0 OR instr(lower(changed_by_name), lower(?))>0';
        p = [q, q, q, q];
      }
      return all(sql + ' ORDER BY changed_at DESC, id DESC LIMIT 300', p);
    },

    /* ---- promotion decisions ---- */
    promotionDecision: function (studentId, session, term) {
      return one('SELECT * FROM promotion_decisions WHERE student_id=? AND session=? AND term=?', [studentId, session, term]);
    },
    savePromotionDecision: function (studentId, session, term, status, targetClassId, reason, username, fromClassId) {
      run('INSERT INTO promotion_decisions(student_id, session, term, status, target_class_id, reason, updated_by, updated_at, from_class_id) VALUES (?,?,?,?,?,?,?,?,?)' +
          ' ON CONFLICT(student_id, session, term) DO UPDATE SET status=excluded.status, target_class_id=excluded.target_class_id,' +
          ' reason=excluded.reason, updated_by=excluded.updated_by, updated_at=excluded.updated_at, from_class_id=COALESCE(promotion_decisions.from_class_id, excluded.from_class_id)',
          [studentId, session, term, status, targetClassId || null, reason || '', username || 'admin', now(), fromClassId || null]);
    },
    clearPromotionDecision: function (studentId, session, term) {
      run('DELETE FROM promotion_decisions WHERE student_id=? AND session=? AND term=?', [studentId, session, term]);
    },
    /* The class a student was in for a session: where a promotion decision was first made, else the current class. */
    assessedClassId: function (student, session) {
      var d = one('SELECT from_class_id FROM promotion_decisions WHERE student_id=? AND session=? AND from_class_id IS NOT NULL ORDER BY updated_at LIMIT 1', [student.id, session]);
      return d ? d.from_class_id : student.class_id;
    },
    /* Class after this one in the school order, or null for the last class. */
    nextClass: function (classId) {
      var cl = all('SELECT * FROM classes ORDER BY ord');
      for (var i = 0; i < cl.length; i++) if (cl[i].id === classId) return cl[i + 1] || null;
      return null;
    },

    /* Full report sheets for every student in a class (same rules as the original portal). */
    classReports: function (klass, term, session) {
      // Students in this class for this session: those promoted out of it still count here, those promoted into it do not.
      var students = D.students('').filter(function (st) { return D.assessedClassId(st, session) === klass.id; });
      var sids = students.map(function (st) { return st.id; });
      var inList = sids.length ? sids.join(',') : '0';
      var classSubjects = all('SELECT s.* FROM subjects s JOIN subject_classes sc ON sc.subject_id=s.id WHERE sc.class_id=? ORDER BY s.name COLLATE NOCASE', [klass.id]);
      var byStudent = {};
      all('SELECT r.*, sb.name AS subject_name FROM results r JOIN students st ON st.id=r.student_id JOIN subjects sb ON sb.id=r.subject_id' +
          ' WHERE st.id IN (' + inList + ') AND r.term=? AND r.session=?', [term, session]).forEach(function (r) {
        (byStudent[r.student_id] = byStudent[r.student_id] || {})[r.subject_id] = r;
      });
      var ownSubjects = {};
      all('SELECT ss.student_id, s.id, s.name FROM student_subjects ss JOIN subjects s ON s.id=ss.subject_id' +
          ' JOIN students st ON st.id=ss.student_id WHERE st.id IN (' + inList + ')', []).forEach(function (r) {
        (ownSubjects[r.student_id] = ownSubjects[r.student_id] || []).push({ id: r.id, name: r.name });
      });
      var reports = students.map(function (st) {
        var res = byStudent[st.id] || {};
        var offered = (ownSubjects[st.id] || []).length ? ownSubjects[st.id].slice() : classSubjects.map(function (c) { return { id: c.id, name: c.name }; });
        var ids = {}; offered.forEach(function (o) { ids[o.id] = true; });
        Object.keys(res).forEach(function (k) {
          var r = res[k];
          if (!ids[r.subject_id]) offered.push({ id: r.subject_id, name: r.subject_name });     // scored but not listed
        });
        offered.sort(function (a, b) { var x = a.name.toLowerCase(), y = b.name.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
        var rows = offered.map(function (sub) {
          var r = res[sub.id] || null;
          if (r) r.total = r.ca1 + r.ca2 + r.ca3 + r.exam, r.grade = gradeFor(r.total)[0], r.remark = gradeFor(r.total)[1];
          return { sub: sub, r: r };
        });
        var scored = rows.filter(function (x) { return x.r; });
        var total = scored.reduce(function (a, x) { return a + x.r.total; }, 0);
        var avg = scored.length ? round1(total / scored.length) : 0;
        return {
          student: st, rows: rows, total: total, avg: avg,
          grade: scored.length ? gradeFor(avg)[0] : '-', scored: scored.length, offered: rows.length,
          missing: rows.filter(function (x) { return !x.r; }).map(function (x) { return x.sub.name; }),
          has_results: scored.length > 0, class_size: students.length
        };
      });
      var avgs = reports.filter(function (r) { return r.has_results; }).map(function (r) { return r.avg; });
      reports.forEach(function (r) {
        r.position = r.has_results ? 1 + avgs.filter(function (a) { return a > r.avg; }).length : '-';
      });
      return reports;
    }
  };
})(window);
