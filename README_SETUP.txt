DFC WORLDWIDE COMMUNITY EVENT — GITHUB / SUPABASE SETUP
==========================================================

WHAT IS IN THIS FOLDER
----------------------
- index.html: the DFC Worldwide New Year Command Centre.
- config.js: your project's public Supabase URL and publishable key.
- config.example.js: blank example configuration.
- supabase_setup.sql: database policies and Realtime setup.
- supabase/functions/manage-staff/index.ts: secure staff-account creation.

IMPORTANT: CONFIGURATION
------------------------
The config.js file must be in the SAME folder as index.html. It is already
included at the root of this package.

The key in config.js is the Supabase publishable key, intended for browser use.
Never put a service_role key or secret key in config.js or GitHub.

SIGN-IN
-------
The app accepts either:
- The real email address for an existing Supabase Auth account; or
- A staff username for accounts created through the DFC Staff Management panel.

For the current existing accounts, sign in with the email addresses used when
those Supabase Auth users were created. Do not use the old temporary event-night
passwords. If any password was shared in chat or elsewhere, change it in Supabase.

When the staff-management function creates a new username, it creates the
Supabase login email as username@staff.dfc.invalid. The new staff member signs
in using their username (or that generated email) and the password assigned
during account creation.

ROLES
-----
- Zombi3 and DK: Owner.
- Roc: Chief Operating Officer / Manager.
- Haydz: Direct Executive / Manager.
- Ari: Family account ("Zombi3’s Wife"), not a staff-management role.
- Staff: can register countdown members but cannot manage staff.

Owners can create Staff, Managers, and Owners.
Managers can create Staff only.
Ari's family role does not show staff management and cannot insert member
registrations under the included database policy.

SUPABASE SETUP
--------------
1. Open your Supabase project.
2. Open SQL Editor and run supabase_setup.sql. This updates the existing tables
   and policies; it does not create the Auth users or assign missing profiles.
3. Check Authentication > Users and confirm the existing accounts are active.
4. Check Table Editor > dfc_staff_profiles. Make sure each account has the
   correct profile row and role. Existing user IDs and profiles are not replaced
   by this script.
5. Deploy the Edge Function in this folder:
      supabase functions deploy manage-staff
   Run that command from the project folder after installing/linking the
   Supabase CLI. The function needs the project's SUPABASE_URL,
   SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY environment values.
   The service-role key belongs only in Supabase's function environment, never
   in the website or GitHub repository.
6. Publish the website using GitHub Pages (steps below).

GITHUB PAGES
------------
1. Create a new GitHub repository, for example dfc-worldwide-command-centre.
2. Upload the CONTENTS of this folder to the repository's main/root directory.
   Do not upload the outer ZIP as the only repository file.
3. In the repository, open Settings > Pages.
4. Under Build and deployment, choose Deploy from a branch.
5. Select the main branch and /(root), then Save.
6. Wait for GitHub Pages to publish and open the website URL shown there.
7. Test sign-in and the countdown board on your iPhone and another device.

VOICE / VIDEO / CHAT
--------------------
The app uses Supabase Realtime signalling and browser WebRTC. It requires a
working Supabase connection, a signed-in user, HTTPS, and each device's own
microphone/camera permission. Peer-to-peer calls may fail on restrictive
networks without a TURN relay. Keep the page open in the foreground on iPhone.

SECURITY AND TESTING
--------------------
- Never send passwords or a service-role key in chat.
- Test Zombi3 and DK as Owners.
- Test Roc and Haydz as Managers: they should be able to create Staff only.
- Test Ari: she should not see staff management and should not be able to add
  countdown members under the current family policy.
- Test a Staff account: it should register members but not manage staff.
- If sign-in fails, verify the exact email/username, password, Auth user status,
  and matching dfc_staff_profiles row.
