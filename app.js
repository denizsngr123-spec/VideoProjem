// Loaded on its own, so the page still answers (with a clear message) if the library cannot be fetched.
const LIB_URL = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/dist/bundles/mediabunny.min.mjs';
const libP = import(LIB_URL);
const LIB_FAIL = 'Video işleme bileşeni yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.';
libP.catch(() => showPickError(LIB_FAIL));
const lib = () => libP.catch(() => { throw new Error(LIB_FAIL); });

const $ = (id) => document.getElementById(id);
const MB = 1000 * 1000;          // the platform's "50 MB" read as decimal megabytes: the safer reading
const FILL = 0.95;               // aim for 95% of the limit: room for container overhead and encoder drift
const MIN_BPP = 0.075;           // below this many bits per pixel per frame, a smaller frame looks better
const MAX_TRIES = 3;

const num = (x, d = 1) => x.toLocaleString('tr-TR', { maximumFractionDigits: d });
const fmtMB = (bytes) => `${num(bytes / MB, 1)} MB`;
const fmtTime = (s) => {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};
const even = (x) => Math.max(2, Math.round(x / 2) * 2);

let file = null, info = null, conv = null, outUrl = null, wake = null, stopped = false;

// ---------- remembered settings ----------
try {
  const saved = JSON.parse(localStorage.getItem('vk-settings') || '{}');
  if (saved.target) $('target').value = saved.target;
  if (saved.res) $('res').value = saved.res;
} catch { /* storage unavailable: defaults stay */ }
const remember = () => {
  try { localStorage.setItem('vk-settings', JSON.stringify({ target: $('target').value, res: $('res').value })); } catch { }
};

// ---------- support check ----------
const supported = typeof VideoEncoder === 'function' && typeof VideoDecoder === 'function';
if (!supported) {
  showPickError('Bu tarayıcı video işlemeyi desteklemiyor. Lütfen sayfayı güncel Google Chrome ile açın.');
  $('file').disabled = true;
}

function showPickError(text) {
  const e = $('pick-err');
  e.textContent = text;
  e.hidden = !text;
}

// ---------- reading the chosen video ----------
async function probe(f) {
  const { Input, ALL_FORMATS, BlobSource } = await lib();
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS });
  try {
    const v = await input.getPrimaryVideoTrack();
    if (!v) throw new Error('Bu dosyada görüntü bulunamadı.');
    const a = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    const width = await v.getDisplayWidth();
    const height = await v.getDisplayHeight();
    const vStats = await v.computePacketStats(150);
    const aStats = a ? await a.computePacketStats() : null;
    return {
      duration, width, height,
      fps: Number.isFinite(vStats.averagePacketRate) ? vStats.averagePacketRate : 30,
      videoBitrate: Number.isFinite(vStats.averageBitrate) ? vStats.averageBitrate : 0,
      audioBitrate: aStats && Number.isFinite(aStats.averageBitrate) ? aStats.averageBitrate : 0,
    };
  } finally {
    input.dispose();
  }
}

// ---------- choosing size, frame and bitrate ----------
function makePlan(targetMB, res, videoScale = 1) {
  const limit = targetMB * MB;
  const short = Math.min(info.width, info.height);
  const fps = info.fps > 31 ? 30 : info.fps;
  let bitrate = (limit * 8 * FILL - info.audioBitrate * info.duration) / info.duration;
  // Spending more than the original bitrate adds size, not quality.
  if (info.videoBitrate) bitrate = Math.min(bitrate, info.videoBitrate * 0.9);
  bitrate *= videoScale;

  const sizeFor = (s) => {
    const k = Math.min(1, s / short);
    return { w: even(info.width * k), h: even(info.height * k) };
  };
  let side;
  if (res === 'orig') side = short;
  else if (res !== 'auto') side = Math.min(Number(res), short);
  else {
    const steps = [short, 1080, 720, 540, 480, 360].filter((s) => s <= short);
    side = steps.find((s) => { const { w, h } = sizeFor(s); return bitrate / (w * h * fps) >= MIN_BPP; }) ?? steps[steps.length - 1];
  }
  const { w, h } = sizeFor(side);
  return { limit, bitrate: Math.round(bitrate), w, h, fps, changeFps: fps < info.fps - 1 };
}

function showPlan() {
  if (!info) { $('plan').textContent = 'Önce bir video seçin.'; return; }
  const t = Number($('target').value);
  if (!(t > 0)) { $('plan').textContent = 'Geçerli bir hedef boyut yazın.'; $('go').disabled = true; return; }
  const p = makePlan(t, $('res').value);
  $('go').disabled = !supported;
  if (p.bitrate < 150000) {
    $('plan').innerHTML = '';
    $('plan').append('Bu video bu boyuta ancak çok düşük kaliteyle sığar. Daha büyük bir hedef seçin ya da videoyu kısaltın.');
    $('go').disabled = true;
    return;
  }
  const already = file.size <= p.limit;
  $('plan').innerHTML = '';
  const b1 = document.createElement('b'); b1.textContent = `${p.w}×${p.h}`;
  const b2 = document.createElement('b'); b2.textContent = `${num(p.bitrate / 1e6, 1)} Mbps`;
  $('plan').append(already ? `Video zaten ${fmtMB(file.size)}, hedefin altında; küçültmeye gerek yok. Yine de küçültülürse: ` : 'Plan: ', b1, ', görüntü ', b2, `, ${Math.round(p.fps)} kare/sn.`);
  $('go').textContent = already ? 'Yine de küçült' : 'Küçült';
}

$('file').addEventListener('change', async () => {
  const f = $('file').files[0];
  if (!f) return;
  file = f; info = null;
  showPickError('');
  $('facts').hidden = true;
  $('s-done').hidden = true;
  $('go').disabled = true;
  $('plan').textContent = 'Video okunuyor…';
  try {
    info = await probe(f);
  } catch (err) {
    file = null;
    $('plan').textContent = 'Önce bir video seçin.';
    showPickError(err.message === LIB_FAIL ? LIB_FAIL : `Video okunamadı: ${err.message || err}`);
    return;
  }
  $('f-size').textContent = fmtMB(f.size);
  $('f-res').textContent = `${info.width}×${info.height}`;
  $('f-dur').textContent = fmtTime(info.duration);
  $('f-name').textContent = f.name;
  $('facts').hidden = false;
  $('pick-txt').textContent = 'Başka video seç';
  showPlan();
});

for (const id of ['target', 'res']) {
  $(id).addEventListener('input', () => { remember(); showPlan(); });
}

// ---------- the encode ----------
async function encodeOnce(plan, onProgress) {
  const {
    Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget,
    Mp4OutputFormat, Quality, getFirstEncodableVideoCodec,
  } = await lib();
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], {
    width: plan.w, height: plan.h, bitrate: plan.bitrate, frameRate: plan.fps,
  });
  if (!codec) throw new Error('Bu telefon video kodlamayı desteklemiyor.');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  try {
    conv = await Conversion.init({
      input, output, showWarnings: false,
      video: {
        width: plan.w, height: plan.h, fit: 'fill', codec,
        quality: new Quality({ bitrate: plan.bitrate, bitrateMode: 'variable' }),
        ...(plan.changeFps ? { frameRate: plan.fps } : {}),
        forceTranscode: true,
      },
      audio: {},
    });
    if (!conv.isValid) {
      const why = conv.discardedTracks.map((d) => `${d.track.type}: ${d.reason}`).join(', ');
      throw new Error(`Video dönüştürülemiyor (${why}).`);
    }
    conv.onProgress = onProgress;
    await conv.execute();
    return { buffer: output.target.buffer, codec };
  } finally {
    conv = null;
    input.dispose();
  }
}

async function holdScreen() {
  try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('s-run').hidden) holdScreen();
});

function setProgress(p, started) {
  const pct = Math.min(100, Math.max(0, p * 100));
  $('pct').textContent = `%${Math.floor(pct)}`;
  $('bar').firstElementChild.style.width = `${pct}%`;
  $('bar').setAttribute('aria-valuenow', String(Math.floor(pct)));
  const el = (performance.now() - started) / 1000;
  $('elapsed').textContent = `Geçen: ${fmtTime(el)}`;
  $('eta').textContent = p > 0.03 ? `Kalan: ~${fmtTime(el / p - el)}` : 'Kalan: hesaplanıyor';
}

$('go').addEventListener('click', async () => {
  if (!file || !info) return;
  const target = Number($('target').value);
  stopped = false;
  $('s-set').hidden = true; $('s-pick').hidden = true; $('s-done').hidden = true;
  $('s-run').hidden = false;
  await holdScreen();

  let scale = 1, result = null, plan = null, error = null;
  try {
    for (let t = 1; t <= MAX_TRIES; t++) {
      plan = makePlan(target, $('res').value, scale);
      $('run-title').textContent = t === 1 ? 'Küçültülüyor…' : `Biraz daha küçültülüyor (deneme ${t}/${MAX_TRIES})…`;
      const started = performance.now();
      setProgress(0, started);
      result = await encodeOnce(plan, (p) => setProgress(p, started));
      if (stopped) break;
      const size = result.buffer.byteLength;
      if (size <= plan.limit) break;
      // Over the limit: lower the bitrate in proportion to the overshoot and try again.
      scale *= (plan.limit * FILL) / size;
      if (t === MAX_TRIES) error = `Video ${fmtMB(size)} oldu ve hedefin üstünde kaldı. Daha küçük bir çözünürlük seçip tekrar deneyin.`;
    }
  } catch (err) {
    error = stopped ? null : `Bir hata oldu: ${err.message || err}`;
  }
  try { await wake?.release(); } catch { }
  wake = null;
  $('s-run').hidden = true;
  $('s-pick').hidden = false; $('s-set').hidden = false;

  if (stopped) { showPickError(''); return; }
  if (error || !result) { showPickError(error || 'Bilinmeyen bir hata oldu.'); return; }
  showResult(result, plan);
});

$('stop').addEventListener('click', async () => {
  stopped = true;
  try { await conv?.cancel(); } catch { }
});

function showResult({ buffer, codec }, plan) {
  const base = file.name.replace(/\.[^.]+$/, '') || 'video';
  const name = `${base}_kucuk.mp4`;
  const out = new File([buffer], name, { type: 'video/mp4' });
  if (outUrl) URL.revokeObjectURL(outUrl);
  outUrl = URL.createObjectURL(out);
  $('out-size').textContent = fmtMB(out.size);
  const codecName = { avc: 'H.264', hevc: 'H.265', vp9: 'VP9', av1: 'AV1' }[codec] || codec;
  $('out-msg').textContent = `${fmtMB(file.size)} → ${fmtMB(out.size)} · ${plan.w}×${plan.h} · ${codecName}. Hedef: ${num(plan.limit / MB, 0)} MB.`;
  $('preview').src = outUrl;
  dlMsg('');
  $('dl').hidden = false;
  $('dl').onclick = () => download(out, name);
  // Inside Claude the page cannot share or download by itself; the platform's save does it.
  const canShare = !inClaude() && !!navigator.canShare?.({ files: [out] });
  $('share').hidden = !canShare;
  $('share').onclick = async () => {
    try { await navigator.share({ files: [out], title: name }); } catch { /* the viewer closed the share sheet */ }
  };
  $('s-done').hidden = false;
  $('s-done').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ---------- saving the result ----------
const inClaude = () => typeof window.claude?.use === 'function';

function dlMsg(text, bad = false) {
  const m = $('dl-msg');
  m.textContent = text;
  m.className = bad ? 'msg bad' : 'msg ok';
  m.hidden = !text;
}

async function download(out, name) {
  if (!inClaude()) {
    const a = document.createElement('a');
    a.href = outUrl; a.download = name;
    document.body.append(a); a.click(); a.remove();
    return;
  }
  const saver = await window.claude.use('downloads').catch(() => null);
  if (!saver) {
    dlMsg('Bu görünümde indirme yapılamıyor. Sayfayı telefonun tarayıcısında (Chrome) açıp tekrar deneyin.', true);
    return;
  }
  try {
    await saver.save({ filename: name, data: out });
    dlMsg('Video kaydedildi.');
  } catch (err) {
    const code = err?.code;
    if (code === 'declined') dlMsg('');
    else if (code === 'rate_limited') dlMsg('Kaydetme penceresi zaten açık. Birkaç saniye sonra tekrar deneyin.', true);
    else if (code === 'host_unavailable') { $('dl').hidden = true; dlMsg('Claude uygulaması bu dosyayı kaydedemiyor. Bu sayfayı telefonun tarayıcısında (Chrome) açıp videoyu orada küçültün.', true); }
    else dlMsg(`Video kaydedilemedi${err?.message ? `: ${err.message}` : '.'} Sayfayı telefonun tarayıcısında açıp tekrar deneyin.`, true);
  }
}

$('again').addEventListener('click', () => {
  $('s-done').hidden = true;
  $('preview').removeAttribute('src');
  $('file').value = '';
  $('file').click();
});

// ---------- offline use once installed ----------
if ('serviceWorker' in navigator && location.protocol === 'https:' && !inClaude()) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
