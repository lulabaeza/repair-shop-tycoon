/**
 * Builds the Android app. Runs after `npm run android:sync` (web build + copy into android/).
 *   npm run android:apk  debug-signed APK, for sideloading to friends
 *   npm run android:aab  release App Bundle signed with the upload key, for Google Play
 * The upload key comes from android/keystore.properties or ANDROID_KEYSTORE_* environment
 * variables (see README). Uses Android Studio's bundled Java when JAVA_HOME is not set.
 * Output goes to apk/repair-shop-tycoon-<version>.<apk|aab>.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const kind = process.argv[2];
if (kind !== 'apk' && kind !== 'aab') {
  console.error('Usage: tsx scripts/android-build.ts <apk|aab>');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const androidDir = join(root, 'android');
const env = { ...process.env };

if (kind === 'aab' && !existsSync(join(androidDir, 'keystore.properties')) && !env.ANDROID_KEYSTORE_FILE) {
  console.error(
    '\nNo upload key configured. Create android/keystore.properties (see README, "Google Play release")\n' +
      'or set ANDROID_KEYSTORE_FILE, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD.',
  );
  process.exit(1);
}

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
const args = `${kind === 'apk' ? 'assembleDebug' : 'bundleRelease'} --console=plain`;
// .bat files need a shell on Windows; the command is one fixed string, nothing user-supplied.
const result = isWindows
  ? spawnSync(`"${gradlew}" ${args}`, { cwd: androidDir, env, stdio: 'inherit', shell: true })
  : spawnSync(gradlew, args.split(' '), { cwd: androidDir, env, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
const built =
  kind === 'apk'
    ? join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk')
    : join(androidDir, 'app/build/outputs/bundle/release/app-release.aab');
mkdirSync(join(root, 'apk'), { recursive: true });
const out = join(root, 'apk', `repair-shop-tycoon-${version}.${kind}`);
copyFileSync(built, out);
console.log(`\n${kind === 'apk' ? 'APK' : 'App Bundle'} ready: ${out}`);
