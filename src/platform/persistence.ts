/**
 * Browser glue for saving: loads the save at start, credits time away, and autosaves
 * every 10 s, when the page is hidden, on pagehide and after purchases.
 * The rules live in core/save.ts and core/offline.ts; this file only wires them to the page.
 */
import { computeOffline, type OfflineResult } from '../core/offline';
import { exportCode, importCode, readSave, writeSave, type KeyValueStore, type LoadResult } from '../core/save';
import type { Game } from '../core/game';
import type { GameState } from '../core/state';

const AUTOSAVE_MS = 10_000;

/** localStorage, or an in-memory stand-in if storage is blocked (private mode quirks). */
function browserStore(): KeyValueStore {
  try {
    const probe = '__rst_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    const mem = new Map<string, string>();
    return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  }
}

export interface LoadedGame {
  state: GameState | null;
  /** Time away since the last save; null for a new game. */
  offline: OfflineResult | null;
  /** The stored save couldn't be read (kept as a backup); a new game started. */
  unreadable: boolean;
}

export class Persistence {
  readonly store: KeyValueStore = browserStore();
  private game: Game | null = null;
  /** Epoch ms of the last write (offline time counts from here). */
  private lastSavedAt = Date.now();
  /** When true, nothing is written (used right before a deliberate reload). */
  private frozen = false;
  private hiddenAt: number | null = null;

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Read the save and work out the time away. Call before creating the Game. */
  load(): LoadedGame {
    const r: LoadResult = readSave(this.store);
    if (r.kind === 'none') return { state: null, offline: null, unreadable: false };
    if (r.kind === 'error') {
      console.warn(`Save could not be read (${r.error}); a backup was kept and a new shop started.`);
      return { state: null, offline: null, unreadable: true };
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
    window.addEventListener('pagehide', () => this.save());
  }

  save(): void {
    if (!this.game || this.frozen) return;
    const now = this.now();
    try {
      writeSave(this.store, this.game.state, now);
      this.lastSavedAt = now;
    } catch (e) {
      // Storage full or blocked: keep playing; the next save tries again.
      console.warn('Saving failed', e);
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
  importAndReload(code: string): void {
    const save = importCode(code);
    this.frozen = true;
    writeSave(this.store, save.state, this.now());
    location.reload();
  }

  /** Debug: pretend the player closed the game `seconds` ago, then reload. */
  debugAwayAndReload(seconds: number): void {
    if (!this.game) return;
    this.frozen = true;
    writeSave(this.store, this.game.state, this.now() - seconds * 1000);
    location.reload();
  }
}
