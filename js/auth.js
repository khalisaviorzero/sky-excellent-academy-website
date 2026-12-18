/* ==========================================================================
   Sky Excellent Academy - sign-in, passwords and sessions (all in the browser)
   ========================================================================== */
(function (root) {
  'use strict';
  var SEA = root.SEA = root.SEA || {};

  var SESSION_KEY = 'sea_session', LOCK_KEY = 'sea_locks';
  var IDLE_MS = 2 * 60 * 60 * 1000;           // auto logout after 2 hours of inactivity
  var LOCK_MS = 15 * 60 * 1000, MAX_USER_FAILS = 5, MAX_TOTAL_FAILS = 100;
  var ITER_FAST = 150000, ITER_SLOW = 10000;  // slow = pure-JS fallback when WebCrypto is unavailable (plain http)

  /* ---------- pure JS SHA-256 / PBKDF2 (used only if crypto.subtle is missing, e.g. http on a LAN address) ---------- */
  var K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
    0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
    0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(data) {
    var h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    var l = data.length, padded = new Uint8Array(((l + 9 + 63) >> 6) << 6), w = new Uint32Array(64), i, j;
    padded.set(data); padded[l] = 0x80;
    var bits = l * 8, n = padded.length;
    padded[n - 4] = bits >>> 24; padded[n - 3] = bits >>> 16; padded[n - 2] = bits >>> 8; padded[n - 1] = bits;
    for (i = 0; i < n; i += 64) {
      for (j = 0; j < 16; j++) w[j] = (padded[i + j * 4] << 24) | (padded[i + j * 4 + 1] << 16) | (padded[i + j * 4 + 2] << 8) | padded[i + j * 4 + 3];
      for (j = 16; j < 64; j++) {
        var a0 = w[j - 15], a1 = w[j - 2];
        var s0 = ((a0 >>> 7) | (a0 << 25)) ^ ((a0 >>> 18) | (a0 << 14)) ^ (a0 >>> 3);
        var s1 = ((a1 >>> 17) | (a1 << 15)) ^ ((a1 >>> 19) | (a1 << 13)) ^ (a1 >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (j = 0; j < 64; j++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var t1 = (hh + S1 + ((e & f) ^ (~e & g)) + K[j] + w[j]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) { out[i * 4] = h[i] >>> 24; out[i * 4 + 1] = h[i] >>> 16; out[i * 4 + 2] = h[i] >>> 8; out[i * 4 + 3] = h[i]; }
    return out;
  }
  function hmac(key, msg) {
    if (key.length > 64) key = sha256(key);
    var ipad = new Uint8Array(64 + msg.length), opad = new Uint8Array(96), i;
    for (i = 0; i < 64; i++) { var k = key[i] || 0; ipad[i] = k ^ 0x36; opad[i] = k ^ 0x5c; }
    ipad.set(msg, 64);
    opad.set(sha256(ipad), 64);
    return sha256(opad);
  }
  function pbkdf2Js(pw, salt, iter) {
    var s = new Uint8Array(salt.length + 4);
    s.set(salt); s[salt.length + 3] = 1;
    var u = hmac(pw, s), t = new Uint8Array(u), i, j;
    for (i = 1; i < iter; i++) { u = hmac(pw, u); for (j = 0; j < 32; j++) t[j] ^= u[j]; }
    return t;
  }
  function pbkdf2(pwText, salt, iter) {
    var enc = new TextEncoder().encode(pwText);
    if (root.crypto && root.crypto.subtle) {
      return root.crypto.subtle.importKey('raw', enc, 'PBKDF2', false, ['deriveBits']).then(function (key) {
        return root.crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, key, 256);
      }).then(function (bits) { return new Uint8Array(bits); });
    }
    return new Promise(function (res) { setTimeout(function () { res(pbkdf2Js(enc, salt, iter)); }, 20); });
  }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function unb64(t) { var s = atob(t), o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }

  var Auth = SEA.auth = {
    _pbkdf2Js: pbkdf2Js,
    _pbkdf2: pbkdf2,

    hashPassword: function (pw) {
      var salt = root.crypto.getRandomValues(new Uint8Array(16));
      var iter = (root.crypto && root.crypto.subtle) ? ITER_FAST : ITER_SLOW;
      return pbkdf2(pw, salt, iter).then(function (h) { return 'pbkdf2_sha256$' + iter + '$' + b64(salt) + '$' + b64(h); });
    },
    verifyPassword: function (pw, stored) {
      var p = String(stored).split('$');
      if (p.length !== 4 || p[0] !== 'pbkdf2_sha256') return Promise.resolve(false);
      return pbkdf2(pw, unb64(p[2]), parseInt(p[1], 10)).then(function (h) { return b64(h) === p[3]; });
    },

    /* ---------- password rules (same four rules as the original portal) ---------- */
    COMMON: ('password,password1,password12,password123,password1234,12345678,123456789,1234567890,qwertyui,qwerty123,qwertyuiop,' +
      'iloveyou,11111111,00000000,87654321,abc12345,abcd1234,abcdefgh,admin123,admin1234,administrator,welcome1,welcome123,letmein1,' +
      'football,baseball,superman,princess,sunshine,trustno1,passw0rd,p@ssw0rd,p@ssword,monkey12,dragon12,master12,login123,test1234,' +
      'changeme,changeme1,school123,teacher123,student123,skyacademy,skyexcellent,nigeria1,nigeria123,lagos123,12341234,11223344,' +
      'asdfghjk,asdf1234,zxcvbnm1,1q2w3e4r,1qaz2wsx,qazwsxedc,google123,whatever,shadow12,michael1,jennifer,computer,internet').split(','),

    validatePassword: function (pw, who) {
      var errs = [], low = pw.toLowerCase();
      if (pw.length < 8) errs.push('This password is too short. It must contain at least 8 characters.');
      if (Auth.COMMON.indexOf(low) >= 0) errs.push('This password is too common.');
      if (/^[0-9]+$/.test(pw)) errs.push('This password is entirely numeric.');
      if (who) {
        [['username', 'username'], ['first_name', 'first name'], ['last_name', 'last name'], ['email', 'email address']].some(function (a) {
          var v = who[a[0]];
          if (!v) return false;
          var parts = String(v).split(/\W+/).concat([String(v)]);
          return parts.some(function (part) {
            if (!part) return false;
            if (quickRatio(low, part.toLowerCase()) >= 0.7) { errs.push('The password is too similar to the ' + a[1] + '.'); return true; }
            return false;
          });
        });
      }
      return errs;
    },

    /* ---------- sessions ---------- */
    stamp: function (user) { return String(user.password).slice(-14); },
    setSession: function (user) {
      root.localStorage.setItem(SESSION_KEY, JSON.stringify({ uid: user.id, stamp: Auth.stamp(user), last: Date.now() }));
    },
    clearSession: function () { try { root.localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ } },
    /* -> { user } or { reason } */
    check: function () {
      var s;
      try { s = JSON.parse(root.localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { s = null; }
      if (!s) return { reason: 'none' };
      if (Date.now() - s.last > IDLE_MS) { Auth.clearSession(); return { reason: 'expired' }; }
      var u = SEA.data.user(s.uid);
      if (!u || !u.is_active || Auth.stamp(u) !== s.stamp) { Auth.clearSession(); return { reason: 'none' }; }
      s.last = Date.now();                                    // the 2-hour timer restarts on every page
      try { root.localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
      return { user: u };
    },

    /* ---------- login with lockout: 5 wrong tries for one username = 15 minutes; 100 in total = 15 minutes ---------- */
    _locks: function () { try { return JSON.parse(root.localStorage.getItem(LOCK_KEY) || '{}'); } catch (e) { return {}; } },
    _saveLocks: function (l) { try { root.localStorage.setItem(LOCK_KEY, JSON.stringify(l)); } catch (e) { /* ignore */ } },
    _live: function (rec) { return rec && (Date.now() - rec.start) < LOCK_MS ? rec : null; },
    isBlocked: function (username) {
      var l = Auth._locks(), u = Auth._live((l.u || {})[username.toLowerCase()]), t = Auth._live(l.all);
      return (u && u.n >= MAX_USER_FAILS) || (t && t.n >= MAX_TOTAL_FAILS);
    },
    _fail: function (username) {
      var l = Auth._locks(), k = username.toLowerCase().slice(0, 150);
      l.u = l.u || {};
      var u = Auth._live(l.u[k]) || { n: 0, start: Date.now() };
      u.n++; l.u[k] = u;
      var t = Auth._live(l.all) || { n: 0, start: Date.now() };
      t.n++; l.all = t;
      Auth._saveLocks(l);
    },
    _ok: function (username) {
      var l = Auth._locks();
      if (l.u) delete l.u[username.toLowerCase()];
      Auth._saveLocks(l);
    },

    /* -> Promise<{user}|{error}> */
    login: function (username, password) {
      username = String(username || '').trim();
      if (Auth.isBlocked(username)) {
        return SEA.db.write(function () { SEA.data.audit('anonymous', 'login BLOCKED (too many failures) username=' + username); })
          .then(function () { return { error: 'Too many failed attempts. Please wait 15 minutes and try again.' }; });
      }
      var u = SEA.data.userByUsername(username);
      var check = (u && u.is_active) ? Auth.verifyPassword(password, u.password) : Auth.verifyPassword(password, 'x$0$AA==$AA==').then(function () { return false; });
      return check.then(function (ok) {
        if (!ok) {
          Auth._fail(username);
          return SEA.db.write(function () { SEA.data.audit('anonymous', 'login FAILED username=' + username); })
            .then(function () { return { error: 'Please enter a correct username and password. Note that both fields may be case-sensitive.' }; });
        }
        Auth._ok(username);
        Auth.setSession(u);
        return SEA.db.write(function () { SEA.data.audit(u.username, 'login'); }).then(function () { return { user: u }; });
      });
    }
  };

  function quickRatio(a, b) {             // same measure Django uses for "too similar"
    if (!a.length && !b.length) return 1;
    var ca = {}, m = 0, i;
    for (i = 0; i < a.length; i++) ca[a[i]] = (ca[a[i]] || 0) + 1;
    for (i = 0; i < b.length; i++) if (ca[b[i]] > 0) { ca[b[i]]--; m++; }
    return 2 * m / (a.length + b.length);
  }
})(window);
