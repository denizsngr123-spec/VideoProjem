package com.videokucult.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.view.WindowManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.OptIn;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.FrameDropEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Shrinks a video to a target size (50 MB by default) on the phone itself.
 *
 * The video bitrate is worked out from the size budget after the audio, which is copied as it is.
 * The frame is made smaller when that bitrate is too thin for full resolution, because a smaller
 * clean picture looks better than a large blocky one. If the encoder overshoots, the export runs
 * again at a proportionally lower bitrate.
 */
@OptIn(markerClass = UnstableApi.class)
public class MainActivity extends Activity {

    private static final int REQ_PICK = 1;
    private static final double MB = 1_000_000d;   // "50 MB" read as decimal megabytes: the safer reading
    private static final double FILL = 0.95;       // aim for 95% of the limit
    private static final double MIN_BPP = 0.075;   // bits per pixel per frame below which a smaller frame wins
    private static final int MAX_TRIES = 3;
    private static final Locale TR = Locale.forLanguageTag("tr-TR");

    private static final String[] RES_LABELS = {"Otomatik", "Orijinal", "1080p", "720p", "480p"};
    private static final int[] RES_VALUES = {0, -1, 1080, 720, 480}; // 0 = auto, -1 = original

    // Views
    private TextView btnPick, info, pickErr, plan, runTitle, pct, times, outSize, outMsg, savedMsg;
    private EditText target, fileName;
    private Spinner res;
    private Button btnGo, btnStop, btnSave, btnShare, btnPlay, btnAgain;
    private ProgressBar bar;
    private View cardPick, cardSet, cardRun, cardDone;
    private ScrollView scroll;

    // The chosen video
    private Uri inUri;
    private String inName = "video";
    private long inSize;
    private double durationSec;
    private int dispW, dispH;
    private float fps = 30f;
    private long videoBitrate, audioBitrate;
    private boolean ready;

    // The running export
    private Transformer transformer;
    private Plan current;
    private double scale;
    private int attempt;
    private long startedAt;
    private boolean stopped;
    private Uri savedUri;
    private long outBytes;
    private boolean saving;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final ProgressHolder progress = new ProgressHolder();
    private SharedPreferences prefs;

    private static final class Plan {
        long limit;
        int bitrate;
        int side;      // short side of the output frame
        int w, h;      // output size, display orientation
        float fps;
        boolean changeFps;
        boolean resize;
    }

    // ---------------------------------------------------------------- set-up

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_main);
        prefs = getSharedPreferences("settings", MODE_PRIVATE);

        scroll = findViewById(R.id.scroll);
        cardPick = findViewById(R.id.cardPick);
        cardSet = findViewById(R.id.cardSet);
        cardRun = findViewById(R.id.cardRun);
        cardDone = findViewById(R.id.cardDone);
        btnPick = findViewById(R.id.btnPick);
        info = findViewById(R.id.info);
        pickErr = findViewById(R.id.pickErr);
        target = findViewById(R.id.target);
        res = findViewById(R.id.res);
        plan = findViewById(R.id.plan);
        btnGo = findViewById(R.id.btnGo);
        runTitle = findViewById(R.id.runTitle);
        pct = findViewById(R.id.pct);
        bar = findViewById(R.id.bar);
        times = findViewById(R.id.times);
        btnStop = findViewById(R.id.btnStop);
        outSize = findViewById(R.id.outSize);
        outMsg = findViewById(R.id.outMsg);
        fileName = findViewById(R.id.fileName);
        btnSave = findViewById(R.id.btnSave);
        savedMsg = findViewById(R.id.savedMsg);
        btnShare = findViewById(R.id.btnShare);
        btnPlay = findViewById(R.id.btnPlay);
        btnAgain = findViewById(R.id.btnAgain);

        ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item, RES_LABELS);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        res.setAdapter(adapter);

        target.setText(prefs.getString("target", "50"));
        res.setSelection(Math.max(0, Math.min(RES_LABELS.length - 1, prefs.getInt("res", 0))));

        btnPick.setOnClickListener(v -> pick());
        btnAgain.setOnClickListener(v -> pick());
        btnGo.setOnClickListener(v -> startExport());
        btnStop.setOnClickListener(v -> stopExport());
        btnSave.setOnClickListener(v -> save());
        fileName.setOnEditorActionListener((v, action, e) -> {
            if (action == EditorInfo.IME_ACTION_DONE) { save(); return true; }
            return false;
        });
        btnShare.setOnClickListener(v -> share());
        btnPlay.setOnClickListener(v -> play());

        target.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) {
                prefs.edit().putString("target", s.toString()).apply();
                showPlan();
            }
        });
        res.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(AdapterView<?> p, View v, int pos, long id) {
                prefs.edit().putInt("res", pos).apply();
                showPlan();
            }
            @Override public void onNothingSelected(AdapterView<?> p) { }
        });

        handleShare(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShare(intent);
    }

    /** A video sent here from the gallery's Share button. */
    private void handleShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        Uri uri = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                : intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return;
        if (transformer != null) {
            Toast.makeText(this, "Önce süren işlem bitsin.", Toast.LENGTH_LONG).show();
            return;
        }
        load(uri);
    }

    // ---------------------------------------------------------------- choosing a video

    private void pick() {
        Intent i;
        if (Build.VERSION.SDK_INT >= 33) {
            i = new Intent(MediaStore.ACTION_PICK_IMAGES).setType("video/*");
        } else {
            i = new Intent(Intent.ACTION_GET_CONTENT).setType("video/*").addCategory(Intent.CATEGORY_OPENABLE);
        }
        try {
            startActivityForResult(i, REQ_PICK);
        } catch (Exception e) {
            Intent fallback = new Intent(Intent.ACTION_GET_CONTENT).setType("video/*").addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(fallback, REQ_PICK);
        }
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_PICK && result == RESULT_OK && data != null && data.getData() != null) {
            load(data.getData());
        }
    }

    private void load(Uri uri) {
        ready = false;
        inUri = uri;
        cardDone.setVisibility(View.GONE);
        info.setVisibility(View.GONE);
        showError(null);
        btnGo.setEnabled(false);
        plan.setText("Video okunuyor…");
        io.execute(() -> {
            String err = null;
            try {
                probe(uri);
            } catch (Exception e) {
                err = "Video okunamadı: " + e.getMessage();
            }
            final String error = err;
            ui.post(() -> {
                if (error != null) {
                    inUri = null;
                    plan.setText("Önce bir video seçin.");
                    showError(error);
                    return;
                }
                ready = true;
                info.setText(inName + "\n" + mb(inSize) + " · " + dispW + "×" + dispH + " · " + clock(durationSec));
                info.setVisibility(View.VISIBLE);
                btnPick.setText("Başka video seç");
                showPlan();
            });
        });
    }

    /** Reads size, name, duration, frame size, rotation, frame rate and bitrates. Runs off the main thread. */
    private void probe(Uri uri) throws Exception {
        ContentResolver cr = getContentResolver();
        inName = "video";
        inSize = 0;
        try (Cursor c = cr.query(uri, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) inName = c.getString(0);
                if (!c.isNull(1)) inSize = c.getLong(1);
            }
        }

        MediaMetadataRetriever r = new MediaMetadataRetriever();
        int w, h, rot;
        long totalBitrate;
        try {
            r.setDataSource(this, uri);
            if (!"yes".equals(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO))) {
                throw new Exception("bu dosyada görüntü yok.");
            }
            durationSec = parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)) / 1000d;
            w = (int) parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            h = (int) parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            rot = (int) parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION));
            totalBitrate = parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE));
        } finally {
            r.release();
        }
        if (durationSec <= 0 || w <= 0 || h <= 0) throw new Exception("süre ya da boyut bilgisi yok.");
        boolean sideways = rot == 90 || rot == 270;
        dispW = sideways ? h : w;
        dispH = sideways ? w : h;
        if (inSize <= 0) inSize = (long) (totalBitrate / 8d * durationSec);

        fps = 30f;
        audioBitrate = 0;
        boolean hasAudio = false;
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(this, uri, null);
            for (int i = 0; i < ex.getTrackCount(); i++) {
                MediaFormat f = ex.getTrackFormat(i);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime == null) continue;
                if (mime.startsWith("video/") && f.containsKey(MediaFormat.KEY_FRAME_RATE)) {
                    float v = number(f, MediaFormat.KEY_FRAME_RATE);
                    if (v > 1 && v < 500) fps = v;
                } else if (mime.startsWith("audio/") && !hasAudio) {
                    hasAudio = true;
                    if (f.containsKey(MediaFormat.KEY_BIT_RATE)) audioBitrate = (long) number(f, MediaFormat.KEY_BIT_RATE);
                }
            }
        } catch (Exception ignored) {
            // Frame rate and audio bitrate are refinements; the defaults below still give a safe plan.
        } finally {
            ex.release();
        }
        // Unknown audio bitrate: assume a generous phone recording so the video budget stays safe.
        if (hasAudio && audioBitrate <= 0) audioBitrate = 256_000;
        long total = totalBitrate > 0 ? totalBitrate : (long) (inSize * 8d / durationSec);
        videoBitrate = Math.max(0, total - audioBitrate);
    }

    // ---------------------------------------------------------------- the plan

    private Plan makePlan(double targetMB, int resValue, double scaleBy) {
        Plan p = new Plan();
        p.limit = (long) (targetMB * MB);
        int shortSrc = Math.min(dispW, dispH);
        p.fps = fps > 31 ? 30f : fps;
        p.changeFps = p.fps < fps - 1;

        double br = (p.limit * 8d * FILL - audioBitrate * durationSec) / durationSec;
        // Spending more than the original bitrate adds size, not quality.
        if (videoBitrate > 0) br = Math.min(br, videoBitrate * 0.9);
        br *= scaleBy;
        p.bitrate = (int) Math.max(0, Math.round(br));

        int side;
        if (resValue == -1) {
            side = shortSrc;
        } else if (resValue > 0) {
            side = Math.min(resValue, shortSrc);
        } else {
            int[] steps = {shortSrc, 1080, 720, 540, 480, 360};
            side = -1;
            int last = shortSrc;
            for (int s : steps) {
                if (s > shortSrc) continue;
                last = s;
                int[] wh = sizeFor(s, shortSrc);
                if (p.bitrate / ((double) wh[0] * wh[1] * p.fps) >= MIN_BPP) { side = s; break; }
            }
            if (side < 0) side = last;
        }
        int[] wh = sizeFor(side, shortSrc);
        p.side = side;
        p.w = wh[0];
        p.h = wh[1];
        p.resize = side < shortSrc;
        return p;
    }

    private int[] sizeFor(int side, int shortSrc) {
        double k = Math.min(1d, side / (double) shortSrc);
        return new int[]{even(dispW * k), even(dispH * k)};
    }

    private void showPlan() {
        if (!ready) return;
        double t = targetMB();
        if (t <= 0) {
            plan.setText("Geçerli bir hedef boyut yazın.");
            btnGo.setEnabled(false);
            return;
        }
        Plan p = makePlan(t, RES_VALUES[res.getSelectedItemPosition()], 1);
        if (p.bitrate < 150_000) {
            plan.setText("Bu video bu boyuta ancak çok düşük kaliteyle sığar. Daha büyük bir hedef seçin ya da videoyu kısaltın.");
            btnGo.setEnabled(false);
            return;
        }
        boolean already = inSize > 0 && inSize <= p.limit;
        String line = "Plan: " + p.w + "×" + p.h + ", görüntü " + fmt(p.bitrate / 1e6) + " Mbps, " + Math.round(p.fps) + " kare/sn.";
        plan.setText(already ? "Video zaten " + mb(inSize) + ", hedefin altında; küçültmeye gerek yok. Yine de küçültülürse: " + line : line);
        btnGo.setText(already ? "Yine de küçült" : "Küçült");
        btnGo.setEnabled(true);
    }

    private double targetMB() {
        try {
            return Double.parseDouble(target.getText().toString().trim().replace(',', '.'));
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    // ---------------------------------------------------------------- the export

    private void startExport() {
        if (!ready || inUri == null || transformer != null || saving) return;
        stopped = false;
        attempt = 0;
        scale = 1;
        showError(null);
        cardPick.setVisibility(View.GONE);
        cardSet.setVisibility(View.GONE);
        cardDone.setVisibility(View.GONE);
        outBytes = 0;
        savedUri = null;
        cardRun.setVisibility(View.VISIBLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        nextAttempt();
    }

    private void nextAttempt() {
        attempt++;
        current = makePlan(targetMB(), RES_VALUES[res.getSelectedItemPosition()], scale);
        runTitle.setText(attempt == 1 ? "Küçültülüyor…" : "Biraz daha küçültülüyor (deneme " + attempt + "/" + MAX_TRIES + ")…");
        setProgress(0);
        startedAt = SystemClock.elapsedRealtime();

        List<Effect> effects = new ArrayList<>();
        if (current.changeFps) effects.add(FrameDropEffect.createDefaultFrameDropEffect(current.fps));
        if (current.resize) effects.add(Presentation.createForShortSide(current.side));

        EditedMediaItem item = new EditedMediaItem.Builder(MediaItem.fromUri(inUri))
                .setEffects(new Effects(new ArrayList<AudioProcessor>(), effects))
                .build();
        Composition composition = new Composition.Builder(new EditedMediaItemSequence.Builder(item).build())
                // An HDR recording becomes ordinary SDR H.264, which every phone and computer plays.
                .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
                .build();

        DefaultEncoderFactory encoders = new DefaultEncoderFactory.Builder(this)
                .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder().setBitrate(current.bitrate).build())
                .setEnableFallback(true)
                .build();

        File out = outFile();
        //noinspection ResultOfMethodCallIgnored
        out.delete();

        transformer = new Transformer.Builder(this)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setEncoderFactory(encoders)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition c, ExportResult result) {
                        transformer = null;
                        finishedAttempt();
                    }

                    @Override
                    public void onError(Composition c, ExportResult result, ExportException e) {
                        transformer = null;
                        if (stopped) return;
                        endRun("Bir hata oldu: " + e.getErrorCodeName() + (e.getMessage() != null ? " (" + e.getMessage() + ")" : ""));
                    }
                })
                .build();
        transformer.start(composition, out.getAbsolutePath());
        ui.post(poll);
    }

    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            if (transformer == null) return;
            if (transformer.getProgress(progress) == Transformer.PROGRESS_STATE_AVAILABLE) {
                setProgress(progress.progress / 100d);
            } else {
                setProgress(-1);
            }
            ui.postDelayed(this, 500);
        }
    };

    private void finishedAttempt() {
        if (stopped) return;
        long size = outFile().length();
        if (size <= 0) {
            endRun("Bir hata oldu: çıktı dosyası boş.");
            return;
        }
        if (size <= current.limit) {
            showReady(size);
            return;
        }
        if (attempt >= MAX_TRIES) {
            endRun("Video " + mb(size) + " oldu ve hedefin üstünde kaldı. Daha küçük bir çözünürlük seçip tekrar deneyin.");
            return;
        }
        // Over the limit: lower the bitrate in proportion to the overshoot and go again.
        scale *= (current.limit * FILL) / size;
        nextAttempt();
    }

    private void stopExport() {
        stopped = true;
        if (transformer != null) {
            transformer.cancel();
            transformer = null;
        }
        endRun(null);
    }

    private void setProgress(double p) {
        double el = (SystemClock.elapsedRealtime() - startedAt) / 1000d;
        if (p < 0) {
            times.setText("Geçen: " + clock(el) + " · Kalan: hesaplanıyor");
            return;
        }
        int v = (int) Math.floor(Math.min(1, Math.max(0, p)) * 100);
        pct.setText("%" + v);
        bar.setProgress(v);
        times.setText("Geçen: " + clock(el) + " · Kalan: " + (p > 0.03 ? "~" + clock(el / p - el) : "hesaplanıyor"));
    }

    /** The export fits: show it, with a file name the person can change before saving. */
    private void showReady(long size) {
        outBytes = size;
        savedUri = null;
        endRun(null);
        Plan p = current;
        outSize.setText(mb(size));
        outMsg.setText(mb(inSize) + " → " + mb(size) + " · " + p.w + "×" + p.h + " · H.264. Hedef: " + fmt(p.limit / MB) + " MB.");
        String base = inName.replaceAll("\\.[^.]+$", "");
        fileName.setText((base.isEmpty() ? "video" : base) + "_kucuk");
        fileName.setEnabled(true);
        btnSave.setVisibility(View.VISIBLE);
        btnSave.setEnabled(true);
        savedMsg.setVisibility(View.GONE);
        btnShare.setVisibility(View.GONE);
        btnPlay.setVisibility(View.GONE);
        cardDone.setVisibility(View.VISIBLE);
        scroll.post(() -> scroll.smoothScrollTo(0, cardDone.getTop()));
    }

    /** The name as typed, made safe for a file name, always ending in .mp4. */
    private String chosenName() {
        String n = fileName.getText().toString()
                .replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_")
                .replaceAll("\\s+", " ")
                .trim();
        if (n.toLowerCase(Locale.ROOT).endsWith(".mp4")) n = n.substring(0, n.length() - 4).trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.isEmpty()) n = "video_kucuk";
        return n + ".mp4";
    }

    /** Copies the result into the gallery (Movies/Video kucult) under the chosen name. */
    private void save() {
        if (saving || savedUri != null || outBytes <= 0) return;
        File out = outFile();
        if (!out.exists()) {
            showError("Küçültülen video bulunamadı. Lütfen tekrar küçültün.");
            return;
        }
        String name = chosenName();
        saving = true;
        btnSave.setEnabled(false);
        btnSave.setText("Kaydediliyor…");
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(fileName.getWindowToken(), 0);
        io.execute(() -> {
            Uri uri = null;
            String err = null, finalName = name;
            ContentResolver cr = getContentResolver();
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
                v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Video kucult");
                v.put(MediaStore.Video.Media.IS_PENDING, 1);
                uri = cr.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                if (uri == null) throw new Exception("galeriye yazılamadı");
                try (InputStream in = new FileInputStream(out); OutputStream os = cr.openOutputStream(uri)) {
                    if (os == null) throw new Exception("galeriye yazılamadı");
                    byte[] buf = new byte[1 << 16];
                    int n;
                    while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                }
                v.clear();
                v.put(MediaStore.Video.Media.IS_PENDING, 0);
                cr.update(uri, v, null, null);
                // The gallery adds " (1)" when the name is taken: show the name it really got.
                try (Cursor c = cr.query(uri, new String[]{MediaStore.Video.Media.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst() && !c.isNull(0)) finalName = c.getString(0);
                }
            } catch (Exception e) {
                err = "Video kaydedilemedi: " + e.getMessage();
                if (uri != null) {
                    try { cr.delete(uri, null, null); } catch (Exception ignored) { }
                    uri = null;
                }
            }
            final Uri saved = uri;
            final String error = err, shownName = finalName;
            ui.post(() -> {
                saving = false;
                btnSave.setText("Galeriye kaydet");
                if (error != null) {
                    btnSave.setEnabled(true);
                    showError(error);
                    return;
                }
                showError(null);
                savedUri = saved;
                fileName.setEnabled(false);
                btnSave.setVisibility(View.GONE);
                savedMsg.setText("Kaydedildi: Galeri › Filmler › Video kucult › " + shownName);
                savedMsg.setVisibility(View.VISIBLE);
                btnShare.setVisibility(View.VISIBLE);
                btnPlay.setVisibility(View.VISIBLE);
            });
        });
    }

    private void endRun(String error) {
        ui.removeCallbacks(poll);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        cardRun.setVisibility(View.GONE);
        cardPick.setVisibility(View.VISIBLE);
        cardSet.setVisibility(View.VISIBLE);
        showError(error);
    }

    private File outFile() {
        return new File(getCacheDir(), "export.mp4");
    }

    // ---------------------------------------------------------------- result actions

    private void share() {
        if (savedUri == null) return;
        Intent s = new Intent(Intent.ACTION_SEND)
                .setType("video/mp4")
                .putExtra(Intent.EXTRA_STREAM, savedUri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(s, "Videoyu paylaş"));
    }

    private void play() {
        if (savedUri == null) return;
        Intent v = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(savedUri, "video/mp4")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(v);
        } catch (Exception e) {
            Toast.makeText(this, "Videoyu açacak uygulama bulunamadı.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (transformer != null) {
            Toast.makeText(this, "İşlem sürüyor. Durdurmak için Durdur'a dokunun.", Toast.LENGTH_LONG).show();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacks(poll);
        if (transformer != null) {
            stopped = true;
            transformer.cancel();
            transformer = null;
        }
        io.shutdown();
        super.onDestroy();
    }

    // ---------------------------------------------------------------- small helpers

    private void showError(String text) {
        pickErr.setText(text == null ? "" : text);
        pickErr.setVisibility(text == null ? View.GONE : View.VISIBLE);
    }

    private static long parseLong(String s) {
        if (s == null) return 0;
        try {
            return Long.parseLong(s.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** A MediaFormat number that may be stored as an int or a float. */
    private static float number(MediaFormat f, String key) {
        try {
            return f.getInteger(key);
        } catch (ClassCastException e) {
            return f.getFloat(key);
        }
    }

    private static int even(double x) {
        return Math.max(2, (int) Math.round(x / 2) * 2);
    }

    private static String fmt(double x) {
        String s = String.format(TR, "%.1f", x);
        return s.endsWith(",0") ? s.substring(0, s.length() - 2) : s;
    }

    private static String mb(long bytes) {
        return fmt(bytes / MB) + " MB";
    }

    private static String clock(double sec) {
        long s = Math.max(0, Math.round(sec));
        return String.format(TR, "%d:%02d", s / 60, s % 60);
    }
}
