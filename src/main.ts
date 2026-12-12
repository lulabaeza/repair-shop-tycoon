import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './ui/styles.css';

import { Application } from 'pixi.js';
import { SoundManager } from './audio/sound';
import { Game } from './core/game';
import type { OfflineResult } from './core/offline';
import { Persistence } from './platform/persistence';
import { palette } from './render/palette';
import { Particles } from './render/particles';
import { RepairCloseup } from './render/repairCloseup';
import { ShopScene } from './render/shopScene';
import { Tweener } from './render/tween';
import { isDebugEnabled, mountDebugPanel } from './ui/debugPanel';
import { Hud } from './ui/hud';
import { UpgradePanel } from './ui/upgradePanel';
import { openSettings } from './ui/settings';
import { shouldWelcome, showWelcomeBack } from './ui/welcomeBack';
import { isModalOpen } from './ui/modal';
import { showToast } from './ui/toast';
import { maybeShowSilentModeHint } from './ui/toast';

/** Share of the screen height used by the shop scene. Keep in sync with --scene-share in styles.css. */
const SCENE_SHARE = 0.55;

function requireEl(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} element`);
  return el;
}

async function start(): Promise<void> {
  const appEl = requireEl('app');
  const sceneEl = requireEl('scene');
  const probe = requireEl('safe-probe');

  // Pixi text needs the font loaded before it measures anything.
  await Promise.all(['600', '700', '800'].map((w) => document.fonts.load(`${w} 16px Nunito`)));

  const persistence = new Persistence();
  const loaded = persistence.load();
  const game = new Game(loaded.state ?? undefined);
  const sound = new SoundManager();
  sound.installUnlock();
  if (isDebugEnabled()) mountDebugPanel(sound, game, persistence);
  const hud: Hud = new Hud(appEl, requireEl('hud'), game, sound, () =>
    openSettings({ app: appEl, sound, persistence, onSoundChanged: () => hud.renderMute() }),
  );
  const panel = new UpgradePanel(appEl, requireEl('panel'), game, sound, () => hud.displayedCoins);

  const app = new Application();
  await app.init({
    background: palette.wall,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 3),
    autoDensity: true,
    width: Math.max(1, sceneEl.clientWidth),
    height: Math.max(1, sceneEl.clientHeight),
  });
  sceneEl.appendChild(app.canvas);

  const tweener = new Tweener();
  const particles = new Particles();

  const closeup = new RepairCloseup({
    game,
    tweener,
    particles,
    sound,
    coins: hud,
    safeArea: () => {
      const cs = getComputedStyle(probe);
      return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
    },
    onClosed: () => hud.setCloseupMode(false),
  });

  const shop = new ShopScene({
    game,
    tweener,
    particles,
    sound,
    onBenchTap: () => {
      if (closeup.isOpen || !game.beginRepair()) return;
      hud.setCloseupMode(true);
      closeup.open();
      maybeShowSilentModeHint(appEl);
    },
  });

  app.stage.addChild(shop.root, closeup.root, particles.layer);

  /** Credit time away; greet the player if it was a real break. */
  const welcome = (offline: OfflineResult) => {
    game.addOffline(offline);
    const hasTechnicians = Object.values(game.state.devices).some((d) => d.technicians > 0);
    const kind = isModalOpen() ? null : shouldWelcome(offline, hasTechnicians);
    if (!kind) {
      hud.releaseAmount(offline.earned);
      return;
    }
    showWelcomeBack(kind, offline, {
      app: appEl,
      sound,
      coinTarget: () => hud.coinTarget(),
      onCoinLanded: (left) => {
        hud.releaseShare(left);
        hud.bump();
      },
      onDone: () => hud.releaseAmount(Number.POSITIVE_INFINITY),
    });
  };
  if (loaded.offline) welcome(loaded.offline);
  if (loaded.unreadable) showToast(appEl, 'Your old save couldn’t be read, so a new shop opened. A copy was kept.', 6000);
  persistence.attach(game, welcome);

  const resize = () => {
    const w = Math.max(1, sceneEl.clientWidth);
    const h = Math.max(1, sceneEl.clientHeight);
    app.renderer.resize(w, h);
    shop.layout(w, Math.round(h * SCENE_SHARE));
    closeup.resize(w, h);
  };
  new ResizeObserver(resize).observe(sceneEl);
  resize();

  app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000;
    game.frame(dt);
    tweener.tick(ticker.deltaMS);
    particles.tick(dt);
    shop.update(dt);
    closeup.update(dt);
    hud.update();
    panel.update();
  });

  if (import.meta.env.DEV) {
    // Handy in the browser console while developing: __game.state, __game.flow.
    Object.assign(window, { __game: game, __closeup: closeup });
  }
}

start().catch((err: unknown) => {
  console.error(err);
  const msg = document.createElement('pre');
  msg.className = 'fatal';
  msg.textContent = `Something went wrong while starting the game.\n\n${err instanceof Error ? err.message : String(err)}`;
  document.body.replaceChildren(msg);
});
