/* ==========================================================================
   Sky Excellent Academy - page furniture: layout, loading screen, forms
   (the loading screen / back button / refresh badge behave exactly as before)
   ========================================================================== */
(function (root) {
  'use strict';
  var SEA = root.SEA = root.SEA || {};
  var FLASH_KEY = 'sea_flash';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }[c];
    });
  }
  function qs() { return new URLSearchParams(root.location.search); }
  function fmtDate(iso) {                       // 14 Dec 2026 15:32
    var d = new Date(iso); if (isNaN(d)) return '';
    var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getDate()) + ' ' + M[d.getMonth()] + ' ' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function flash(type, text) {
    var list = [];
    try { list = JSON.parse(root.sessionStorage.getItem(FLASH_KEY) || '[]'); } catch (e) { list = []; }
    list.push({ type: type, text: text });
    try { root.sessionStorage.setItem(FLASH_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ }
  }
  function takeFlash() {
    var list = [];
    try { list = JSON.parse(root.sessionStorage.getItem(FLASH_KEY) || '[]'); root.sessionStorage.removeItem(FLASH_KEY); } catch (e) { list = []; }
    return list;
  }

  /* ---------------- loading screen (school badge) ---------------- */
  var delay = 0, overlay = null, busy = false;
  function showLoader() {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'page-loader';
      overlay.setAttribute('role', 'status');
      var icon = document.querySelector('link[rel~="icon"]');
      if (icon) {
        var img = document.createElement('img');
        img.src = icon.href; img.alt = ''; img.className = 'page-loader-logo';
        overlay.appendChild(img);
      }
      var t = document.createElement('p');
      t.textContent = 'Loading…';
      overlay.appendChild(t);
      document.body.appendChild(overlay);
    }
    overlay.classList.add('show');
  }
  function hideLoader() { busy = false; if (overlay) overlay.classList.remove('show'); }
  function go(action) {
    if (busy) return;
    busy = true;
    showLoader();
    setTimeout(action, delay);
    setTimeout(hideLoader, delay + 8000);
  }
  root.addEventListener('pageshow', hideLoader);

  function bindGlobal() {
    document.addEventListener('click', function (e) {
      var back = e.target.closest('[data-back]');
      if (back) {
        e.preventDefault();
        go(function () {
          if (root.history.length > 1) root.history.back();
          else root.location.assign(back.getAttribute('data-dashboard') || 'dashboard.html');
        });
        return;
      }
      if (e.target.closest('[data-toggle-side]')) document.getElementById('side').classList.toggle('open');
      if (e.target.closest('[data-print]')) root.print();
      if (e.target.closest('[data-logout]')) {
        e.preventDefault();
        var u = SEA.currentUser;
        SEA.auth.clearSession();
        SEA.db.write(function () { SEA.data.audit(u ? u.username : 'anonymous', 'logout'); }).catch(function () {}).then(function () {
          root.location.assign('index.html');
        });
        return;
      }
      if (e.target.closest('[data-refresh]')) {
        e.preventDefault();
        go(function () { root.location.reload(); });
        return;
      }
      var a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(href)) return;
      if (a.origin !== root.location.origin || /\.csv(\?|$)/i.test(href)) return;
      e.preventDefault();
      go(function () { root.location.assign(a.href); });
    });

    document.addEventListener('submit', function (e) {
      var f = e.target, m = f.getAttribute('data-confirm');
      if (m && !root.confirm(m)) { e.preventDefault(); return; }
      var h = f.getAttribute('data-handler');
      if (h && SEA.handlers && SEA.handlers[h]) {
        e.preventDefault();
        showLoader();
        Promise.resolve().then(function () { return SEA.handlers[h](f); })
          .catch(function (err) { root.console.error(err); flash('error', 'Something went wrong: ' + (err && err.message || err)); root.location.reload(); })
          .then(function () { /* the handler navigates or re-renders; hide when it is done */ if (!SEA._navigating) hideLoader(); });
        return;
      }
      if (f.target === '_blank') return;
      showLoader();
      setTimeout(hideLoader, 10000);
    });
  }

  /* live totals on the marks table (same as before) */
  function bindRows(scope) {
    (scope || document).querySelectorAll('[data-row]').forEach(function (tr) {
      var ins = tr.querySelectorAll('input[type=number]'), t = tr.querySelector('.tot');
      ins.forEach(function (i) {
        i.addEventListener('input', function () {
          if (+i.value > +i.max) i.value = i.max;
          if (+i.value < 0) i.value = 0;
          var s = 0; ins.forEach(function (x) { s += (+x.value || 0); });
          t.textContent = s;
        });
      });
    });
  }

  function navigate(url) { SEA._navigating = true; showLoader(); root.location.assign(url); }

  /* ---------------- portal layout ---------------- */
  function sidebar(user) {
    var admin = SEA.data.isAdmin(user);
    var h = '<a class="logo" href="index.html">☁️ Sky Excellent Academy</a>' +
      '<a href="dashboard.html">🏠 Dashboard</a>' +
      '<a href="results.html">' + (admin ? '📝 Results' : '📝 My Subject Records') + '</a>';
    if (admin) {
      h += '<a href="students.html">🎒 Students</a><a href="classes.html">🏫 Classes</a><a href="history.html">🕒 Change History</a>' +
        '<a href="staff.html">👩‍🏫 Staff &amp; Admins</a><a href="subjects.html">📖 Subjects</a>' +
        '<a href="student-upload.html">⬆️ Upload Students</a><a href="promotion.html">🎓 Promotion &amp; Repeats</a><a href="backup.html">💾 Backup &amp; Restore</a>';
    }
    h += '<a href="password.html">🔑 Password</a>' +
      '<div class="who">' + esc(SEA.data.displayName(user)) + '<br><span class="pill">' + (admin ? 'Admin' : 'Teacher / Staff') + '</span>' +
      '<div class="logout-form"><button type="button" class="btn ghost sm logout-button" data-logout>Log out</button></div></div>';
    return h;
  }

  /* opts: heading, actions (html), content (html) */
  function portal(user, opts) {
    var msgs = takeFlash().map(function (m) { return '<div class="msg ' + esc(m.type) + '">' + esc(m.text) + '</div>'; }).join('');
    (opts.messages || []).forEach(function (m) { msgs += '<div class="msg ' + esc(m.type) + '">' + esc(m.text) + '</div>'; });
    if (SEA.storageBlocked) msgs += '<div class="msg warning">Your browser is not allowing this site to save data. Use Backup &amp; Restore often, or allow site storage.</div>';
    document.getElementById('root').innerHTML =
      '<div class="shell"><aside class="side" id="side">' + sidebar(user) + '</aside><main class="main"><div class="top"><div class="top-left">' +
      '<button class="burger" type="button" data-toggle-side aria-label="Open menu">☰</button>' +
      '<button class="back-btn" type="button" data-back data-dashboard="dashboard.html" aria-label="Go back" title="Go back">← Back</button>' +
      '<h1>' + esc(opts.heading) + '</h1></div><div class="topright">' + (opts.actions || '') +
      '<a href="" class="logo-badge" data-refresh title="Refresh page" aria-label="Refresh page"><img src="img/logo-icon.png" alt="Sky Excellent Academy logo"></a>' +
      '</div></div>' + msgs + '<div id="content">' + (opts.content || '') + '</div><footer class="portal-credit">© Z3RO Technology Hub</footer></main></div>';
    bindRows(document);
  }

  function denied(user, code, text) {
    portal(user, { heading: code === 403 ? 'Forbidden' : 'Not found',
      content: '<div class="card notfound"><h3 class="card-heading">' + code + '</h3><p>' + esc(text) + '</p><a class="btn" href="dashboard.html">Back to dashboard</a></div>' });
  }

  /* ---------------- tiny form kit (renders like the original Django forms) ---------------- */
  /* field: {name,label,type,required,help,choices:[{v,l}],maxlength,autocomplete,placeholder} */
  function fieldHtml(f, value, errs) {
    var id = 'id_' + f.name, h = '<div class="field"><label for="' + id + '">' + esc(f.label) + '</label>', v = value == null ? '' : value;
    if (f.type === 'select') {
      h += '<select class="input" id="' + id + '" name="' + f.name + '"' + (f.required ? ' required' : '') + '>' +
        (f.noBlank ? '' : '<option value="">---------</option>') +
        f.choices.map(function (c) { return '<option value="' + esc(c.v) + '"' + (String(v) === String(c.v) ? ' selected' : '') + '>' + esc(c.l) + '</option>'; }).join('') + '</select>';
    } else if (f.type === 'checks') {
      var sel = (value || []).map(String);
      h += '<div class="checks" id="' + id + '">' + (f.choices.length ? f.choices.map(function (c, i) {
        return '<label for="' + id + '_' + i + '"><input type="checkbox" name="' + f.name + '" id="' + id + '_' + i + '" value="' + esc(c.v) + '"' +
          (sel.indexOf(String(c.v)) >= 0 ? ' checked' : '') + '> ' + esc(c.l) + '</label>';
      }).join('') : '<span class="help">' + esc(f.empty || 'Nothing to choose yet.') + '</span>') + '</div>';
    } else {
      h += '<input class="input" id="' + id + '" name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' +
        (f.required ? ' required' : '') + (f.maxlength ? ' maxlength="' + f.maxlength + '"' : '') +
        (f.autocomplete ? ' autocomplete="' + f.autocomplete + '"' : '') + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>';
    }
    if (f.help) h += '<div class="help">' + esc(f.help) + '</div>';
    (errs || []).forEach(function (e) { h += '<div class="err">' + esc(e) + '</div>'; });
    return h + '</div>';
  }
  function formHtml(fields, values, errors) {
    errors = errors || {}; values = values || {};
    var top = (errors.__all__ || []).map(function (e) { return '<div class="msg error">' + esc(e) + '</div>'; }).join('');
    return top + fields.map(function (f) { return fieldHtml(f, values[f.name], errors[f.name]); }).join('');
  }
  function readForm(form, fields) {
    var out = {};
    fields.forEach(function (f) {
      if (f.type === 'checks') out[f.name] = Array.prototype.map.call(form.querySelectorAll('input[name="' + f.name + '"]:checked'), function (i) { return i.value; });
      else { var el = form.elements[f.name]; out[f.name] = el ? el.value : ''; }
    });
    return out;
  }

  /* ---------------- start-up ---------------- */
  SEA.ui = {
    esc: esc, qs: qs, fmtDate: fmtDate, flash: flash, takeFlash: takeFlash, portal: portal, denied: denied,
    formHtml: formHtml, readForm: readForm, bindRows: bindRows, navigate: navigate,
    showLoader: showLoader, hideLoader: hideLoader,
    setDelay: function (ms) { delay = ms; },
    init: function () { bindGlobal(); }
  };
  SEA.handlers = SEA.handlers || {};
})(window);
