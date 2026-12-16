import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './ui/styles.css';
import { installErrorLog } from './platform/errorLog';

// First, so errors while starting up can go in a bug report too.
installErrorLog();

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
import { MapSheet } from './ui/map';
import { WorkshopSheet } from './ui/workshop';
import { Music } from './audio/music';
import { getAchievement } from './core/achievements';
import { economy, getBoostItem } from './core/config';
import { formatDuration, formatNumber, setNumberStyle } from './core/format';
import { readMusicOn, readNumberStyle } from './platform/preferences';
import { setUpBackButton } from './platform/backButton';
import { setUpOfflinePlay } from './platform/pwa';
import { achievementBonusText, achievementText, openAchievements } from './ui/achievements';
import { bonusText, SellSheet } from './ui/sell';
import { openSettings } from './ui/settings';
import { GIFT_TEXT, shouldWelcome, showWelcomeBack } from './ui/welcomeBack';
import { DecorSheet } from './ui/decor';
import { OrdersSheet, orderTitle } from './ui/orders';
import { screwsText } from './ui/screws';
import { getRunMilestone } from './core/runMilestones';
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

  setNumberStyle(readNumberStyle());
  const saveStatus = document.createElement('p');
  saveStatus.className = 'save-status';
  saveStatus.setAttribute('role', 'status');
  saveStatus.hidden = true;
  appEl.append(saveStatus);
  const persistence = new Persistence((message) => {
    saveStatus.textContent = message ? `${message} Settings has your save code.` : '';
    saveStatus.hidden = !message;
  });
  await persistence.claimWriter();
  const loaded = persistence.load();
  const game = new Game(loaded.state ?? undefined);
  const sound = new SoundManager();
  sound.installUnlock();
  const music = new Music(sound);
  music.setEnabled(readMusicOn());
  if (isDebugEnabled()) mountDebugPanel(sound, game, persistence);
  const showAchievements = () => openAchievements(appEl, game, sound);
  const hud: Hud = new Hud(
    appEl,
    requireEl('hud'),
    game,
    sound,
    () =>
      openSettings({
        app: appEl,
        sound,
        persistence,
        music,
        onSoundChanged: () => hud.renderMute(),
        openAchievements: showAchievements,
        achievementCount: () => ({
          earned: economy.achievements.filter((a) => game.state.achievements[a.id]).length,
          total: economy.achievements.length,
        }),
      }),
    () => map.open(),
    () => workshop.open(),
    () => orders.open(),
    () => decor.open(),
  );
  const panel: UpgradePanel = new UpgradePanel(
    appEl,
    requireEl('panel'),
    game,
    sound,
    () => hud.displayedCoins,
    () => map.open(),
    () => sellSheet.open(),
    () => orders.open(),
  );
  const orders = new OrdersSheet({ app: appEl, game, sound });
  const decor = new DecorSheet({ app: appEl, game, sound });
  const sellSheet = new SellSheet({
    app: appEl,
    game,
    sound,
    onSold: (gained, reputation) => {
      hud.releaseAll();
      sound.play('unlock');
      celebrateOpening();
      showToast(appEl, `Sold! +${gained} reputation. Every shop you open now earns ${bonusText(reputation)} more.`, 5000);
    },
  });
  const map = new MapSheet({
    app: appEl,
    game,
    sound,
    displayedCoins: () => hud.displayedCoins,
    buy: (cost, action, name) => panel.buy(cost, action, name),
    onOpened: () => celebrateOpening(),
    openSell: () => sellSheet.open(),
  });
  const workshop = new WorkshopSheet({ app: appEl, game, sound, onBuilt: () => celebrateOpening() });
  // The first part ever found: point at the workshop button that just appeared.
  game.on((e) => {
    if (e.type !== 'salvaged') return;
    hud.bumpWorkshop();
    const total = Object.values(game.state.parts).reduce((a, b) => a + b, 0);
    const found = e.finds.reduce((a, f) => a + f.count, 0);
    const anyGadget = Object.values(game.state.gadgets).some(Boolean);
    if (total === found && !anyGadget) {
      // In the close-up the HUD buttons are hidden: wait until the player is back in the shop.
      if (closeup.isOpen) firstPartHint = true;
      else showFirstPartHint();
    }
  });
  // A new achievement: a chime and a toast (after the close-up, like the first-part hint).
  game.on((e) => {
    if (e.type !== 'achievement') return;
    const a = getAchievement(e.id);
    const text = `★ ${a.name}! ${achievementText(a)} ${achievementBonusText(a)}, for good.`;
    if (closeup.isOpen) pendingToasts.push(text);
    else {
      // After whatever caused it has shown its own message (e.g. "Sold!" comes before "Sold out").
      queueMicrotask(() => {
        sound.play('chime');
        showToast(appEl, text, 4500);
      });
    }
  });
  // Orders finished and run milestones: a chime and a toast (after the close-up).
  const announce = (text: string) => {
    if (closeup.isOpen) pendingToasts.push(text);
    else
      queueMicrotask(() => {
        sound.play('chime');
        showToast(appEl, text, 4500);
      });
  };
  game.on((e) => {
    if (e.type === 'order-done') {
      const o = game.state.orders.find((x) => x.id === e.orderId);
      // With the board open, the card itself shows it.
      if (o && !orders.isOpen) announce(`Order done: ${orderTitle(o)}. Claim your golden screws in Orders.`);
    }
    if (e.type === 'run-milestone') {
      const m = getRunMilestone(e.id);
      const record =
        e.previousBest === undefined
          ? `Time: ${formatDuration(e.seconds)}.`
          : e.seconds < e.previousBest
            ? `New best: ${formatDuration(e.seconds)}!`
            : `Best: ${formatDuration(e.previousBest)}.`;
      announce(`${formatNumber(m.earnings)} coins this run! +${screwsText(e.reward)}. ${record}`);
    }
  });
  game.on((e) => {
    if (e.type !== 'boost') return;
    const b = getBoostItem(e.id);
    sound.play('unlock');
    if (b.kind === 'warp') {
      celebrateOpening();
      hud.bump();
      showToast(appEl, `Time warp! ${b.hours} ${b.hours === 1 ? 'hour' : 'hours'} of work done in a blink: +${formatNumber(e.coins)} coins.`, 4000);
    } else {
      showToast(appEl, `Everything earns ×${economy.boosts.incomeMultiplier} for ${formatDuration(game.state.incomeBoostSeconds)} of play!`, 4000);
    }
  });
  const pendingToasts: string[] = [];
  let firstPartHint = false;
  const showFirstPartHint = () => {
    firstPartHint = false;
    showToast(appEl, 'You salvaged a part! Build gadgets from parts in the workshop 🧰', 5000);
  };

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

  const safeArea = () => {
    const cs = getComputedStyle(probe);
    return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  };

  const closeup = new RepairCloseup({
    game,
    tweener,
    particles,
    sound,
    coins: hud,
    safeArea,
    onClosed: () => {
      hud.setCloseupMode(false);
      if (firstPartHint) showFirstPartHint();
      if (pendingToasts.length > 0) sound.play('chime');
      for (const text of pendingToasts) showToast(appEl, text, 4500);
      pendingToasts.length = 0;
    },
  });

  const shop = new ShopScene({
    game,
    tweener,
    particles,
    sound,
    safeTop: () => safeArea().top,
    onBenchTap: () => {
      if (closeup.isOpen || !game.beginRepair()) return;
      hud.setCloseupMode(true);
      closeup.open();
      maybeShowSilentModeHint(appEl);
    },
  });

  app.stage.addChild(shop.root, closeup.root, particles.layer);

  /** Confetti over the wall of the location that just opened. */
  const celebrateOpening = () => {
    particles.burst(sceneEl.clientWidth / 2, sceneEl.clientHeight * SCENE_SHARE * 0.4, {
      count: 40,
      colors: [palette.coin, palette.terracotta, palette.lilac, palette.mint],
      speed: 340,
      size: 6,
      gravity: 500,
      life: 1.2,
      shape: 'chip',
    });
  };

  /** Credit time away; greet the player if it was a real break. */
  const welcome = (offline: OfflineResult) => {
    const gift = game.addOffline(offline);
    const hasTechnicians = Object.values(game.state.devices).some((d) => d.technicians > 0);
    const kind = isModalOpen() ? null : shouldWelcome(offline, hasTechnicians, gift);
    if (!kind) {
      hud.releaseAmount(offline.earned);
      if (gift > 0) showToast(appEl, `${GIFT_TEXT} +${screwsText(gift)}.`, 5000);
      return;
    }
    showWelcomeBack(kind, offline, gift, {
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
  setUpOfflinePlay(appEl, () => persistence.save());
  setUpBackButton({ closeup });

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
    map.update();
    workshop.update();
    sellSheet.update();
    orders.update();
    decor.update();
  });

  if (import.meta.env.DEV) {
    // Handy in the browser console while developing (and used by tests/e2e): __game.state, __game.flow.
    Object.assign(window, { __game: game, __closeup: closeup, __shop: shop });
  }
}

start().catch((err: unknown) => {
  console.error(err);
  const msg = document.createElement('pre');
  msg.className = 'fatal';
  msg.textContent = `Something went wrong while starting the game.\n\n${err instanceof Error ? err.message : String(err)}`;
  document.body.replaceChildren(msg);
});
