// Adjusts the Android project that Capacitor generates.
const fs = require('fs');
function edit(file, find, replace) {
  const text = fs.readFileSync(file, 'utf8');
  if (!find.test(text)) throw new Error('Could not update ' + file);
  fs.writeFileSync(file, text.replace(find, replace));
}
const main = 'android/app/src/main';
edit(main + '/AndroidManifest.xml', /<\/manifest>/,
  '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>');
const n = process.env.BUILD_NUMBER || '1';
edit('android/app/build.gradle', /versionCode \d+/, 'versionCode ' + n);
edit('android/app/build.gradle', /versionName "[^"]*"/, 'versionName "1.0.' + n + '"');
fs.rmSync(main + '/res/mipmap-anydpi-v26', { recursive: true, force: true });
fs.cpSync('assets/android', main + '/res', { recursive: true });
