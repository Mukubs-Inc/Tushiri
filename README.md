# Tushiri and Magamba FM

This project contains two separate apps: the original Tushiri game at `index.html` and the Magamba FM radio player at `radio.html`.

Magamba FM includes Midnight and Retro Radio skins. Use the ◐ appearance button in the header to switch skins; the selection is saved in the current browser. Ambient background, artwork, and retro dial animations respect the device's reduced-motion preference.

The radio Library lets listeners search and play published episodes. Admins can add a title and artist or host during upload, then edit those details from the Library. Filenames are only used as a suggested title.

## Open the apps

- Game: open `index.html` or visit the site root.
- Radio: open `radio.html` or visit `/radio.html`.
- For local testing, serve the repository folder:
  ```bash
  python3 -m http.server 8000
  ```
  Then visit `http://localhost:8000` for the game or `http://localhost:8000/radio.html` for the radio.

## Magamba FM Supabase setup

1. In the Supabase SQL Editor, run `supabase-setup.sql`. If you already ran it, run it again to raise the episode bucket limit to 5 GB.
2. In **Authentication → Users**, create an account for the station administrator.
3. In the SQL Editor, grant that account upload access. Replace the email with the admin account email:
   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'admin@example.com'
   on conflict (user_id) do nothing;
   ```
4. `supabase-config.js` contains the project's URL and publishable key. The publishable key is intended for browser use; access is restricted by the database and storage policies created by the SQL setup.
5. In **Storage → Settings**, set the project's global maximum file size to 5 GB if your Supabase plan allows it. The bucket is configured for the same maximum.
6. Serve or deploy the site over HTTPS. Open `/radio.html`, sign in with the admin account, open **Library**, and choose **Upload episode**. Enter a listener-facing title and artist or host before publishing. To update existing episodes, use **Edit** beside a Library item. Large files use resumable uploads and show transfer progress. Keep the page open until the upload finishes.

Only authorized admin accounts can upload or manage episode records. Listeners can browse, search, and play published episodes without signing in. The upload form accepts common audio types including MP3, M4A/M4B, AAC, WAV, FLAC, OGG/OPUS, AIFF, AMR, WebM, and WMA. M4A-family files are stored with the standard `audio/mp4` media type. Accepted file types are not guaranteed to play in every browser: codec support varies, and this static app does not transcode audio. MP3, AAC, and WAV are broadly compatible. Actual maximum file size is subject to Supabase's project plan and global Storage limit.

## Publish with GitHub Pages
1. Create a new GitHub repository.
2. Add a remote and push your branch:
   ```bash
git remote add origin https://github.com/<your-user>/<repo>.git
git branch -M main
git push -u origin main
```
3. In GitHub repository settings, enable Pages from the `main` branch.

## Files
- `index.html`, `styles.css`, `game.js` — original Tushiri game
- `radio.html`, `radio.css`, `radio.js` — Magamba FM radio player and Supabase integration
- `supabase-config.js` — Supabase project URL and publishable key
- `supabase-setup.sql` — database, storage bucket, and access policies
