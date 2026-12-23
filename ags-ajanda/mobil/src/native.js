// Telefon köprüsü: yalnız kurulu iOS/Android uygulamasında window.ajanda tanımlanır.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications as LN } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { App } from '@capacitor/app';

const KEYS = ['ags-ajanda-v1', 'ags-notif', 'ags-dur'], TIMER = 900;

if (Capacitor.isNativePlatform()) {
  const android = Capacitor.getPlatform() === 'android';
  const quiet = p => p.catch(e => console.warn(e));
  const granted = async () => (await LN.checkPermissions()).display === 'granted';
  // Android'de tam saatli alarm izni yoksa yaklaşık saatle kurulur; ayar ekranı yalnız kullanıcı istediğinde açılır.
  const exact = async () => !android || (await LN.checkExactNotificationSetting()).exact_alarm === 'granted';
  if (android) quiet(LN.createChannel({ id: 'oturum', name: 'Oturum hatırlatıcıları', importance: 4, vibration: true }));

  let queue = Promise.resolve(), keepT;
  const run = f => (queue = queue.then(f).catch(e => console.warn(e)));

  window.ajanda = {
    // iOS yer açmak için web kayıtlarını silebilir; kopyası uygulama tercihlerinde durur.
    keep() {
      clearTimeout(keepT);
      keepT = setTimeout(() => { for (const key of KEYS) { const value = localStorage.getItem(key); if (value) quiet(Preferences.set({ key, value })); } }, 400);
    },
    async allow() {
      if (await granted()) return true;
      return (await LN.requestPermissions()).display === 'granted';
    },
    plan: (list, ask) => run(async () => {
      const { notifications } = await LN.getPending();
      const old = notifications.filter(n => n.id !== TIMER).map(n => ({ id: n.id }));
      if (old.length) await LN.cancel({ notifications: old });
      if (!list.length || !(await granted())) return;
      const isExactNotification = ask || (await exact());
      await LN.schedule({ notifications: list.map((n, i) => ({
        id: i + 1, title: n.title, body: n.body, channelId: 'oturum', extra: { day: n.day },
        isExactNotification, schedule: { at: new Date(n.at), allowWhileIdle: true },
      })) });
    }),
    timer: (end, topic) => run(async () => {
      await LN.cancel({ notifications: [{ id: TIMER }] });
      if (!end || end <= Date.now() || !(await granted())) return;
      await LN.schedule({ notifications: [{
        id: TIMER, title: 'Süre doldu', body: topic, channelId: 'oturum',
        isExactNotification: await exact(), schedule: { at: new Date(end), allowWhileIdle: true },
      }] });
    }),
    tap: () => quiet(Haptics.impact({ style: ImpactStyle.Light })),
    async share(name, data) {
      const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
      try { await Share.share({ title: name, files: [uri] }); } catch (e) { if (!/cancel/i.test(e?.message || '')) throw e; }
    },
  };

  LN.addListener('localNotificationActionPerformed', a => window.ajandaOpen?.(a.notification.extra?.day || ''));
  App.addListener('backButton', () => (location.hash && location.hash !== '#bugun' ? (location.hash = 'bugun') : App.minimizeApp()));

  if (!localStorage.getItem(KEYS[0])) (async () => {
    let found = false;
    for (const key of KEYS) { const { value } = await Preferences.get({ key }); if (value) { localStorage.setItem(key, value); found ||= key === KEYS[0]; } }
    if (found) location.reload();
  })().catch(e => console.warn(e));
} else {
  // Site sürümü: iPhone'da ana ekrana eklenerek uygulama gibi açılır.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  window.ajandaWeb = {
    install: ios && !installed,
    // iPhone'da dosya, paylaşım sayfasından "Dosyalar'a Kaydet" ile saklanır; paylaşılamıyorsa false döner ve normal indirme denenir.
    async share(name, data, type) {
      const files = [new File([data], name, { type })];
      if (!ios || !navigator.canShare?.({ files })) return false;
      try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') return false; }
      return true;
    },
  };
  if (installed) navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
}
