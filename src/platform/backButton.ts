/**
 * Android back button (app only): steps back toward the shop instead of closing the app.
 * An open sheet closes, the repair close-up returns to the shop, and on the shop itself the
 * app goes to the background (it saves when hidden, like the home button).
 */
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { dismissCurrentModal } from '../ui/modal';

export interface BackButtonDeps {
  closeup: { readonly isOpen: boolean; goBack(): void };
}

export function setUpBackButton(deps: BackButtonDeps): void {
  if (Capacitor.getPlatform() !== 'android') return;
  void App.addListener('backButton', () => {
    if (dismissCurrentModal()) return;
    if (deps.closeup.isOpen) {
      deps.closeup.goBack();
      return;
    }
    void App.minimizeApp();
  });
}
