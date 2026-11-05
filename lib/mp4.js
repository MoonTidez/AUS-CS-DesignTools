/* lib/mp4.js — H.264 MP4 writing for Career Services tools. Loaded after brand.js. */
(function (CS) {

/* ============================================================================
   Minimal MP4 muxer — single H.264 video track, constant frame rate.
   Takes encoded chunks from WebCodecs VideoEncoder and writes a playable
   .mp4. No dependencies, no network.

   Layout: ftyp / mdat / moov. moov trails the media data, which means the
   file is not progressively streamable, but it plays everywhere once
   downloaded and it lets us write samples as they arrive.
   ========================================================================= */

CS.createMp4Muxer = ({ width, height, fps, description }) => {
  const timescale = fps * 1000;        // exact frame durations, no rounding drift
  const frameDur  = 1000;
  const samples = [];                  // { size, keyframe, cts }
  const chunks  = [];                  // Uint8Array payloads

  /* timestamp is the chunk's presentation time in microseconds. Encoders may
     emit chunks in decode order, so we keep it and derive ctts below. */
  function addChunk(data, keyframe, timestamp) {
    chunks.push(data);
    const cts = timestamp === undefined
      ? samples.length * frameDur
      : Math.round(timestamp * timescale / 1e6);
    samples.push({ size: data.byteLength, keyframe, cts });
  }

  /* ---- byte helpers ---- */
  const u8  = n => [n & 255];
  const u16 = n => [(n >> 8) & 255, n & 255];
  const u32 = n => [(n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const str = s => [...s].map(c => c.charCodeAt(0));
  const box = (type, ...parts) => {
    const body = parts.flat();
    return [...u32(body.length + 8), ...str(type), ...body];
  };
  const fullBox = (type, version, flags, ...parts) =>
    box(type, u8(version), [(flags >> 16) & 255, (flags >> 8) & 255, flags & 255], parts.flat());

  function build() {
    const mdatSize = samples.reduce((a, s) => a + s.size, 0);
    const duration = samples.length * frameDur;

    const ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41'));

    // mdat header is 8 bytes; sample offsets are relative to file start
    const mdatHeaderSize = 8;
    const mdatOffset = ftyp.length + mdatHeaderSize;

    /* ---- sample tables ---- */
    const stts = fullBox('stts', 0, 0, u32(1), u32(samples.length), u32(frameDur));

    /* Composition offsets. Zero for every sample when the encoder emits no
       B-frames, in which case the box is omitted entirely. */
    const offsetsCts = samples.map((s, i) => s.cts - i * frameDur);
    const needsCtts = offsetsCts.some(o => o !== 0);
    let ctts = [];
    if (needsCtts) {
      const runs = [];
      for (const o of offsetsCts) {
        const last = runs[runs.length - 1];
        if (last && last[1] === o) last[0]++;
        else runs.push([1, o]);
      }
      // version 1 allows signed offsets, which B-frames require
      ctts = fullBox('ctts', 1, 0, u32(runs.length),
                     runs.flatMap(([n, o]) => [...u32(n), ...u32(o >>> 0)]));
    }

    const keyIdx = [];
    samples.forEach((s, i) => { if (s.keyframe) keyIdx.push(i + 1); });
    const stss = fullBox('stss', 0, 0, u32(keyIdx.length), keyIdx.flatMap(u32));

    const stsz = fullBox('stsz', 0, 0, u32(0), u32(samples.length),
                         samples.flatMap(s => u32(s.size)));

    // one sample per chunk keeps offsets trivial and exact
    const stsc = fullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));

    let running = mdatOffset;
    const offsets = samples.map(s => { const o = running; running += s.size; return o; });
    const needs64 = running > 0xFFFFFFFF;
    const stco = needs64
      ? fullBox('co64', 0, 0, u32(offsets.length),
          offsets.flatMap(o => [...u32(Math.floor(o / 4294967296)), ...u32(o >>> 0)]))
      : fullBox('stco', 0, 0, u32(offsets.length), offsets.flatMap(u32));

    const avcC = box('avcC', [...new Uint8Array(description)]);
    const avc1 = box('avc1',
      new Array(6).fill(0), u16(1),                    // reserved, data ref index
      u16(0), u16(0), u32(0), u32(0), u32(0),          // pre_defined / reserved
      u16(width), u16(height),
      u32(0x00480000), u32(0x00480000),                // 72 dpi
      u32(0), u16(1),
      new Array(32).fill(0),                           // compressor name
      u16(0x0018), u16(0xFFFF),                        // depth, -1
      avcC);
    const stsd = fullBox('stsd', 0, 0, u32(1), avc1);
    const stbl = box('stbl', stsd, stts, ...(needsCtts ? [ctts] : []), stss, stsc, stsz, stco);

    const vmhd = fullBox('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0));
    const dref = fullBox('dref', 0, 0, u32(1), fullBox('url ', 0, 1));
    const dinf = box('dinf', dref);
    const minf = box('minf', vmhd, dinf, stbl);

    const mdhd = fullBox('mdhd', 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u16(0x55C4), u16(0));
    const hdlr = fullBox('hdlr', 0, 0, u32(0), str('vide'), u32(0), u32(0), u32(0), str('VideoHandler'), u8(0));
    const mdia = box('mdia', mdhd, hdlr, minf);

    const tkhd = fullBox('tkhd', 0, 3,
      u32(0), u32(0), u32(1), u32(0), u32(duration),
      u32(0), u32(0), u16(0), u16(0), u16(0), u16(0),
      u32(0x00010000), u32(0), u32(0),
      u32(0), u32(0x00010000), u32(0),
      u32(0), u32(0), u32(0x40000000),
      u32(width << 16), u32(height << 16));
    const trak = box('trak', tkhd, mdia);

    const mvhd = fullBox('mvhd', 0, 0,
      u32(0), u32(0), u32(timescale), u32(duration),
      u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0),
      u32(0x00010000), u32(0), u32(0),
      u32(0), u32(0x00010000), u32(0),
      u32(0), u32(0), u32(0x40000000),
      u32(0), u32(0), u32(0), u32(0), u32(0), u32(0),
      u32(2));
    const moov = box('moov', mvhd, trak);

    /* ---- assemble ---- */
    const total = ftyp.length + mdatHeaderSize + mdatSize + moov.length;
    const out = new Uint8Array(total);
    let p = 0;
    out.set(ftyp, p); p += ftyp.length;
    out.set(new Uint8Array(u32(mdatHeaderSize + mdatSize)), p); p += 4;
    out.set(new Uint8Array(str('mdat')), p); p += 4;
    for (const c of chunks) { out.set(c, p); p += c.byteLength; }
    out.set(moov, p);
    return out;
  }

  return { addChunk, build, get frameCount() { return samples.length; } };
};

/* ============================================================================
   encoder — drives WebCodecs one frame at a time and returns a finished .mp4.
   opts: { width, height, fps, frames, bitrates (highest first), keyEvery,
           drawFrame(ctx, i), onProgress(done, frames), isCancelled() }
   Returns { bytes, frames } | { cancelled: true }; throws on failure.
   ========================================================================= */
/* High → Baseline at level 5.2, which covers 4K-class frames at 60 fps. */
const H264_CODECS = ['avc1.640034', 'avc1.4D0034', 'avc1.420034'];

CS.mp4Supported = () => 'VideoEncoder' in window;

CS.encodeMp4 = async opts => {
  const { width, height, fps, frames, bitrates, keyEvery, drawFrame, onProgress, isCancelled } = opts;
  let config = null;
  search: for (const bitrate of bitrates) {
    for (const codec of H264_CODECS) {
      const c = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' } };
      try {
        if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break search; }
      } catch (e) { /* try the next one */ }
    }
  }
  if (!config) throw new Error(`no H.264 encoder here can handle ${width} × ${height} at ${fps} fps`);

  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d', { alpha: false });

  let muxer = null, failed = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (!muxer) {
        const description = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (!description) { failed = 'encoder gave no avcC description'; return; }
        muxer = CS.createMp4Muxer({ width, height, fps, description });
      }
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      muxer.addChunk(buf, chunk.type === 'key', chunk.timestamp);
    },
    error: e => { failed = e.message; }
  });
  try {
    encoder.configure(config);
    for (let i = 0; i < frames; i++) {
      if (failed) throw new Error(failed);
      if (isCancelled && isCancelled()) return { cancelled: true };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawFrame(ctx, i);
      const frame = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      frame.close();
      if (onProgress) onProgress(i + 1, frames);
      await new Promise(r => setTimeout(r, encoder.encodeQueueSize > 8 ? 4 : 0));
    }
    await encoder.flush();
  } finally {
    try { encoder.close(); } catch (e) {}
  }
  if (failed) throw new Error(failed);
  if (!muxer || !muxer.frameCount) throw new Error('encoder produced no frames');
  return { bytes: muxer.build(), frames: muxer.frameCount, bitrate: config.bitrate, codec: config.codec };
};

})(window.CS = window.CS || {});
