/* Sky Excellent Academy: tiny PDF writer for report sheets.
   No libraries and no internet needed: it writes a real A4 PDF (vector text and lines, optional logo) in the browser. */
(function (root) {
  'use strict';
  var SEA = root.SEA = root.SEA || {};

  // Standard Helvetica / Helvetica-Bold character widths (1000 units per em), characters 32..126
  var WR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  var WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  var SPECIAL = { 0x2013: 0x96, 0x2014: 0x97, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2026: 0x85, 0x20AC: 0x80 };

  function code(ch) {
    var c = ch.charCodeAt(0);
    if (c >= 32 && c <= 126) return c;
    if (SPECIAL[c]) return SPECIAL[c];
    if (c >= 160 && c <= 255) return c;
    return 63; // ?
  }
  function widthOf(s, size, bold) {
    var w = 0, t = bold ? WB : WR;
    for (var i = 0; i < s.length; i++) { var c = code(s[i]); w += (c >= 32 && c <= 126) ? t[c - 32] : 556; }
    return w * size / 1000;
  }
  function esc(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = code(s[i]);
      if (c === 40 || c === 41 || c === 92) out += '\\' + String.fromCharCode(c);
      else if (c < 32 || c > 126) out += '\\' + ('00' + c.toString(8)).slice(-3);
      else out += String.fromCharCode(c);
    }
    return out;
  }
  function n(v) { return (Math.round(v * 100) / 100).toString(); }
  function rgb(hex) { return [parseInt(hex.substr(0, 2), 16) / 255, parseInt(hex.substr(2, 2), 16) / 255, parseInt(hex.substr(4, 2), 16) / 255].map(n).join(' '); }

  var PW = 595.28, PH = 841.89;

  function Doc() { this.pages = []; this.cur = null; this.logo = null; }
  Doc.prototype.addPage = function () { this.cur = []; this.pages.push(this.cur); return this; };
  Doc.prototype.fillRect = function (x, y, w, h, hex) { this.cur.push(rgb(hex) + ' rg ' + n(x) + ' ' + n(PH - y - h) + ' ' + n(w) + ' ' + n(h) + ' re f'); };
  Doc.prototype.line = function (x1, y1, x2, y2, wd, hex) { this.cur.push(rgb(hex || '000000') + ' RG ' + n(wd || 0.5) + ' w ' + n(x1) + ' ' + n(PH - y1) + ' m ' + n(x2) + ' ' + n(PH - y2) + ' l S'); };
  Doc.prototype.strokeRect = function (x, y, w, h, wd, hex) { this.cur.push(rgb(hex || '000000') + ' RG ' + n(wd || 0.5) + ' w ' + n(x) + ' ' + n(PH - y - h) + ' ' + n(w) + ' ' + n(h) + ' re S'); };
  // text: baseline at y; align 'l' | 'c' | 'r' relative to x (c/r) or box
  Doc.prototype.text = function (s, x, y, o) {
    o = o || {}; var size = o.size || 10, bold = !!o.bold, w = widthOf(s, size, bold);
    if (o.align === 'c') x = x - w / 2; else if (o.align === 'r') x = x - w;
    this.cur.push('BT ' + rgb(o.color || '000000') + ' rg /' + (o.italic ? 'F3' : bold ? 'F2' : 'F1') + ' ' + n(size) + ' Tf ' + n(x) + ' ' + n(PH - y) + ' Td (' + esc(s) + ') Tj ET');
  };
  Doc.prototype.image = function (x, y, w, h) { if (this.logo) this.cur.push('q ' + n(w) + ' 0 0 ' + n(h) + ' ' + n(x) + ' ' + n(PH - y - h) + ' cm /Im1 Do Q'); };

  Doc.prototype.build = function () {
    var self = this, parts = [], len = 0, offs = [];
    function put(s) { var b = typeof s === 'string' ? latin1(s) : s; parts.push(b); len += b.length; }
    function latin1(s) { var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; }
    function obj(id, body) { offs[id] = len; put(id + ' 0 obj\n' + body + '\nendobj\n'); }
    var np = this.pages.length, hasImg = !!this.logo;
    // ids: 1 catalog, 2 pages, 3-6 fonts, 7 image, then page/content pairs
    var first = 8, kids = [];
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    for (var i = 0; i < np; i++) kids.push((first + i * 2) + ' 0 R');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + np + ' >>');
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
    obj(6, '<< /Producer (Sky Excellent Academy) /Title (Student report sheets) >>');
    if (hasImg) {
      offs[7] = len;
      put('7 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + this.logo.w + ' /Height ' + this.logo.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + this.logo.bytes.length + ' >>\nstream\n');
      put(this.logo.bytes); put('\nendstream\nendobj\n');
    } else obj(7, '<< >>');
    this.pages.forEach(function (cmds, i) {
      var pid = first + i * 2, cid = pid + 1, stream = cmds.join('\n');
      obj(pid, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + n(PW) + ' ' + n(PH) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>' + (hasImg ? ' /XObject << /Im1 7 0 R >>' : '') + ' >> /Contents ' + cid + ' 0 R >>');
      obj(cid, '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
    });
    var total = first + np * 2, xref = len;
    var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var k = 1; k < total; k++) x += ('0000000000' + (offs[k] || 0)).slice(-10) + ' 00000 n \n';
    put(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    var out = new Uint8Array(len), p = 0;
    parts.forEach(function (b) { out.set(b, p); p += b.length; });
    return out;
  };

  /* Load the school logo as a JPEG for the PDF; resolves null when it cannot be loaded. */
  function loadLogo(src) {
    return new Promise(function (resolve) {
      try {
        var img = new Image();
        img.onload = function () {
          try {
            var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
            var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
            var b64 = c.toDataURL('image/jpeg', 0.92).split(',')[1], bin = atob(b64), b = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
            resolve({ bytes: b, w: c.width, h: c.height });
          } catch (e) { resolve(null); }
        };
        img.onerror = function () { resolve(null); };
        img.src = src;
      } catch (e) { resolve(null); }
    });
  }

  var BLUE = '2563EB', HEAD = 'E8EEFC', GREY = '777777';
  var COLS = [{ w: 150, h: 'Subject', a: 'l' }, { w: 40, h: 'CA1', s: '15' }, { w: 40, h: 'CA2', s: '15' }, { w: 40, h: 'CA3', s: '10' }, { w: 45, h: 'Exam', s: '60' }, { w: 45, h: 'Total', s: '100' }, { w: 45, h: 'Grade' }, { w: 110, h: 'Remark' }];
  var L = 40, TW = 515;

  function sheet(doc, r, ts, genderWord, hasLogo) {
    doc.addPage();
    var y = 40;
    if (hasLogo) doc.image(PW / 2 - 24, y, 48, 48);
    y += hasLogo ? 66 : 20;
    doc.text('SKY EXCELLENT ACADEMY', PW / 2, y, { size: 21, bold: true, color: BLUE, align: 'c' });
    y += 17;
    doc.text('Student Report Sheet  \u2022  ' + ts.term + '  \u2022  ' + ts.session + ' Session', PW / 2, y, { size: 10.5, align: 'c' });
    y += 9; doc.line(L, y, L + TW, y, 1.6, BLUE); doc.line(L, y + 3, L + TW, y + 3, 0.6, BLUE);
    y += 26;
    var info = [['Name:', r.student.first_name + ' ' + r.student.last_name], ['Class:', r.student.class_name || ''], ['Admission No:', r.student.admission_no], ['Gender:', genderWord]];
    for (var i = 0; i < 4; i++) {
      var cx = L + (i % 2) * 270, cy = y + Math.floor(i / 2) * 18;
      doc.text(info[i][0], cx, cy, { size: 10.5, bold: true });
      doc.text(info[i][1], cx + widthOf(info[i][0], 10.5, true) + 5, cy, { size: 10.5 });
    }
    y += 36 + 8;
    // table
    function header() {
      doc.fillRect(L, y, TW, 30, HEAD);
      var x = L;
      COLS.forEach(function (c) {
        doc.strokeRect(x, y, c.w, 30, 0.6, '444444');
        var mid = x + c.w / 2;
        if (c.a === 'l') doc.text(c.h, x + 6, y + 18, { size: 9.5, bold: true });
        else if (c.s) { doc.text(c.h, mid, y + 12, { size: 9.5, bold: true, align: 'c' }); doc.text(c.s, mid, y + 24, { size: 9.5, bold: true, align: 'c' }); }
        else doc.text(c.h, mid, y + 18, { size: 9.5, bold: true, align: 'c' });
        x += c.w;
      });
      y += 30;
    }
    header();
    var RH = 19;
    if (!r.rows.length) {
      doc.strokeRect(L, y, TW, RH, 0.6, '444444'); doc.text('No subjects set up for this student yet.', L + TW / 2, y + 13, { size: 9.5, align: 'c' }); y += RH;
    }
    r.rows.forEach(function (row) {
      if (y + RH > PH - 190) { doc.addPage(); y = 50; header(); }
      var x = L;
      COLS.forEach(function (c) { doc.strokeRect(x, y, c.w, RH, 0.6, '444444'); x += c.w; });
      doc.text(row.sub.name, L + 6, y + 13, { size: 9.5 });
      if (row.r) {
        var vals = [row.r.ca1, row.r.ca2, row.r.ca3, row.r.exam, row.r.total, row.r.grade, row.r.remark], xx = L + COLS[0].w;
        vals.forEach(function (v, k) { var c = COLS[k + 1]; doc.text(String(v), xx + c.w / 2, y + 13, { size: 9.5, align: 'c', bold: k === 4 }); xx += c.w; });
      } else {
        doc.fillRect(L + COLS[0].w + 0.5, y + 0.5, TW - COLS[0].w - 1, RH - 1, 'FFFFFF');
        doc.text('No score recorded', L + COLS[0].w + (TW - COLS[0].w) / 2, y + 13, { size: 9.5, italic: true, color: GREY, align: 'c' });
      }
      y += RH;
    });
    y += 22;
    if (y > PH - 120) { doc.addPage(); y = 60; }
    var sums = ['Subjects: ' + r.scored + '/' + r.offered, 'Total: ' + r.total, 'Average: ' + r.avg, 'Overall Grade: ' + r.grade, 'Position: ' + r.position + ' of ' + r.class_size];
    var sw = sums.map(function (s) { return widthOf(s, 10, true); }), free = (TW - sw.reduce(function (a, b) { return a + b; }, 0)) / (sums.length - 1), sx = L;
    sums.forEach(function (s, k) { doc.text(s, sx, y, { size: 10, bold: true }); sx += sw[k] + free; });
    y += 20;
    doc.text('A 70-100  \u2022  B 60-69  \u2022  C 50-59  \u2022  D 45-49  \u2022  E 40-44  \u2022  F 0-39', L, y, { size: 8.5, color: '444444' });
    y += 54;
    doc.text('Class Teacher: ____________________', L, y, { size: 10 });
    doc.text('Principal: ____________________', L + TW, y, { size: 10, align: 'r' });
  }

  /* reports: array from SEA.data.classReports; ts: {term, session}. Resolves to Uint8Array (a PDF file). */
  SEA.pdf = {
    widthOf: widthOf,
    reportSheets: function (reports, ts, logoSrc) {
      return loadLogo(logoSrc || 'img/logo.png').then(function (logo) {
        var doc = new Doc(); doc.logo = logo;
        if (!reports.length) { doc.addPage(); doc.text('No students to print.', PW / 2, 200, { size: 14, align: 'c' }); }
        reports.forEach(function (r) { sheet(doc, r, ts, r.student.gender === 'M' ? 'Male' : 'Female', !!logo); });
        return doc.build();
      });
    },
    download: function (bytes, filename) {
      var blob = new Blob([bytes], { type: 'application/pdf' }), url = (root.URL || root.webkitURL).createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none'; document.body.appendChild(a); a.click();
      setTimeout(function () { document.body.removeChild(a); (root.URL || root.webkitURL).revokeObjectURL(url); }, 4000);
    }
  };
})(window);
