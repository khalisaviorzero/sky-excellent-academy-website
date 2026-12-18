/* ==========================================================================
   Sky Excellent Academy - the pages
   Every page is a normal .html file; this file fills it in from the SQLite database.
   ========================================================================== */
(function (root) {
  'use strict';
  var SEA = root.SEA = root.SEA || {};
  var ui = SEA.ui, D = SEA.data, A = SEA.auth, esc = ui.esc;
  var H = SEA.handlers = SEA.handlers || {};
  var ID_RE = /^[0-9]{1,9}$/, SESSION_RE = /^[0-9]{4}\/[0-9]{4}$/;
  var user = null;

  function idOf(v) { return v && ID_RE.test(v) ? v : ''; }
  function ids(list) { return list.map(function (x) { return parseInt(x, 10); }).filter(function (x) { return x > 0; }); }
  function names(list, empty) { return list.length ? list.map(function (x) { return esc(x.name); }).join(', ') : empty; }
  function termSession(p) {
    var term = p.get('term') || '', session = p.get('session') || '';
    if (D.TERMS.indexOf(term) < 0) term = D.TERMS[0];
    if (!SESSION_RE.test(session)) session = D.DEFAULT_SESSION;
    return { term: term, session: session };
  }
  function adminOnly() {
    if (D.isAdmin(user)) return true;
    SEA.db.write(function () { D.audit(user.username, 'DENIED admin-only page ' + root.location.pathname.split('/').pop()); }).catch(function () {});
    ui.denied(user, 403, 'Only admins can do this.');
    return false;
  }
  function backBtn(url) { return '<a class="btn ghost" href="' + url + '">Cancel</a>'; }
  function done(url, type, text) { if (text) ui.flash(type || 'success', text); ui.navigate(url); }

  /* ======================================================================= Login */
  function loginPage(errorText, username) {
    document.getElementById('root').innerHTML =
      '<div class="center"><div class="card authcard"><img class="login-logo" src="img/logo.png" alt="Sky Excellent Academy logo">' +
      '<h2 class="auth-heading">☁️ Sky Excellent Academy</h2><p class="help auth-copy">Sign in to the staff portal</p>' +
      '<form data-handler="login">' + (errorText ? '<div class="msg error">' + esc(errorText) + '</div>' : '') +
      ui.takeFlash().map(function (m) { return '<div class="msg ' + esc(m.type) + '">' + esc(m.text) + '</div>'; }).join('') +
      '<div class="field"><label for="login-username">Username</label><input id="login-username" class="input" name="username" autocomplete="username" autofocus required value="' + esc(username || '') + '"></div>' +
      '<div class="field"><label for="login-password">Password</label><input id="login-password" class="input" type="password" name="password" autocomplete="current-password" required></div>' +
      '<button type="submit" class="btn auth-button">Sign in</button></form>' +
      '<p class="auth-copy"><a href="index.html">← Back to website</a></p></div></div>';
  }
  H.login = function (form) {
    var u = form.elements.username.value, p = form.elements.password.value;
    return A.login(u, p).then(function (r) {
      if (r.error) { loginPage(r.error, u); return; }
      ui.navigate('dashboard.html');
    });
  };

  /* ======================================================================= Dashboard */
  function dashboard() {
    var h;
    if (D.isAdmin(user)) {
      var s = D.stats();
      h = '<div class="grid dashboard-stats">' +
        '<div class="card stat"><b>' + s.students + '</b><span>Students</span></div>' +
        '<div class="card stat"><b>' + s.staff + '</b><span>Active staff &amp; admins</span></div>' +
        '<div class="card stat"><b>' + s.classes + '</b><span>Classes</span></div>' +
        '<div class="card stat"><b>' + s.results + '</b><span>Results entered</span></div></div>' +
        '<div class="card"><h3 class="card-heading">Classes</h3><div class="tablewrap"><table><tr><th>Class</th><th>Section</th><th>Students</th><th></th></tr>' +
        s.by_class.map(function (c) {
          return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.section) + '</td><td>' + c.n + '</td><td><a class="btn ghost sm" href="students.html?class=' + c.id + '">View</a></td></tr>';
        }).join('') + '</table></div></div>';
    } else {
      h = '<div class="card"><h3 class="card-heading">Your assignments</h3>' +
        '<p><b>Classes:</b> ' + names(D.userClasses(user.id), 'Not assigned yet') + '</p>' +
        '<p><b>Subjects:</b> ' + names(D.userSubjects(user.id), 'Not assigned yet') + '</p>' +
        '<a class="btn" href="results.html">Enter / view my subject records</a></div>';
    }
    ui.portal(user, { heading: 'Welcome, ' + D.displayName(user), content: h });
  }

  /* ======================================================================= Students */
  function students() {
    if (!adminOnly()) return;
    var p = ui.qs(), q = (p.get('q') || '').trim().slice(0, 100), cid = idOf(p.get('class') || '');
    var list = D.students(q, cid ? parseInt(cid, 10) : 0);
    var h = '<form class="card row filter-form" method="get"><div><label class="help" for="student-search">Search</label>' +
      '<input id="student-search" class="input" name="q" placeholder="Search name or admission no." value="' + esc(q) + '"></div>' +
      '<div><label class="help" for="student-class">Class</label><select id="student-class" class="input" name="class"><option value="">All classes</option>' +
      D.classes().map(function (c) { return '<option value="' + c.id + '"' + (cid === String(c.id) ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
      '</select></div><div><button type="submit" class="btn">Filter</button></div></form>' +
      '<div class="card tablewrap"><table><tr><th>Adm. No</th><th>Name</th><th>Class</th><th>Gender</th><th>Guardian</th><th></th></tr>' +
      (list.length ? list.map(function (s) {
        return '<tr><td>' + esc(s.admission_no) + '</td><td>' + esc(D.fullName(s)) + '</td><td>' + esc(s.class_name) + '</td><td>' + (s.gender === 'M' ? 'Male' : 'Female') + '</td>' +
          '<td>' + esc(s.guardian_name) + ' ' + esc(s.guardian_phone) + '</td><td>' +
          '<a class="btn ghost sm" href="print.html?student=' + s.id + '" target="_blank" rel="noopener">🖨 Result</a> ' +
          '<a class="btn ghost sm" href="student-form.html?id=' + s.id + '">Edit</a> ' +
          '<form class="inline-form" data-handler="deleteStudent" data-id="' + s.id + '" data-confirm="Remove this student and all their results?"><button type="submit" class="btn danger sm">Delete</button></form></td></tr>';
      }).join('') : '<tr><td colspan="6">No students yet.</td></tr>') + '</table></div>';
    ui.portal(user, { heading: 'Students', actions: '<a class="btn" href="student-form.html">+ Add Student</a>', content: h });
  }
  H.deleteStudent = function (form) {
    var id = parseInt(form.getAttribute('data-id'), 10);
    return SEA.db.write(function () {
      var s = D.student(id);
      if (!s) return;
      D.audit(user.username, 'student DELETED ' + s.admission_no);
      D.deleteStudent(id);
    }).then(function () { done('students.html', 'success', 'Student removed.'); });
  };

  /* ======================================================================= Promotion & repeats */
  function promotionPage() {
    if (!adminOnly()) return;
    var p = ui.qs(), sess = p.get('session') || D.DEFAULT_SESSION, term = p.get('term') || 'Third Term', cid = idOf(p.get('class') || '');
    if (!SESSION_RE.test(sess)) sess = D.DEFAULT_SESSION;
    if (D.TERMS.indexOf(term) < 0) term = 'Third Term';
    var classes = D.classes(), klass = classes.filter(function (c) { return String(c.id) === cid; })[0] || classes[0];
    if (!klass) return ui.portal(user, { heading: 'Promotion & Repeats', content: '<div class="card">Add classes before reviewing promotion.</div>' });
    var reports = D.classReports(klass, term, sess);
    var rows = reports.map(function (r) {
      var fails = r.rows.filter(function (x) { return x.r && x.r.total < 40; }).length;
      var borderline = r.rows.some(function (x) { return x.r && x.r.total >= 40 && x.r.total < 45; });
      var complete = r.missing.length === 0 && r.scored === r.offered && r.offered > 0;
      var recommendation = !complete ? 'Awaiting complete results' : (fails >= Math.ceil(r.offered / 2) ? 'Repeat' : (fails > 0 || borderline ? 'Promoted with warning' : 'Promoted'));
      var decision = D.promotionDecision(r.student.id, sess, term);
      var status = decision ? decision.status : recommendation;
      var target = decision && decision.target_class_id ? decision.target_class_id : '';
      var reason = decision ? decision.reason : '';
      var options = classes.map(function (c) { return '<option value="' + c.id + '"' + '' + '>' + esc(c.name) + '</option>'; }).join('');
      return '<tr><td>' + esc(r.student.admission_no) + '</td><td>' + esc(D.fullName(r.student)) + '</td><td>' + r.scored + '/' + r.offered + '</td><td>' + fails + '</td><td>' + (r.has_results ? r.avg : '—') + '</td><td><span class="pill">' + esc(recommendation) + '</span>' + (decision ? '<br><small class="help">Admin override: ' + esc(decision.updated_by) + '</small><br><small class="help">Student is now in ' + esc(r.student.class_name || klass.name) + '</small>' : '') + '</td><td>' +
        '<form data-handler="savePromotion" data-id="' + r.student.id + '" class="promotion-form">' +
        '<input type="hidden" name="session" value="' + esc(sess) + '">' + '<input type="hidden" name="term" value="' + esc(term) + '">' +
        '<input type="hidden" name="class_id" value="' + klass.id + '">' +
        '<select class="input" name="status" aria-label="Promotion decision"><option' + (status === 'Promoted' ? ' selected' : '') + '>Promoted</option><option' + (status === 'Promoted with warning' ? ' selected' : '') + '>Promoted with warning</option><option' + (status === 'Repeat' ? ' selected' : '') + '>Repeat</option></select>' +
        '<select class="input" name="target_class_id" aria-label="Destination class"><option value="">Automatic (next class / stay)</option>' + options + '</select>' +
        '<input class="input" name="reason" maxlength="250" placeholder="Reason for override" value="' + esc(reason) + '">' +
        '<button class="btn sm" type="submit">Save</button> ' + (decision ? '<button class="btn ghost sm" type="button" data-clear-promotion="' + r.student.id + '" data-class="' + klass.id + '" data-session="' + esc(sess) + '" data-term="' + esc(term) + '">Reset</button>' : '') +
        '</form></td></tr>';
    }).join('');
    var h = '<div class="card"><p>Promotion is assessed using Third Term results for the selected session. Students with missing subject results remain pending. A student who fails at least half of the offered subjects is recommended to repeat; fewer failures or borderline passes trigger a warning.</p>' +
      '<form class="row filter-form" method="get"><div><label class="help">Session</label><input class="input" name="session" value="' + esc(sess) + '" placeholder="2026/2027"></div><div><label class="help">Term</label><select class="input" name="term">' + D.TERMS.map(function (t) { return '<option' + (t === term ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></div><div><label class="help">Class</label><select class="input" name="class">' + classes.map(function (c) { return '<option value="' + c.id + '"' + (c.id === klass.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div><div><button class="btn" type="submit">View</button></div></form></div>' +
      '<div class="card tablewrap"><table><tr><th>Admission No.</th><th>Student</th><th>Results</th><th>Failures</th><th>Average</th><th>Automatic recommendation</th><th>Admin decision / override</th></tr>' + (rows || '<tr><td colspan="7">No students in this class.</td></tr>') + '</table></div>';
    ui.portal(user, { heading: 'Promotion & Repeats', content: h });
  }
  H.savePromotion = function (form) {
    var sid = parseInt(form.getAttribute('data-id'), 10), session = form.elements.session.value, term = form.elements.term.value, status = form.elements.status.value;
    var target = form.elements.target_class_id.value ? parseInt(form.elements.target_class_id.value, 10) : null;
    var reason = form.elements.reason.value.trim(), cid = form.elements.class_id.value;
    if (!SESSION_RE.test(session) || D.TERMS.indexOf(term) < 0 || ['Promoted', 'Promoted with warning', 'Repeat'].indexOf(status) < 0) return;
    var note = '';
    return SEA.db.write(function () {
      var st = D.student(sid);
      if (!st) return;
      var formClass = parseInt(cid, 10);
      // Destination: the admin's pick; otherwise promoted students go to the next class and repeaters stay in this one.
      var dest = target;
      if (!dest) {
        if (status === 'Repeat') dest = formClass;
        else { var nx = D.nextClass(formClass); dest = nx ? nx.id : null; if (!nx) note = ' This is the last class, so the student was not moved. Choose a destination class to move them.'; }
      }
      D.savePromotionDecision(sid, session, term, status, dest, reason, user.username, formClass);
      if (dest && D.classById(dest) && dest !== st.class_id) {
        var v = { admission_no: st.admission_no, first_name: st.first_name, last_name: st.last_name, gender: st.gender, date_of_birth: st.date_of_birth, class_id: dest, guardian_name: st.guardian_name, guardian_phone: st.guardian_phone };
        D.saveStudent(sid, v, { fromPromotion: true });
        var dc = D.classById(dest);
        note = ' ' + D.fullName(st) + ' is now in ' + dc.name + '.';
      }
      D.audit(user.username, 'promotion decision for ' + st.admission_no + ': ' + status + (dest ? ', class ' + dest : ''));
    }).then(function () { done('promotion.html?session=' + encodeURIComponent(session) + '&term=' + encodeURIComponent(term) + '&class=' + encodeURIComponent(cid), 'success', 'Promotion decision saved.' + note); });
  };
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-clear-promotion]');
    if (!btn) return;
    var sid = parseInt(btn.getAttribute('data-clear-promotion'), 10), sess = btn.getAttribute('data-session'), term = btn.getAttribute('data-term'), cls = parseInt(btn.getAttribute('data-class'), 10);
    if (!root.confirm('Restore the automatic recommendation for this student? If they were moved, they go back to this class.')) return;
    SEA.db.write(function () {
      var st = D.student(sid);
      D.clearPromotionDecision(sid, sess, term);
      if (st && cls && st.class_id !== cls && D.classById(cls)) {
        D.saveStudent(sid, { admission_no: st.admission_no, first_name: st.first_name, last_name: st.last_name, gender: st.gender, date_of_birth: st.date_of_birth, class_id: cls, guardian_name: st.guardian_name, guardian_phone: st.guardian_phone }, { fromPromotion: true });
      }
      D.audit(user.username, 'promotion override cleared for student ' + sid);
    }).then(function () { ui.navigate('promotion.html?session=' + encodeURIComponent(sess) + '&term=' + encodeURIComponent(term) + '&class=' + encodeURIComponent(cls || '')); });
  });

  /* ======================================================================= Generic form pages */
  function formCard(cfg) {
    return '<div class="card ' + (cfg.cls || 'form-card-wide') + '"><form data-handler="pageForm" data-kind="' + cfg.kind + '"' + (cfg.id ? ' data-id="' + cfg.id + '"' : '') + ' novalidate>' +
      (cfg.pre || '') + ui.formHtml(cfg.fields, cfg.values, cfg.errors) +
      '<button type="submit" class="btn">' + (cfg.save || 'Save') + '</button>' + (cfg.back ? ' ' + backBtn(cfg.back) : '') + '</form></div>';
  }
  var FORMS = {};
  H.pageForm = function (form) {
    var kind = form.getAttribute('data-kind'), id = parseInt(form.getAttribute('data-id') || '0', 10) || 0, F = FORMS[kind];
    var fields = F.fields(id), values = ui.readForm(form, fields);
    return F.submit(id, values, fields);
  };

  /* ---- student add / edit ---- */
  function studentFields() {
    return [
      { name: 'admission_no', label: 'Admission no', required: true, maxlength: 30 },
      { name: 'first_name', label: 'First name', required: true, maxlength: 60 },
      { name: 'last_name', label: 'Last name', required: true, maxlength: 60 },
      { name: 'gender', label: 'Gender', type: 'select', required: true, choices: [{ v: 'M', l: 'Male' }, { v: 'F', l: 'Female' }] },
      { name: 'date_of_birth', label: 'Date of birth', type: 'date' },
      { name: 'school_class', label: 'School class', type: 'select', required: true, choices: D.classes().map(function (c) { return { v: c.id, l: c.name }; }) },
      { name: 'guardian_name', label: 'Guardian name', maxlength: 120 },
      { name: 'guardian_phone', label: 'Guardian phone', maxlength: 20 },
      { name: 'subjects', label: 'Subjects', type: 'checks', choices: D.subjects().map(function (s) { return { v: s.id, l: s.name }; }),
        help: 'Optional. Leave empty to use every subject the class offers.', empty: 'No subjects yet.' }
    ];
  }
  FORMS.student = {
    fields: studentFields,
    render: function (id, values, errors) {
      var s = id ? D.student(id) : null;
      if (id && !s) return ui.denied(user, 404, 'That student was not found.');
      ui.portal(user, { heading: s ? 'Edit ' + D.fullName(s) : 'Add Student',
        content: formCard({ kind: 'student', id: id, fields: studentFields(), values: values, errors: errors, back: 'students.html' }) });
    },
    submit: function (id, v) {
      var e = {}, req = function (k, m) { if (!String(v[k]).trim()) (e[k] = e[k] || []).push(m || 'This field is required.'); };
      ['admission_no', 'first_name', 'last_name', 'gender', 'school_class'].forEach(function (k) { req(k); });
      v.admission_no = v.admission_no.trim(); v.first_name = v.first_name.trim(); v.last_name = v.last_name.trim();
      v.guardian_name = v.guardian_name.trim(); v.guardian_phone = v.guardian_phone.trim();
      if (v.admission_no.length > 30) (e.admission_no = e.admission_no || []).push('Ensure this value has at most 30 characters.');
      if (v.first_name.length > 60) (e.first_name = e.first_name || []).push('Ensure this value has at most 60 characters.');
      if (v.last_name.length > 60) (e.last_name = e.last_name || []).push('Ensure this value has at most 60 characters.');
      if (v.guardian_name.length > 120) (e.guardian_name = e.guardian_name || []).push('Ensure this value has at most 120 characters.');
      if (v.guardian_phone.length > 20) (e.guardian_phone = e.guardian_phone || []).push('Ensure this value has at most 20 characters.');
      if (v.gender && v.gender !== 'M' && v.gender !== 'F') e.gender = ['Select a valid choice.'];
      if (v.date_of_birth && !/^\d{4}-\d{2}-\d{2}$/.test(v.date_of_birth)) e.date_of_birth = ['Enter a valid date.'];
      if (v.school_class && !D.classById(parseInt(v.school_class, 10))) e.school_class = ['Select a valid choice.'];
      return SEA.db.write(function () {
        var clash = D.studentByAdmission(v.admission_no);
        if (v.admission_no && clash && clash.id !== id) (e.admission_no = e.admission_no || []).push('Student with this Admission no already exists.');
        if (Object.keys(e).length) return false;
        var sid = D.saveStudent(id, {
          admission_no: v.admission_no, first_name: v.first_name, last_name: v.last_name, gender: v.gender, date_of_birth: v.date_of_birth,
          class_id: parseInt(v.school_class, 10), guardian_name: v.guardian_name, guardian_phone: v.guardian_phone, subjects: ids(v.subjects)
        });
        D.audit(user.username, 'student ' + (id ? 'edited ' : 'added ') + v.admission_no);
        return sid;
      }).then(function (r) {
        if (r === false) return FORMS.student.render(id, v, e);
        done('students.html', 'success', id ? 'Student updated.' : 'Student added.');
      });
    }
  };
  function studentForm() {
    if (!adminOnly()) return;
    var raw = ui.qs().get('id'), id = idOf(raw || '') ? parseInt(raw, 10) : 0, s = id ? D.student(id) : null;
    if (raw && !s) return ui.denied(user, 404, 'That student was not found.');
    var vals = {};
    if (s) vals = { admission_no: s.admission_no, first_name: s.first_name, last_name: s.last_name, gender: s.gender, date_of_birth: s.date_of_birth || '',
      school_class: s.class_id, guardian_name: s.guardian_name, guardian_phone: s.guardian_phone, subjects: D.studentSubjectIds(id) };
    FORMS.student.render(id, vals, {});
  }

  /* ---- student CSV upload ---- */
  var CSV_COLS = ['admission_no', 'first_name', 'last_name', 'gender', 'class', 'guardian_name', 'guardian_phone'];
  function parseCsv(text) {
    var rows = [], row = [], cur = '', q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  function uploadPage(errText) {
    if (!adminOnly()) return;
    ui.portal(user, { heading: 'Upload Student Records', content: '<div class="card form-card-wide">' +
      '<p>Upload a CSV with these columns: <b>admission_no, first_name, last_name, gender, class, guardian_name, guardian_phone</b>. Existing admission numbers are updated.</p>' +
      '<p><a href="#" id="tpl">⬇️ Download template</a></p>' +
      '<form data-handler="uploadCsv"><div class="field"><label for="id_file">CSV file</label><input class="input" type="file" id="id_file" name="file" accept=".csv,text/csv" required>' +
      (errText ? '<div class="err">' + esc(errText) + '</div>' : '') + '</div><button type="submit" class="btn">Upload</button></form></div>' });
    document.getElementById('tpl').addEventListener('click', function (e) {
      e.preventDefault();
      download('students_template.csv', 'text/csv', CSV_COLS.join(',') + '\r\nSEA/2026/001,Amina,Bello,F,SS 1,Mr Bello,08012345678\r\n');
    });
  }
  function download(name, type, data) {
    var url = URL.createObjectURL(new Blob([data], { type: type })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  H.uploadCsv = function (form) {
    var f = form.elements.file.files[0];
    if (!f) return uploadPage('This field is required.');
    if (!/\.csv$/i.test(f.name)) return uploadPage('Please upload a .csv file.');
    if (f.size > 1000000) return uploadPage('File too large (max 1 MB).');
    return f.arrayBuffer().then(function (buf) {
      var text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); }
      catch (e) { return uploadPage('Could not read the file. Save it as CSV (UTF-8) and try again.'); }
      if (/\u0000/.test(text)) return uploadPage('Could not read the file. Save it as CSV (UTF-8) and try again.');
      var table = parseCsv(text).filter(function (r) { return !(r.length === 1 && r[0] === ''); });
      var head = (table.shift() || []).map(function (h) { return (h || '').trim().toLowerCase(); });
      var errors = [], added = 0, updated = 0;
      return SEA.db.write(function () {
        var classes = {};
        D.classes().forEach(function (c) { classes[c.name.toLowerCase().replace(/\s/g, '')] = c; });
        for (var n = 0; n < table.length; n++) {
          var i = n + 2;
          if (i > 2000 + 1) { errors.push('Stopped at 2000 rows; upload the rest in another file.'); break; }
          var row = {};
          head.forEach(function (h, k) { row[h] = (table[n][k] || '').trim(); });
          var cls = classes[(row['class'] || '').toLowerCase().replace(/\s/g, '')];
          var gender = ((row.gender || '').charAt(0) || '').toUpperCase();
          var adm = row.admission_no || '', fn = row.first_name || '', ln = row.last_name || '';
          var gname = row.guardian_name || '', gphone = row.guardian_phone || '', problem = null;
          if (!adm || adm.length > 30) problem = 'bad admission number';
          else if (!fn || !ln || fn.length > 60 || ln.length > 60) problem = 'bad name';
          else if (gender !== 'M' && gender !== 'F') problem = 'gender must be M or F';
          else if (!cls) problem = 'unknown class';
          else if (gname.length > 120 || gphone.length > 20) problem = 'guardian details too long';
          if (problem) { errors.push('Row ' + i + ': ' + problem); continue; }
          var ex = D.studentByAdmission(adm);
          if (ex) {
            D.saveStudent(ex.id, { admission_no: adm, first_name: fn, last_name: ln, gender: gender, date_of_birth: ex.date_of_birth,
              class_id: cls.id, guardian_name: gname, guardian_phone: gphone });
            updated++;
          } else {
            D.saveStudent(0, { admission_no: adm, first_name: fn, last_name: ln, gender: gender, class_id: cls.id, guardian_name: gname, guardian_phone: gphone });
            added++;
          }
        }
        D.audit(user.username, 'student CSV upload: ' + added + ' added, ' + updated + ' updated, ' + errors.length + ' rejected');
      }).then(function () {
        ui.flash('success', added + ' added, ' + updated + ' updated.');
        errors.slice(0, 10).forEach(function (e) { ui.flash('warning', e); });
        ui.navigate('students.html');
      });
    });
  };

  /* ======================================================================= Staff */
  function staff() {
    if (!adminOnly()) return;
    var h = '<div class="card tablewrap"><table><tr><th>Name</th><th>Username</th><th>Role</th><th>Phone</th><th>Assigned Classes</th><th>Assigned Subjects</th><th>Status</th><th></th></tr>' +
      D.users().map(function (u) {
        var adm = D.isAdmin(u);
        return '<tr><td>' + esc(D.displayName(u)) + '</td><td>' + esc(u.username) + '</td><td><span class="pill">' + (adm ? 'Admin' : 'Teacher / Staff') + '</span></td><td>' + esc(u.phone) + '</td>' +
          '<td>' + (adm ? '—' : names(D.userClasses(u.id), 'Not assigned')) + '</td><td>' + (adm ? '—' : names(D.userSubjects(u.id), 'Not assigned')) + '</td>' +
          '<td>' + (u.is_active ? 'Active' : '<b>Deactivated</b>') + '</td><td>' + (u.id !== user.id ?
            '<a class="btn ghost sm" href="staff-reset.html?id=' + u.id + '">Reset password</a> ' +
            (adm ? '' : '<a class="btn ghost sm" href="staff-assignments.html?id=' + u.id + '">Assignments</a> ') +
            '<form class="inline-form" data-handler="toggleStaff" data-id="' + u.id + '" data-confirm="' + (u.is_active ? 'Deactivate' : 'Reactivate') + ' this account?">' +
            '<button type="submit" class="btn ' + (u.is_active ? 'danger' : 'ghost') + ' sm">' + (u.is_active ? 'Deactivate' : 'Activate') + '</button></form>' : '') + '</td></tr>';
      }).join('') + '</table></div>';
    ui.portal(user, { heading: 'Staff & Admins', actions: '<a class="btn" href="staff-form.html">+ Add Staff / Admin</a>', content: h });
  }
  H.toggleStaff = function (form) {
    var id = parseInt(form.getAttribute('data-id'), 10), msg = null, type = 'success';
    return SEA.db.write(function () {
      var u = D.user(id);
      if (!u) return;
      if (u.id === user.id) { msg = "You can't deactivate your own account."; type = 'error'; return; }
      var n = D.toggleUser(id);
      D.audit(user.username, 'account ' + (n.is_active ? 'ACTIVATED' : 'DEACTIVATED') + ' ' + n.username);
      msg = n.username + ' is now ' + (n.is_active ? 'active' : 'deactivated') + '.';
    }).then(function () { done('staff.html', type, msg); });
  };

  var USERNAME_RE = /^[\w.@+-]+$/, EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function staffFields() {
    return [
      { name: 'first_name', label: 'First name', maxlength: 150 },
      { name: 'last_name', label: 'Last name', maxlength: 150 },
      { name: 'username', label: 'Username', required: true, maxlength: 150, autocomplete: 'off', help: 'Required. 150 characters or fewer. Letters, digits and @/./+/-/_ only.' },
      { name: 'email', label: 'Email address', type: 'email' },
      { name: 'phone', label: 'Phone', maxlength: 20 },
      { name: 'role', label: 'Role', type: 'select', noBlank: true, required: true, choices: [{ v: 'admin', l: 'Admin' }, { v: 'teacher', l: 'Teacher / Staff' }] },
      { name: 'subjects', label: 'Subjects', type: 'checks', choices: D.subjects().map(function (s) { return { v: s.id, l: s.name }; }), empty: 'No subjects yet.' },
      { name: 'classes', label: 'Classes', type: 'checks', choices: D.classes().map(function (c) { return { v: c.id, l: c.name }; }) }
    ];
  }
  FORMS.staff = {
    fields: staffFields,
    render: function (id, values, errors) {
      ui.portal(user, { heading: 'Add Staff / Admin', content: formCard({ kind: 'staff', fields: staffFields(), values: values, errors: errors, back: 'staff.html', pre: '<div class="msg info">Every new account starts with the default password <strong>' + esc(D.DEFAULT_PASSWORD) + '</strong>. They will be asked to change it the first time they sign in.</div>' }) });
    },
    submit: function (id, v) {
      var e = {}, push = function (k, m) { (e[k] = e[k] || []).push(m); };
      v.username = v.username.trim();
      if (!v.username) push('username', 'This field is required.');
      else if (!USERNAME_RE.test(v.username)) push('username', 'Enter a valid username. This value may contain only letters, numbers, and @/./+/-/_ characters.');
      if (v.email && !EMAIL_RE.test(v.email.trim())) push('email', 'Enter a valid email address.');
      if (v.role !== 'admin' && v.role !== 'teacher') push('role', 'Select a valid choice.');
      var check = Object.keys(e).length ? Promise.resolve(null) : A.hashPassword(D.DEFAULT_PASSWORD);   // every new account starts with the school default
      return check.then(function (hash) {
        if (!hash) return false;
        return SEA.db.write(function () {
          if (D.userByUsername(v.username)) { push('username', 'A user with that username already exists.'); return false; }
          D.addUser({ username: v.username, first_name: v.first_name.trim(), last_name: v.last_name.trim(), email: v.email.trim(), phone: v.phone.trim(),
            role: v.role, subjects: ids(v.subjects), classes: ids(v.classes) }, hash);
          D.audit(user.username, 'account created ' + v.username + ' role=' + v.role);
          return true;
        });
      }).then(function (ok) {
        if (!ok) return FORMS.staff.render(0, v, e);
        done('staff.html', 'success', 'Account created for ' + v.username + '. Their starting password is ' + D.DEFAULT_PASSWORD + ' and they will be asked to choose their own when they first sign in.');
      });
    }
  };
  function staffForm() { if (adminOnly()) FORMS.staff.render(0, { role: 'teacher' }, {}); }

  /* ---- reset someone's password ---- */
  FORMS.staffReset = {
    fields: function () { return [{ name: 'password', label: 'New temporary password', type: 'password', required: false, autocomplete: 'new-password', help: 'Leave empty to use the default password (' + D.DEFAULT_PASSWORD + '). They must change it when they next sign in.' }]; },
    render: function (id, values, errors) {
      var u = D.user(id);
      if (!u) return ui.denied(user, 404, 'That account was not found.');
      ui.portal(user, { heading: 'Reset password: ' + u.username, content: formCard({ kind: 'staffReset', id: id, fields: FORMS.staffReset.fields(), values: values, errors: errors, back: 'staff.html' }) });
    },
    submit: function (id, v) {
      var u = D.user(id), e = {};
      var useDefault = !v.password;
      if (!useDefault) { var m = A.validatePassword(v.password, u); if (m.length) e.password = m; }
      if (Object.keys(e).length) return FORMS.staffReset.render(id, v, e);
      return A.hashPassword(useDefault ? D.DEFAULT_PASSWORD : v.password).then(function (hash) {
        return SEA.db.write(function () {
          D.setPassword(id, hash, true);              // also signs them out: their old session no longer matches
          D.audit(user.username, 'password RESET for ' + u.username);
        });
      }).then(function () { done('staff.html', 'success', 'Temporary password set for ' + u.username + (useDefault ? ' (' + D.DEFAULT_PASSWORD + ')' : '') + '.'); });
    }
  };
  function staffReset() {
    if (!adminOnly()) return;
    var id = parseInt(idOf(ui.qs().get('id') || '') || '0', 10);
    if (!D.user(id)) return ui.denied(user, 404, 'That account was not found.');
    if (id === user.id) return ui.navigate('password.html');
    FORMS.staffReset.render(id, {}, {});
  }

  /* ---- assign subjects and classes to a teacher ---- */
  FORMS.staffAssign = {
    fields: function () {
      return [
        { name: 'subjects', label: 'Subjects', type: 'checks', choices: D.subjects().map(function (s) { return { v: s.id, l: s.name }; }), empty: 'No subjects yet.' },
        { name: 'classes', label: 'Classes', type: 'checks', choices: D.classes().map(function (c) { return { v: c.id, l: c.name }; }) }];
    },
    render: function (id, values, errors) {
      var u = D.user(id);
      ui.portal(user, { heading: 'Assign subjects: ' + u.username, content: formCard({ kind: 'staffAssign', id: id, fields: FORMS.staffAssign.fields(), values: values, errors: errors, back: 'staff.html' }) });
    },
    submit: function (id, v) {
      return SEA.db.write(function () {
        D.setUserLinks(id, 'user_subjects', 'subject_id', ids(v.subjects));
        D.setUserLinks(id, 'user_classes', 'class_id', ids(v.classes));
        var u = D.user(id);
        D.audit(user.username, 'subjects assigned to ' + u.username + ': ' + D.userSubjects(id).map(function (s) { return s.name; }).join(', '));
        return D.displayName(u);
      }).then(function (n) { done('staff.html', 'success', 'Subjects updated for ' + n + '.'); });
    }
  };
  function staffAssign() {
    if (!adminOnly()) return;
    var id = parseInt(idOf(ui.qs().get('id') || '') || '0', 10), u = D.user(id);
    if (!u) return ui.denied(user, 404, 'That account was not found.');
    if (D.isAdmin(u)) return done('staff.html', 'error', 'Subjects are assigned to teachers, not admins.');
    FORMS.staffAssign.render(id, { subjects: D.userSubjects(id).map(function (s) { return s.id; }), classes: D.userClasses(id).map(function (c) { return c.id; }) }, {});
  }

  /* ======================================================================= Subjects */
  function subjectFields() {
    return [
      { name: 'name', label: 'Name', required: true, maxlength: 80 },
      { name: 'classes', label: 'Classes that offer this subject', type: 'checks', choices: D.classes().map(function (c) { return { v: c.id, l: c.name }; }),
        help: 'Marks can only be entered for a class that offers the subject. Classes left unticked cannot load this subject at all.' },
      { name: 'teachers', label: 'Teachers for this subject', type: 'checks', empty: 'No teachers yet.',
        choices: D.activeTeachers().map(function (t) { return { v: t.id, l: D.displayName(t) + ' (' + t.username + ')' }; }),
        help: 'Tick as many teachers as needed (e.g. when one is leaving, tick the new one and untick the old one). Ticked teachers also get access to the classes that offer this subject.' }
    ];
  }
  FORMS.subject = {
    fields: subjectFields,
    render: function (id, values, errors) {
      if (!id) return subjects(values, errors);
      var s = D.subject(id);
      if (!s) return ui.denied(user, 404, 'That subject was not found.');
      ui.portal(user, { heading: 'Edit subject: ' + s.name, content: formCard({ kind: 'subject', id: id, fields: subjectFields(), values: values, errors: errors, back: 'subjects.html' }) });
    },
    submit: function (id, v) {
      var e = {}, name = D.titleCase(v.name.split(/\s+/).filter(Boolean).join(' '));
      if (!name) e.name = ['This field is required.'];
      else if (name.length > 80) e.name = ['Ensure this value has at most 80 characters.'];
      var shown = D.activeTeachers().map(function (t) { return t.id; });
      return SEA.db.write(function () {
        if (name && D.subjectNameTaken(name, id)) e.name = ['That subject already exists.'];
        if (Object.keys(e).length) return false;
        D.saveSubject(id, name, ids(v.classes), ids(v.teachers), shown);
        D.audit(user.username, 'subject ' + (id ? 'edited ' : 'added ') + name);
        return true;
      }).then(function (ok) {
        if (!ok) return FORMS.subject.render(id, v, e);
        done('subjects.html', 'success', id ? 'Subject updated.' : 'Subject added.');
      });
    }
  };
  function subjects(values, errors) {
    if (!adminOnly()) return;
    var list = D.subjects();
    var h = '<form class="card form-card-wide" data-handler="pageForm" data-kind="subject" novalidate>' + ui.formHtml(subjectFields(), values || {}, errors || {}) +
      '<button type="submit" class="btn">+ Add subject</button></form>' +
      '<div class="card tablewrap"><table><tr><th>Subject</th><th>Offered by</th><th>Teachers</th><th></th></tr>' +
      (list.length ? list.map(function (s) {
        var cl = D.subjectClasses(s.id), te = D.subjectTeachers(s.id);
        return '<tr><td>' + esc(s.name) + '</td><td>' + (cl.length ? names(cl) : '<span class="help">No class selected yet</span>') + '</td><td>' +
          (te.length ? te.map(function (t) { return esc(D.displayName(t)) + (t.is_active ? '' : ' (inactive)'); }).join(', ') : '<span class="help">No teacher yet</span>') + '</td>' +
          '<td class="action-right"><a class="btn ghost sm" href="subject-form.html?id=' + s.id + '">Edit</a> ' +
          '<form data-handler="deleteSubject" data-id="' + s.id + '" class="inline-form" data-confirm="Delete this subject and all its results?"><button type="submit" class="btn danger sm">Delete</button></form></td></tr>';
      }).join('') : '<tr><td colspan="4">No subjects yet. Add some above.</td></tr>') + '</table></div>';
    ui.portal(user, { heading: 'Subjects', content: h });
  }
  H.deleteSubject = function (form) {
    var id = parseInt(form.getAttribute('data-id'), 10);
    return SEA.db.write(function () {
      var s = D.subject(id);
      if (!s) return;
      D.audit(user.username, 'subject DELETED ' + s.name);
      D.deleteSubject(id);
    }).then(function () { done('subjects.html'); });
  };
  function subjectForm() {
    if (!adminOnly()) return;
    var id = parseInt(idOf(ui.qs().get('id') || '') || '0', 10), s = D.subject(id);
    if (!s) return ui.denied(user, 404, 'That subject was not found.');
    FORMS.subject.render(id, { name: s.name, classes: D.subjectClasses(id).map(function (c) { return c.id; }), teachers: D.subjectTeachers(id).map(function (t) { return t.id; }) }, {});
  }


  /* ======================================================================= Classes (admins can add new ones) */
  function classFields() {
    return [{ name: 'name', label: 'Class name', required: true, maxlength: 30, placeholder: 'e.g. SS 3 or Primary 6' },
      { name: 'section', label: 'Section', type: 'select', required: true, choices: D.SECTIONS.map(function (x) { return { v: x, l: x }; }) }];
  }
  FORMS.klass = {
    fields: classFields,
    render: function (id, values, errors) { classes(values, errors); },
    submit: function (id, v) {
      var e = {}, name = v.name.split(/\s+/).filter(Boolean).map(function (w) {
        return /^j?ss$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1);   // ss 3 -> SS 3, primary 6 -> Primary 6
      }).join(' ');
      if (!name) e.name = ['This field is required.'];
      else if (name.length > 30) e.name = ['Ensure this value has at most 30 characters.'];
      if (D.SECTIONS.indexOf(v.section) < 0) e.section = [v.section ? 'Select a valid choice.' : 'This field is required.'];
      return SEA.db.write(function () {
        if (name && D.classNameTaken(name)) e.name = ['That class already exists.'];
        if (Object.keys(e).length) return false;
        D.addClass(name, v.section);
        D.audit(user.username, 'class added ' + name);
        return true;
      }).then(function (ok) {
        if (!ok) return FORMS.klass.render(0, v, e);
        done('classes.html', 'success', 'Class added: ' + name + '.');
      });
    }
  };
  function classes(values, errors) {
    if (!adminOnly()) return;
    var h = '<form class="card form-card-wide" data-handler="pageForm" data-kind="klass" novalidate>' + ui.formHtml(classFields(), values || {}, errors || {}) +
      '<button type="submit" class="btn">+ Add class</button></form>' +
      '<div class="card"><h3 class="card-heading">All classes</h3><div class="tablewrap"><table><tr><th>Class</th><th>Section</th><th>Students</th><th></th></tr>' +
      D.stats().by_class.map(function (c) {
        return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.section) + '</td><td>' + c.n + '</td><td><a class="btn ghost sm" href="students.html?class=' + c.id + '">View</a></td></tr>';
      }).join('') + '</table></div></div>';
    ui.portal(user, { heading: 'Classes', content: h });
  }

  /* ======================================================================= Password */
  FORMS.password = {
    fields: function () {
      return [{ name: 'old_password', label: 'Old password', type: 'password', autocomplete: 'current-password', required: true },
        { name: 'new_password1', label: 'New password', type: 'password', autocomplete: 'new-password', required: true },
        { name: 'new_password2', label: 'New password confirmation', type: 'password', autocomplete: 'new-password', required: true }];
    },
    render: function (id, values, errors) {
      ui.portal(user, { heading: 'Change Password', content: formCard({ kind: 'password', cls: 'password-card', fields: FORMS.password.fields(), values: {}, errors: errors, save: 'Update password',
        pre: user.must_change_password ? '<div class="msg warning">For security, please set a new password before continuing.</div>' : '' }) });
    },
    submit: function (id, v) {
      var e = {}, push = function (k, m) { (e[k] = e[k] || []).push(m); };
      ['old_password', 'new_password1', 'new_password2'].forEach(function (k) { if (!v[k]) push(k, 'This field is required.'); });
      if (v.new_password1 && v.new_password2 && v.new_password1 !== v.new_password2) push('new_password2', "The two password entries didn't match.");
      if (v.new_password1 && !e.new_password2) A.validatePassword(v.new_password1, user).forEach(function (m) { push('new_password2', m); });
      return (v.old_password ? A.verifyPassword(v.old_password, user.password) : Promise.resolve(true)).then(function (ok) {
        if (!ok) push('old_password', 'Your old password was entered incorrectly. Please enter it again.');
        if (Object.keys(e).length) return FORMS.password.render(0, v, e);
        return A.hashPassword(v.new_password1).then(function (hash) {
          return SEA.db.write(function () { D.setPassword(user.id, hash, false); D.audit(user.username, 'password changed'); return D.user(user.id); });
        }).then(function (fresh) {
          A.setSession(fresh);                          // stay signed in, like before
          done('dashboard.html', 'success', 'Password changed.');
        });
      });
    }
  };
  function password() { FORMS.password.render(0, {}, {}); }

  /* ======================================================================= Results */
  function resultParams() {
    var p = ui.qs(), ts = termSession(p);
    return { cid: idOf(p.get('class') || ''), sid: idOf(p.get('subject') || ''), term: ts.term, session: ts.session };
  }
  function entryRows(students, existing, posted) {
    return students.map(function (s) {
      var cur = existing[s.id], vals;
      if (posted) vals = { ca1: posted['ca1_' + s.id] || '', ca2: posted['ca2_' + s.id] || '', ca3: posted['ca3_' + s.id] || '', exam: posted['exam_' + s.id] || '' };
      else if (cur) vals = { ca1: cur.ca1, ca2: cur.ca2, ca3: cur.ca3, exam: cur.exam };
      else vals = { ca1: '', ca2: '', ca3: '', exam: '' };
      var shown = D.MARKS.map(function (m) { return String(vals[m[0]]).trim(); });
      var total = shown.some(Boolean) ? shown.reduce(function (a, x) { return a + (/^[0-9]+$/.test(x) ? parseInt(x, 10) : 0); }, 0) : '';
      return { s: s, vals: vals, total: total, ver: cur ? cur.updated_at : '' };
    });
  }
  function results(extra) {
    var admin = D.isAdmin(user), P = resultParams(), classes, subs, klass = null, subject = null, rows = [], notOffered = null;
    classes = admin ? D.classes() : D.userClasses(user.id);
    subs = admin ? D.subjects() : D.userSubjects(user.id);
    if (P.cid && P.sid) {
      klass = classes.filter(function (c) { return String(c.id) === P.cid; })[0];
      subject = subs.filter(function (s) { return String(s.id) === P.sid; })[0];
      if (!klass || !subject) return ui.denied(user, 404, 'Not found.');
      if (!D.classOffersSubject(klass.id, subject.id)) { notOffered = { klass: klass, subject: subject }; klass = null; }
    }
    if (klass && subject) {
      var students = D.students('', klass.id), existing = D.resultsFor(subject.id, klass.id, P.term, P.session);
      rows = entryRows(students, existing, extra && extra.posted);
    }
    var qsTail = '?term=' + encodeURIComponent(P.term) + '&session=' + encodeURIComponent(P.session);
    var h = '<form class="card row filter-form" method="get">' +
      '<div><label class="help" for="result-class">Class</label><select id="result-class" class="input" name="class" required><option value="">Select</option>' +
      classes.map(function (c) { return '<option value="' + c.id + '"' + (P.cid === String(c.id) ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="help" for="result-subject">Subject</label><select id="result-subject" class="input" name="subject" required><option value="">Select</option>' +
      subs.map(function (s) { return '<option value="' + s.id + '" data-classes="' + D.subjectClasses(s.id).map(function (c) { return c.id; }).join(',') + '"' + (P.sid === String(s.id) ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="help" for="result-term">Term</label><select id="result-term" class="input" name="term">' +
      D.TERMS.map(function (t) { return '<option value="' + t + '"' + (P.term === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="help" for="result-session">Session</label><input id="result-session" class="input" name="session" value="' + esc(P.session) + '"></div>' +
      '<div><button type="submit" class="btn">Load</button></div></form>';
    if (notOffered) h += '<div class="card"><div class="msg error">' + esc(notOffered.klass.name) + ' does not offer ' + esc(notOffered.subject.name) + ', so no marks can be entered for it. ' + (admin ? 'To change this, tick ' + esc(notOffered.klass.name) + ' for the subject on the Subjects page.' : 'If this is wrong, ask an administrator to add the subject to the class.') + '</div></div>';
    if (klass) {
      h += '<form class="card" data-handler="saveResults" novalidate><input type="hidden" name="class" value="' + P.cid + '"><input type="hidden" name="subject" value="' + P.sid + '">' +
        '<input type="hidden" name="term" value="' + esc(P.term) + '"><input type="hidden" name="session" value="' + esc(P.session) + '">' +
        '<div class="top result-heading"><b>' + esc(klass.name) + ' · ' + esc(P.term) + ' · ' + esc(P.session) + '</b>' +
        (admin ? '<a class="btn ghost sm" target="_blank" rel="noopener" href="print.html?class=' + klass.id + '&term=' + encodeURIComponent(P.term) + '&session=' + encodeURIComponent(P.session) + '">Print whole class</a>'
          : '<span class="help">Marks for your subject only. Wrong mark? Just correct it and save (every change is recorded). Clear a row to remove a score.</span>') + '</div>' +
        '<div class="tablewrap"><table><tr><th>Student</th><th>CA1 /15</th><th>CA2 /15</th><th>CA3 /10</th><th>Exam /60</th><th>Total /100</th>' + (admin ? '<th></th>' : '') + '</tr>' +
        (rows.length ? rows.map(function (r) {
          var id = r.s.id, nm = esc(D.fullName(r.s));
          return '<tr data-row><td>' + nm + '<input type="hidden" name="ver_' + id + '" value="' + esc(r.ver) + '"></td>' +
            D.MARKS.map(function (m) {
              return '<td><input class="input" type="number" min="0" max="' + m[1] + '" name="' + m[0] + '_' + id + '" value="' + esc(r.vals[m[0]]) + '" aria-label="' + m[2] + ' for ' + nm + '"></td>';
            }).join('') + '<td><b class="tot">' + r.total + '</b></td>' +
            (admin ? '<td><a class="btn ghost sm" target="_blank" rel="noopener" href="print.html?student=' + id + '&term=' + encodeURIComponent(P.term) + '&session=' + encodeURIComponent(P.session) + '">Print</a></td>' : '') + '</tr>';
        }).join('') : '<tr><td colspan="7">No students in this class.</td></tr>') +
        '</table></div><button type="submit" class="btn" name="save" value="1">Save results</button></form>';
    }
    if (!admin && !klass) h += '<div class="card help">Select one of your assigned classes and subjects to enter or view the marks for that subject.</div>';
    ui.portal(user, { heading: admin ? 'Results' : 'Academic Records', content: h, messages: extra && extra.messages });
    filterSubjectChoices(true);
  }
  /* the Subject list on the results page only shows subjects the chosen class offers */
  function filterSubjectChoices(keep) {
    var c = document.getElementById('result-class'), s = document.getElementById('result-subject');
    if (!c || !s) return;
    var cid = c.value;
    Array.prototype.forEach.call(s.options, function (o) {
      if (!o.value) return;
      var ok = !cid || (' ' + o.getAttribute('data-classes').split(',').join(' ') + ' ').indexOf(' ' + cid + ' ') >= 0;
      o.hidden = !ok; o.disabled = !ok;
      if (!ok && o.selected && !keep) s.value = '';
    });
  }
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'result-class') filterSubjectChoices(); });
  H.saveResults = function (form) {
    var P = resultParams(), posted = {}, i, el;
    for (i = 0; i < form.elements.length; i++) { el = form.elements[i]; if (el.name) posted[el.name] = el.value; }
    return SEA.db.write(function () {
      var me = D.user(user.id), admin = D.isAdmin(me);
      var klass = D.classById(parseInt(P.cid, 10)), subject = D.subject(parseInt(P.sid, 10));
      if (!klass || !subject) return { status: 'missing' };
      if (!admin) {
        var okC = D.userClasses(me.id).some(function (c) { return c.id === klass.id; }), okS = D.userSubjects(me.id).some(function (s) { return s.id === subject.id; });
        if (!okC || !okS) return { status: 'missing' };
      }
      if (!D.classOffersSubject(klass.id, subject.id)) return { status: 'notoffered', klass: klass, subject: subject };
      var r = D.saveResults(me, klass, subject, P.term, P.session, posted);
      if (r.status === 'ok') D.audit(me.username, 'results saved ' + klass.name + ' / ' + subject.name + ' / ' + P.term + ' ' + P.session + ' (' + r.count + ' change(s))');
      r.klass = klass; r.subject = subject;
      return r;
    }).then(function (r) {
      var back = 'results.html?class=' + P.cid + '&subject=' + P.sid + '&term=' + encodeURIComponent(P.term) + '&session=' + encodeURIComponent(P.session);
      if (r.status === 'missing') return ui.denied(user, 404, 'Not found.');
      if (r.status === 'notoffered') return done(back, 'error', r.klass.name + ' does not offer ' + r.subject.name + '. Nothing was saved.');
      if (r.status === 'ok') {
        return done(back, 'success', r.count ? 'Saved ' + r.count + ' change(s) for ' + r.klass.name + ' – ' + r.subject.name + '.' : 'No changes to save.');
      }
      if (r.status === 'conflict') {
        r.conflicts.slice(0, 10).forEach(function (c) { ui.flash('error', c); });
        return done(back, 'error', 'Nothing was saved. The page now shows the latest marks – check them and enter yours again.');
      }
      var msgs = r.errors.slice(0, 10).map(function (t) { return { type: 'error', text: t }; });
      msgs.push({ type: 'error', text: r.errors.length > 10 ? '...and ' + (r.errors.length - 10) + ' more. Nothing was saved; fix these and save again.' : 'Nothing was saved. Fix the marks above and save again.' });
      results({ posted: posted, messages: msgs });
    });
  };

  /* ======================================================================= Change history */
  function history() {
    if (!adminOnly()) return;
    var q = (ui.qs().get('q') || '').trim().slice(0, 100), logs = D.history(q);
    var ACT = { created: 'Entered', updated: 'Changed', cleared: 'Cleared' };
    ui.portal(user, { heading: 'Change History', content: '<form class="card row filter-form" method="get"><div><label class="help" for="hist-q">Search</label>' +
      '<input id="hist-q" class="input" name="q" placeholder="Student, subject or teacher" value="' + esc(q) + '"></div><div><button type="submit" class="btn">Search</button></div></form>' +
      '<div class="card tablewrap"><p class="help">Every mark entered, changed or cleared, newest first (last 300). This record cannot be edited.</p><table>' +
      '<tr><th>When</th><th>By</th><th>Student</th><th>Class</th><th>Subject</th><th>Term</th><th>What</th><th>Before</th><th>After</th></tr>' +
      (logs.length ? logs.map(function (l) {
        return '<tr><td>' + ui.fmtDate(l.changed_at) + '</td><td>' + esc(l.changed_by_name) + '</td><td>' + esc(l.student_name) + '<br><span class="help">' + esc(l.admission_no) + '</span></td><td>' +
          esc(l.class_name) + '</td><td>' + esc(l.subject_name) + '</td><td>' + esc(l.term) + ' ' + esc(l.session) + '</td><td>' + (ACT[l.action] || esc(l.action)) + '</td><td>' +
          (l.old_marks ? esc(l.old_marks) : '—') + '</td><td>' + (l.new_marks ? esc(l.new_marks) : '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="9">No changes recorded yet.</td></tr>') + '</table></div>' });
  }

  /* ======================================================================= Backup & restore (the SQLite file) */
  function backup() {
    if (!adminOnly()) return;
    ui.portal(user, { heading: 'Backup & Restore', content:
      '<div class="card form-card-wide"><h3 class="card-heading">Back up the school database</h3>' +
      '<p>All school records are kept in one SQLite file inside this browser. Download a copy often, and keep it somewhere safe (a flash drive or e-mail to yourself).</p>' +
      '<button type="button" class="btn" id="dl-db">⬇️ Download backup (.sqlite)</button></div>' +
      '<div class="card form-card-wide"><h3 class="card-heading">Restore from a backup</h3>' +
      '<p>Use this to move the records to another computer or browser. <b>It replaces everything currently on this computer</b> with the file you choose.</p>' +
      '<form data-handler="restoreDb" data-confirm="Replace ALL records on this computer with the backup file? This cannot be undone.">' +
      '<div class="field"><label for="id_db">Backup file (.sqlite)</label><input class="input" type="file" id="id_db" name="file" accept=".sqlite,.db,.sqlite3" required></div>' +
      '<button type="submit" class="btn danger">Restore backup</button></form></div>' });
    document.getElementById('dl-db').addEventListener('click', function () {
      var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
      download('sky_excellent_academy_backup_' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.sqlite', 'application/octet-stream', SEA.db.exportBytes());
      SEA.db.write(function () { D.audit(user.username, 'database backup downloaded'); }).catch(function () {});
    });
  }
  H.restoreDb = function (form) {
    var f = form.elements.file.files[0];
    if (!f) return;
    return f.arrayBuffer().then(function (buf) { return SEA.db.importBytes(new Uint8Array(buf)); }).then(function () {
      // the restored file has its own accounts; sign in again with one of those
      A.clearSession();
      ui.flash('success', 'Backup restored. Please sign in again.');
      ui.navigate('login.html');
    }).catch(function (err) {
      ui.hideLoader();
      ui.flash('error', err.message);
      ui.navigate('backup.html');
    });
  };

  /* ======================================================================= Printable report sheets */

  /* The PDF is offered through real tap-able links (a tap is a genuine user action, which phone browsers require) and a Share button.
     The temporary file link is kept alive so a phone's download manager can still read it. */
  var pdfUrl = null;
  function showPdfReady(bytes, name) {
    var blob = new Blob([bytes], { type: 'application/pdf' });
    if (pdfUrl) { try { (root.URL || root.webkitURL).revokeObjectURL(pdfUrl); } catch (x) { /* ignore */ } }
    pdfUrl = (root.URL || root.webkitURL).createObjectURL(blob);
    var old = document.getElementById('pdf-ready'); if (old) old.remove();
    var kb = Math.max(1, Math.round(bytes.length / 1024)), file = null, canShare = false;
    try { file = new File([blob], name, { type: 'application/pdf' }); canShare = !!(root.navigator && navigator.canShare && navigator.canShare({ files: [file] })); } catch (x) { canShare = false; }
    var box = document.createElement('div'); box.id = 'pdf-ready'; box.className = 'pdfready';
    box.innerHTML = '<b>Your PDF is ready</b> <span class="help">' + esc(name) + ' · ' + kb + ' kB</span>' +
      '<div class="pdfactions"><a class="pdfbtn" href="' + pdfUrl + '" download="' + esc(name) + '">⬇ Save PDF</a>' +
      '<a class="pdfbtn alt" href="' + pdfUrl + '" target="_blank" rel="noopener">👁 Open PDF</a>' +
      (canShare ? '<button type="button" class="pdfbtn alt" data-share-pdf>📤 Share / Save to phone</button>' : '') + '</div>' +
      '<div class="help">On a phone: ' + (canShare ? 'tap <b>Share / Save to phone</b> (choose Files or Drive), or ' : '') + 'tap <b>Open PDF</b> and use the viewer’s download button.</div>';
    var bar = document.querySelector('.bar'); bar.parentNode.insertBefore(box, bar.nextSibling);
    var sb = box.querySelector('[data-share-pdf]');
    if (sb) sb.addEventListener('click', function () { navigator.share({ files: [file], title: name }).catch(function () { /* cancelled */ }); });
    box.scrollIntoView && box.scrollIntoView({ block: 'nearest' });
  }
  function printPage() {
    var root_ = document.getElementById('root');
    if (!D.isAdmin(user)) { root_.innerHTML = '<div class="warn" style="display:block">403 – Only admins can print results.</div>'; return; }
    var p = ui.qs(), ts = termSession(p), reports, klass = null, incomplete = 0, st = null;
    if (idOf(p.get('student') || '')) {
      st = D.student(parseInt(p.get('student'), 10));
      if (!st) { root_.innerHTML = '<div class="warn" style="display:block">Student not found.</div>'; return; }
      var all = D.classReports(D.classById(D.assessedClassId(st, ts.session)), ts.term, ts.session);
      reports = all.filter(function (r) { return r.student.id === st.id; });
      SEA.db.write(function () { D.audit(user.username, 'printed result ' + st.admission_no); }).catch(function () {});
    } else {
      klass = D.classById(parseInt(idOf(p.get('class') || '') || '0', 10));
      if (!klass) { root_.innerHTML = '<div class="warn" style="display:block">Class not found.</div>'; return; }
      reports = D.classReports(klass, ts.term, ts.session);
      incomplete = reports.filter(function (r) { return r.missing.length; }).length;
      SEA.db.write(function () { D.audit(user.username, 'printed class results ' + klass.name); }).catch(function () {});
    }
    var h = '<div class="bar"><button type="button" data-pdf>⬇ Download PDF' + (klass ? ' – all ' + reports.length + ' results (' + esc(klass.name) + ')' : '') + '</button> <button type="button" class="alt" data-print>🖨 Print</button></div>';
    if (klass && incomplete) h += '<div class="warn">' + incomplete + ' student(s) are missing scores for one or more subjects (shown as “No score recorded”). You can still print.</div>';
    if (!klass && reports[0] && reports[0].missing.length) h += '<div class="warn">Missing scores: ' + reports[0].missing.map(esc).join(', ') + '</div>';
    reports.forEach(function (r) {
      h += '<div class="sheet"><div class="head"><h1>SKY EXCELLENT ACADEMY</h1><div>Student Report Sheet · ' + esc(ts.term) + ' · ' + esc(ts.session) + ' Session</div></div>' +
        '<div class="info"><div><b>Name:</b> ' + esc(D.fullName(r.student)) + '</div><div><b>Class:</b> ' + esc(r.student.class_name) + '</div>' +
        '<div><b>Admission No:</b> ' + esc(r.student.admission_no) + '</div><div><b>Gender:</b> ' + (r.student.gender === 'M' ? 'Male' : 'Female') + '</div></div>' +
        '<table><tr><th class="subject-column">Subject</th><th>CA1<br>15</th><th>CA2<br>15</th><th>CA3<br>10</th><th>Exam<br>60</th><th>Total<br>100</th><th>Grade</th><th>Remark</th></tr>' +
        (r.rows.length ? r.rows.map(function (x) {
          return '<tr><td class="l">' + esc(x.sub.name) + '</td>' + (x.r ? '<td>' + x.r.ca1 + '</td><td>' + x.r.ca2 + '</td><td>' + x.r.ca3 + '</td><td>' + x.r.exam + '</td><td><b>' + x.r.total + '</b></td><td>' + x.r.grade + '</td><td>' + x.r.remark + '</td>'
            : '<td colspan="7" class="na">No score recorded</td>') + '</tr>';
        }).join('') : '<tr><td colspan="8">No subjects set up for this student yet.</td></tr>') + '</table>' +
        '<div class="sum"><span>Subjects: ' + r.scored + '/' + r.offered + '</span><span>Total: ' + r.total + '</span><span>Average: ' + r.avg + '</span><span>Overall Grade: ' + r.grade + '</span><span>Position: ' + r.position + ' of ' + r.class_size + '</span></div>' +
        '<div class="key">A 70–100 · B 60–69 · C 50–59 · D 45–49 · E 40–44 · F 0–39</div>' +
        '<div class="sig"><span>Class Teacher: ____________</span><span>Principal: ____________</span></div></div>';
    });
    root_.innerHTML = h;
    root_.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pdf]');
      if (!b) return;
      var label = b.textContent;
      b.disabled = true; b.textContent = 'Preparing PDF…';
      var safe = function (s) { return String(s).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); };
      var name = 'Results_' + safe(klass ? klass.name : (reports[0] ? D.fullName(reports[0].student) : 'student')) + '_' + safe(ts.term) + '_' + safe(ts.session) + '.pdf';
      SEA.pdf.reportSheets(reports, ts, 'img/logo.png').then(function (bytes) { showPdfReady(bytes, name); })
        .catch(function () { ui.flash && ui.flash('error', 'The PDF could not be made.'); })
        .then(function () { b.disabled = false; b.textContent = label; });
    });
  }

  /* ======================================================================= start-up */
  var PAGES = { dashboard: dashboard, classes: function () { classes(); }, promotion: promotionPage, students: students, 'student-form': studentForm, 'student-upload': function () { uploadPage(); },
    staff: staff, 'staff-form': staffForm, 'staff-reset': staffReset, 'staff-assignments': staffAssign, subjects: function () { subjects(); },
    'subject-form': subjectForm, results: function () { results(); }, history: history, password: password, backup: backup, print: printPage };

  function fatal(err) {
    var file = root.location.protocol === 'file:';
    document.getElementById('root').innerHTML = '<div class="center"><div class="card authcard" style="max-width:560px"><img class="login-logo" src="img/logo.png" alt="">' +
      '<h2 class="auth-heading">The school database could not start</h2>' +
      (file ? '<p>This site is open directly from a folder (<code>file://</code>). The SQLite database engine cannot load that way. Open it through a web address instead – see <b>README.md</b> (for example, run <code>python -m http.server</code> in this folder and visit <code>http://localhost:8000</code>).</p>'
        : '<p>The SQLite engine (<code>sql-wasm.js</code> and <code>sql-wasm.wasm</code>) could not be loaded. Connect to the internet once, or copy those two files into the <code>vendor</code> folder – see <b>README.md</b>.</p>') +
      '<p class="help">' + esc(err && err.message || err) + '</p></div></div>';
  }

  SEA.start = function () {
    ui.init();
    var page = document.body.getAttribute('data-page');
    if (page === 'home') return;
    SEA.db.open().then(function () {
      if (page === 'login') {
        var c = A.check();
        if (c.user) return ui.navigate('dashboard.html');
        return loginPage(c.reason === 'expired' ? 'You were signed out after 2 hours of inactivity. Please sign in again.' : '');
      }
      var chk = A.check();
      if (!chk.user) { if (chk.reason === 'expired') ui.flash('warning', 'You were signed out after 2 hours of inactivity. Please sign in again.'); return root.location.replace('login.html'); }
      user = SEA.currentUser = chk.user;
      ui.setDelay(D.isAdmin(user) ? 0 : 3000);        // teachers get the 3-second badge pause when switching pages
      if (user.must_change_password && page !== 'password') return root.location.replace('password.html');
      var fn = PAGES[page];
      if (fn) fn();
    }).catch(fatal);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', SEA.start); else SEA.start();
})(window);
