(function (S) {
  var crcTable = null;

  function makeCrcTable() {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c;
    }
    return table;
  }

  function crc32(buf) {
    if (!crcTable) crcTable = makeCrcTable();
    var c = 0xffffffff;
    for (var i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function readChunks(buffer) {
    var view = new DataView(buffer);
    var sig = view.getUint32(0);
    if (sig !== 0x89504e47) throw new Error('Invalid PNG');
    var chunks = [];
    var offset = 8;
    while (offset < buffer.byteLength) {
      var len = view.getUint32(offset);
      var type = String.fromCharCode(
        view.getUint8(offset + 4), view.getUint8(offset + 5),
        view.getUint8(offset + 6), view.getUint8(offset + 7)
      );
      var data = new Uint8Array(buffer, offset + 8, len);
      chunks.push({ name: type, data: data });
      offset += 12 + len;
      if (type === 'IEND') break;
    }
    return chunks;
  }

  function writeChunk(name, data) {
    var nameBytes = new TextEncoder().encode(name);
    var out = new Uint8Array(4 + 4 + data.length + 4);
    var view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(nameBytes, 4);
    out.set(data, 8);
    var crcBuf = new Uint8Array(4 + data.length);
    crcBuf.set(nameBytes);
    crcBuf.set(data, 4);
    view.setUint32(8 + data.length, crc32(crcBuf));
    return out;
  }

  function createTextChunk(keyword, text) {
    var kw = new TextEncoder().encode(keyword + '\0');
    var body = new TextEncoder().encode(text);
    var data = new Uint8Array(kw.length + body.length);
    data.set(kw);
    data.set(body, kw.length);
    return { name: 'tEXt', data: data };
  }

  function defaultCoverPng() {
    var canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 600;
    var ctx = canvas.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 400, 600);
    g.addColorStop(0, '#ec4899');
    g.addColorStop(1, '#8b5cf6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 400, 600);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DZMM 写卡', 200, 300);
    return canvas.toDataURL('image/png');
  }

  function imageToPngDataUrl(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        var canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 400;
        canvas.height = img.naturalHeight || img.height || 600;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = function () {
        reject(new Error('封面图片无法读取，请重新上传 jpg/png/webp 图片'));
      };
      img.src = dataUrl;
    });
  }

  S.embedCardInPng = function (pngBuffer, card) {
    var chunks = readChunks(pngBuffer);
    var filtered = chunks.filter(function (c) {
      return c.name !== 'tEXt' && c.name !== 'iTXt' && c.name !== 'zTXt';
    });
    var payload = btoa(unescape(encodeURIComponent(JSON.stringify(card))));
    var insert = [
      createTextChunk('ccv3', payload),
      createTextChunk('chara', payload)
    ];
    var iendIdx = filtered.findIndex(function (c) { return c.name === 'IEND'; });
    if (iendIdx < 0) iendIdx = filtered.length;
    filtered.splice.apply(filtered, [iendIdx, 0].concat(insert));

    var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
    filtered.forEach(function (c) {
      parts.push(writeChunk(c.name, c.data));
    });
    var total = parts.reduce(function (n, p) { return n + p.length; }, 0);
    var out = new Uint8Array(total);
    var pos = 0;
    parts.forEach(function (p) {
      out.set(p, pos);
      pos += p.length;
    });
    return out.buffer;
  };

  S.dataUrlToBuffer = function (dataUrl) {
    var base64 = dataUrl.split(',')[1];
    var binary = atob(base64);
    var buf = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) buf[i] = binary.charCodeAt(i);
    return buf.buffer;
  };

  S.getCoverBuffer = async function (project) {
    var src = project.coverDataUrl || defaultCoverPng();
    if (!/^data:image\/png[,;]/i.test(src)) src = await imageToPngDataUrl(src);
    return S.dataUrlToBuffer(src);
  };
})(window.DzmmStudio);
