/**
 * Browser glue for saving: loads the save at start, credits time away, and autosaves
 * every 10 s, when the page is hidden, on pagehide and after purchases.
 * The rules live in core/save.ts and core/offline.ts; this file only wires them to the page.
 */
import { Capacitor } from '@capacitor/core';
import { computeOffline, type OfflineResult } from '../core/offline';
import { economy } from '../core/config';
import { exportCode, importCode, readSave, serializeSave, SAVE_KEY, type LoadResult } from '../core/save';
import type { Game } from '../core/game';
import type { GameState } from '../core/state';

const AUTOSAVE_MS = 10_000;

export interface LoadedGame {
  state: GameState | null;
  /** Time away since the last save; null for a new game. */
  offline: OfflineResult | null;
  /** The stored save couldn't be read (kept as a backup); a new game started. */
  unreadable: boolean;
}

export class Persistence {
  private game: Game | null = null;
  /** Epoch ms of the last write (offline time counts from here). */
  private lastSavedAt = Date.now();
  /** When true, nothing is written (used right before a deliberate reload). */
  private frozen = false;
  private hiddenAt: number | null = null;
  private releaseWriter: (() => void) | null = null;
  private expectedSave: string | null = null;
  private blocked: string | null = null;

  constructor(
    private readonly report: (message: string | null) => void,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Take ownership before loading the save. Other tabs can preview the shop. */
  async claimWriter(): Promise<void> {
    // The Android app is one WebView with one copy of the game: no other tab to guard against, and
    // its WebView must never be able to stop the game from starting.
    const native = Capacitor.isNativePlatform();
    if (!navigator.locks) {
      if (!native) this.block('This browser cannot safely save this shop.');
      return;
    }
    await new Promise<void>((ready) => {
      // A lock request that never answers must not leave the player on an empty screen.
      const giveUp = setTimeout(() => {
        if (!native) this.block('Couldn’t open this shop for saving. Reload to try again.');
        ready();
      }, 2000);
      const done = () => {
        clearTimeout(giveUp);
        ready();
      };
      void navigator.locks.request(SAVE_KEY, { ifAvailable: true }, (lock) => {
        if (!lock) {
          this.block('Another tab owns this shop. Close it and reload here to save progress.');
          done();
          return;
        }
        return new Promise<void>((release) => {
          this.releaseWriter = release;
          done();
        });
      }).catch(() => {
        if (!native) this.block('Couldn’t open this shop for saving. Reload to try again.');
        done();
      });
    });
  }

  private block(message: string): void {
    this.blocked = message;
    this.report(message);
  }

  /** Read the save and work out the time away. Call before creating the Game. */
  load(): LoadedGame {
    const empty = { state: null, offline: null, unreadable: false };
    let r: LoadResult;
    try {
      this.expectedSave = localStorage.getItem(SAVE_KEY);
      // Only the active writer may create a backup during recovery.
      r = readSave(localStorage, economy, !this.blocked);
    } catch {
      this.block('Couldn’t read this device’s saved shop. Reload when storage is available.');
      return empty;
    }
    if (r.kind === 'none') return empty;
    if (r.kind === 'error') {
      if (!r.backupKept && !this.blocked) {
        this.block('Couldn’t back up the unreadable save. The original is protected. Free up storage and reload.');
      }
      return { ...empty, unreadable: r.backupKept };
    }
    const offline = computeOffline(r.save.state, r.save.lastSavedAt, this.now());
    return { state: r.save.state, offline, unreadable: false };
  }

  /**
   * Start autosaving. `onReturn` is called when the page comes back after being hidden, with
   * the time away credited the same way as a closed game.
   */
  attach(game: Game, onReturn: (offline: OfflineResult) => void): void {
    this.game = game;
    this.save();
    setInterval(() => {
      // While hidden, the time away is credited on return; saving now would restart its clock.
      if (!document.hidden) this.save();
    }, AUTOSAVE_MS);
    game.on((e) => {
      if (e.type === 'bought' || e.type === 'sold') this.save();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.save();
        this.hiddenAt = this.lastSavedAt;
      } else if (this.hiddenAt !== null) {
        const away = computeOffline(game.state, this.hiddenAt, this.now());
        this.hiddenAt = null;
        onReturn(away);
        this.save();
      }
    });
    window.addEventListener('pagehide', () => {
      if (this.hiddenAt === null) this.save();
      this.frozen = true;
      this.releaseWriter?.();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) location.reload();
    });
  }

  save(): void {
    if (!this.game || this.frozen || this.blocked) return;
    const now = this.now();
    if (this.tryWrite(this.game.state, now)) this.lastSavedAt = now;
  }

  private tryWrite(state: GameState, now: number): boolean {
    if (this.blocked || this.frozen || !this.releaseWriter) return false;
    try {
      // This also catches writes from older game builds that don't take the lock.
      if (localStorage.getItem(SAVE_KEY) !== this.expectedSave) {
        this.block('The saved shop changed in another tab. Reload to use the latest save.');
        return false;
      }
      const serialized = serializeSave(state, now);
      localStorage.setItem(SAVE_KEY, serialized);
      this.expectedSave = serialized;
      this.report(null);
      return true;
    } catch (e) {
      console.warn('Saving failed', e);
      this.report('Progress could not be saved to this device.');
      return false;
    }
  }

  exportCode(): string {
    if (!this.game) throw new Error('No game to export');
    return exportCode(this.game.state, this.now());
  }

  /**
   * Replace the shop with one from a save code, then reload. Throws SaveError for a bad code
   * (nothing is changed then). The imported shop starts its offline clock now.
   */
  importAndReload(code: string): boolean {
    const save = importCode(code);
    return this.replaceAndReload(save.state, this.now());
  }

  /** Debug: pretend the player closed the game `seconds` ago, then reload. */
  debugAwayAndReload(seconds: number): void {
    if (!this.game) return;
    this.replaceAndReload(this.game.state, this.now() - seconds * 1000);
  }

  private replaceAndReload(state: GameState, now: number): boolean {
    if (!this.tryWrite(state, now)) return false;
    this.frozen = true;
    location.reload();
    return true;
  }
}
