import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './ui/styles.css';

import { ShopScene } from './render/shopScene';
import { mountPanel } from './ui/panel';

function requireEl(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} element`);
  return el;
}

async function start(): Promise<void> {
  // Importing panel.ts loads and validates economy.json; a broken file fails here, loudly.
  mountPanel(requireEl('panel'));
  const scene = new ShopScene();
  await scene.mount(requireEl('scene'));
}

start().catch((err: unknown) => {
  console.error(err);
  const msg = document.createElement('pre');
  msg.className = 'fatal';
  msg.textContent = `Something went wrong while starting the game.\n\n${err instanceof Error ? err.message : String(err)}`;
  document.body.replaceChildren(msg);
});
