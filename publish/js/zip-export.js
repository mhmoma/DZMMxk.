(function (S) {
  function crc32(buf) {
    var table = S._crcTable;
    if (!table) {
      table = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        table[n] = c;
      }
      S._crcTable = table;
    }
    var c = 0xffffffff;
    for (var i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function u32(n) {
    var b = new Uint8Array(4);
    b[0] = n & 255; b[1] = (n >> 8) & 255; b[2] = (n >> 16) & 255; b[3] = (n >> 24) & 255;
    return b;
  }

  function u16(n) {
    var b = new Uint8Array(2);
    b[0] = n & 255; b[1] = (n >> 8) & 255;
    return b;
  }

  function makeLocalHeader(path, data) {
    var name = new TextEncoder().encode(path);
    var parts = [u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc32(data)), u32(data.length), u32(data.length), u16(name.length), u16(0), name, data];
    var len = parts.reduce(function (n, p) { return n + p.length; }, 0);
    var out = new Uint8Array(len);
    var pos = 0;
    parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return { local: out, central: makeCentral(path, data, name) };
  }

  function makeCentral(path, data, name) {
    var parts = [u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc32(data)), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(0), name];
    var len = parts.reduce(function (n, p) { return n + p.length; }, 0);
    var out = new Uint8Array(len);
    var pos = 0;
    parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  S.createZip = function (files) {
    var locals = [];
    var centrals = [];
    files.forEach(function (f) {
      var data = new TextEncoder().encode(f.content);
      var chunk = makeLocalHeader(f.path, data);
      locals.push(chunk.local);
      centrals.push(chunk.central);
    });
    var centralSize = centrals.reduce(function (n, c) { return n + c.length; }, 0);
    var localSize = locals.reduce(function (n, c) { return n + c.length; }, 0);
    var end = new Uint8Array(22);
    var dv = new DataView(end.buffer);
    dv.setUint32(0, 0x06054b50, true);
    dv.setUint16(8, files.length, true);
    dv.setUint16(10, files.length, true);
    dv.setUint32(12, centralSize, true);
    dv.setUint32(16, localSize, true);
    var total = localSize + centralSize + 22;
    var out = new Uint8Array(total);
    var pos = 0;
    locals.forEach(function (l) { out.set(l, pos); pos += l.length; });
    centrals.forEach(function (c) { out.set(c, pos); pos += c.length; });
    out.set(end, pos);
    return out.buffer;
  };
})(window.DzmmStudio);
