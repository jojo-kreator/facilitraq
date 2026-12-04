# FaciliTraq

Church facility management as installable apps: an **Android APK**, a **Windows installer** and **Mac installers**. All of them sign in to one shared database (Supabase), so each centre sees only its own records. GitHub builds the apps for you.

## 1. Create the database
1. Sign up at https://supabase.com and create a **New project**. Save the database password somewhere safe.
2. Open **SQL Editor**, paste everything from `supabase/setup.sql`, and press **Run**. It should report success.

## 2. Lock down sign-ups and create your login
1. Under **Authentication**, find the sign-in settings and turn **off** "Allow new users to sign up".
2. Go to **Authentication > Users > Add user > Create new user**. Enter your email and a strong password, and tick **Auto Confirm User**.
3. Back in **SQL Editor**, run this with your own email to make yourself the administrator:

       update public.profiles set role = 'admin' where email = 'you@example.com';

It should say 1 row was affected (or "Success"). Check under **Table Editor > profiles** that your role is `admin`.

## 3. Connect the app
In Supabase, press **Connect** (or **Settings > API Keys**) and copy the **Project URL** and **publishable key** into `web/config.js`. Never use the secret or `service_role` key: it would be inside every copy of the app.

## 4. Upload to GitHub
1. Create a repository at https://github.com.
2. Choose **uploading an existing file** and drag in the contents of this folder, including the `web`, `electron`, `scripts`, `assets` and `supabase` folders. Commit.
3. The build instructions live in a hidden folder that uploads often skip. If your repository has no `.github` folder, choose **Add file > Create new file**, name it exactly `.github/workflows/build.yml`, paste in everything from `build-workflow-copy.txt`, and commit.

## 5. Add the Android signing key (once)
You were given the key separately in `steward-signing-key-KEEP-PRIVATE.zip`. **Never upload that zip or its files to the repository.**
In the repository open **Settings > Secrets and variables > Actions > New repository secret** and add:
- `ANDROID_KEYSTORE_BASE64`: the whole line in `keystore-base64.txt`
- `ANDROID_KEYSTORE_PASSWORD`: the text in `password.txt`

Keep the zip backed up somewhere safe. Updates must be signed with the same key, or phones have to uninstall first.

## 6. Build
Open **Actions > Build apps > Run workflow**. When all jobs are green (allow 15 minutes or so), open **Releases** and download:
- `FaciliTraq-Android.apk` for Android phones
- `FaciliTraq-Windows-Setup.exe` for Windows
- `FaciliTraq-Mac-arm64.dmg` (Apple chip) or `FaciliTraq-Mac-x64.dmg` (Intel Mac)

If a job turns red, open it and copy the last lines of the error.

## 7. Install
- **Android:** open the APK and allow installation from that source when asked.
- **Windows:** if SmartScreen appears, choose **More info > Run anyway**.
- **Mac:** open the dmg and drag FaciliTraq to Applications. If blocked, go to **System Settings > Privacy & Security > Open Anyway**.

These warnings appear because the apps are not signed with paid publisher certificates. Only install files from your own repository.

**Android developer verification:** Google began requiring apps to come from registered developers in some countries in September 2026 and plans to extend this worldwide in 2027. Before then, register: https://developer.android.com/developer-verification

**iPhone is not included.** It needs a paid Apple Developer account and a separate build and distribution setup.

## 8. Set up centres and people
Sign in as administrator. Check **Admin > Church code**, add your centres, then for each manager create a login in Supabase (step 2.2), reload the app and choose their centre under **Admin > People**. Ask them to press **Change password**.

## 9. Test before real use
- [ ] Manager A sees only centre A and has no **Admin** page.
- [ ] You see every centre.
- [ ] A login with no centre sees nothing.
- [ ] On the phone: scan a printed label with the camera, download a label, export the CSV, call a vendor.
- [ ] On the laptop: sign in, add an item, save a label.

## Who can do what
| | Facility manager | Administrator |
|---|---|---|
| See records | Own centre, plus vendors shared with all | Every centre |
| Add and edit spaces, items, faults, PPM, roll calls | Own centre | Every centre |
| Delete items | No (mark the item Retired) | Yes |
| Delete faults, schedules, own vendors | Yes | Yes |
| Add centres, assign people, shared vendors | No | Yes |

## Things to know
- **Internet is required** to view and save records.
- **Free Supabase projects pause after a week without activity**; restore it from the Supabase dashboard. The free plan has **no automatic backups**. Export the register (CSV) monthly, or pay for a plan with backups. The CSV covers items only.
- If two people edit the same record at the same moment, the last save wins. Screens refresh about every minute.
- **Forgotten password:** in SQL Editor run
  `update auth.users set encrypted_password = extensions.crypt('NewTemp-Password1', extensions.gen_salt('bf')) where email = 'person@example.com';`
- **Someone leaves:** delete their user in Supabase, or set their centre to "No centre".
- **Updating the apps:** change the files on GitHub, run **Build apps** again, and install the new files. Apps do not update themselves.
