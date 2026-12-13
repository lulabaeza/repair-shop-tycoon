/**
 * Builds the installable Android APK (debug-signed, fine for sideloading to friends):
 *   npm run android:apk
 * Runs after `npm run android:sync` (web build + copy into android/). Uses Android Studio's
 * bundled Java when JAVA_HOME is not set, and copies the result to apk/repair-shop-tycoon-<version>.apk.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const androidDir = join(root, 'android');
const env = { ...process.env };

if (!env.JAVA_HOME) {
  const studioJdk = [
    'C:/Program Files/Android/Android Studio/jbr',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    '/opt/android-studio/jbr',
  ].find((p) => existsSync(p));
  if (studioJdk) env.JAVA_HOME = studioJdk;
}

const isWindows = process.platform === 'win32';
const gradlew = join(androidDir, isWindows ? 'gradlew.bat' : 'gradlew');
const args = 'assembleDebug --console=plain';
// .bat files need a shell on Windows; the command is one fixed string, nothing user-supplied.
const result = isWindows
  ? spawnSync(`"${gradlew}" ${args}`, { cwd: androidDir, env, stdio: 'inherit', shell: true })
  : spawnSync(gradlew, args.split(' '), { cwd: androidDir, env, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
const built = join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk');
mkdirSync(join(root, 'apk'), { recursive: true });
const out = join(root, 'apk', `repair-shop-tycoon-${version}.apk`);
copyFileSync(built, out);
console.log(`\nAPK ready: ${out}`);
