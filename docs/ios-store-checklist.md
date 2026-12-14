# JTA: iOS (App Store) checklist

Prepared 13 Dec 2026. Branch `feature/ios-store-prep` (not merged, nothing published). Android / Play Store comes after iOS.

## 1. Order of work
1. Apple Developer enrollment (Individual, client's name): **paid 9 Dec 2026, waiting for Apple's "Welcome" email** (24–48 h, sometimes longer).
2. App Store Connect: accept the **Free Apps agreement**; make the app record (name, Bundle ID `com.jaintyres.jta`, SKU).
3. Build: `npx eas-cli build -p ios --profile production`. EAS asks for the Apple login once (the 2-step code goes to the client's phone).
4. Upload to TestFlight (`eas submit -p ios`), manager tests on their iPhone, **owner says OK**.
5. Submit for App Review as an **Unlisted App** (internal company app), owner presses Publish.
6. Every later change: OTA to the owner's test channel (`preview`) first, then to `production` after the owner's OK
   (see memory note "release-flow-test-first"). Native changes need a new build + store review.

Realistic time after Apple activates the account: build and TestFlight 1–2 days, App Review 1–3 days (a rejection adds a few days).

## 2. Done in this branch
- `app.json`: iOS Bundle ID `com.jaintyres.jta` (**iOS only**; Android package stays `com.salescrm.app` so current APK users are not affected), `supportsTablet: false`, `usesNonExemptEncryption: false` (HTTPS only, no export-compliance question on every build).
- `enableBackgroundRecording: false`: voice recording is foreground only, and Apple rejects unused background modes.
- Location permission text now says what the app really does (check-in + while punched in).
- Public page `GET /privacy` (backend/src/privacy.ts) written from what the app collects; test added.
- EAS `production` environment filled with the 4 public app settings (API URL, Supabase URL / publishable key, map key). It was empty, so a store build would not have known the server. `EXPO_PUBLIC_DEV_LOGIN` was NOT copied (unused by the app).

## 3. Still open (owner decisions)
- **Bundle ID**: `com.jaintyres.jta` **confirmed by the owner (9 Dec 2026)**. It can never change once the app exists in App Store Connect.
- **Contact e-mail** for `/privacy`: set to the address the owner gave (`CONTACT_EMAIL` in `backend/src/privacy.ts`); it is shown publicly. Merge this branch to `main` (Render deploys) to put the page live, then check `https://crm-4wpr.onrender.com/privacy`.
- **Demo login for Apple's reviewer** (also needed for external TestFlight beta review): **built (option A)** on branch `feature/demo-login` (d2ef500, tested, NOT merged / deployed). One salesman number with a fixed code, no WhatsApp message, never a manager.
  To use it: merge that branch to `main` (Render deploys), a manager adds a demo salesman in the app (pick a number that is not `+9190000xxxxx`),
  then set `DEMO_LOGIN_PHONE` + `DEMO_LOGIN_OTP` on Render and put both in the App Review notes. After the review, remove both settings and deactivate the demo salesman.
  Reviewer's visits stay in the database (data is kept for life), so use obviously fake client names.
  Option B (a demo manager limited to demo data) was not built: it needs a demo filter on every manager route.
- **Unlisted App request** (Apple form, after the first build is in review) and the **authorization letter** from the client for using the "JTA" / company name with an Individual account.
- **Account type**: Individual shows the client's personal name as seller. Can be converted to Organization later through Apple support.

## 4. Known iOS gaps in the app
- **Next-visit "Pick date"**: Android uses its native dialogs; iPhone now shows a date + time spinner on the form (Cancel / Done). Written and type-checked, **not run on an iPhone yet**: test it on the first TestFlight build.
- Android APK users and iPhone users share one server and one database, so no backend change is needed for iOS.
- Apple's "delete account in the app" rule applies to apps with sign-up. JTA has none (managers add people), so it does not apply.

## 5. Answers for the App Store Connect "App Privacy" form
Data is linked to the user and used for app functionality only; nothing is used for tracking or advertising; nothing is sold.

| Apple category | Collected | Why |
|---|---|---|
| Contact info: Name, Phone number | Yes | Sign-in, manager's team list |
| Location: Precise location | Yes | Check-in and live position while punched in |
| User content: Photos, Audio data, Other user content | Yes | Check-in selfie, attached photos, voice notes, visit notes and orders |
| Identifiers, usage data, diagnostics, purchases | No | — |

Privacy Policy URL: `https://crm-4wpr.onrender.com/privacy` (after the branch is merged and `CONTACT_EMAIL` is filled).

## 6. Text for "App Review Information" (fill after the demo login exists)
"JTA is an internal sales-visit app of Jain Tyres & Automobiles. Accounts are created by the company, there is no public sign-up. Sign in with the demo number and code below. Salesmen punch in, start a visit with a check-in selfie and location, fill the visit form (client, order with quantity, note, voice note, next visit) and see their own visits. Managers see live team status, map, reports and add salesmen; manager screens are shown in the attached screenshots."

## 7. Screenshots needed (iPhone, from the real app)
Login, salesman home, check-in, meeting form with order, manager dashboard, team map. Apple needs the 6.9" size set; they can be taken from a TestFlight build on the manager's iPhone.

## 8. Rejection-risk review (9 Dec 2026)
Apple's most common rejection reasons were checked against this app. Nobody can promise approval; this lowers the risk.

**Fixed in code (branch `feature/ios-store-prep`)**
- Background mode: `UIBackgroundModes = audio` was still being added (the audio plugin defaults `enableBackgroundPlayback` to true). Now off. The app plays and records only in the foreground.
- Unused permission texts removed: Face ID, "Always" location, motion, temporary full accuracy. The iPhone now asks only for camera, microphone, photos and location (when in use), each with a text that says what it is really for.
- App Transport Security: arbitrary loads switched off (the app uses only https).
- The login screen claimed "Next time: face unlock or fingerprint", which the app does not have. Removed (Apple rejects features that are claimed but missing).
- "Map view coming soon" (shown when there is no map key) reworded; Apple rejects "coming soon" text.
- Privacy policy: public `/privacy` page plus a "Privacy policy" link on the login screen.
- Review login: `feature/demo-login` (see section 3).
- iPhone bundle: `npx expo export --platform ios` builds without errors (7 MB). This proves the code bundles for iOS, not that it runs.

**Risks that code cannot remove (do these)**
1. **The server must be always on during review** (Render `1c-2g`, paid). A sleeping server makes the first request take ~50 s and Apple writes "app did not load".
2. **Demo login must be live and written in the review notes** before submitting.
3. **The app has never run on an iPhone.** Test the whole flow on TestFlight before submitting: login, punch in, check-in with selfie, order with quantity, voice note, map, sign out. Crashes found by Apple's reviewer are rejections.
4. Reviewer cannot see manager screens (the demo account is a salesman): say so in the review notes and attach manager screenshots.
5. Internal company app: ask for **Unlisted** distribution and explain in the notes that it is for the company's employees. Public listing of an internal tool can be refused.
6. Employee location tracking must be clearly disclosed: permission text, policy page and review notes all say it (only when punched in and the app is open).
7. Screenshots and description must show only what the app really does.
8. Keep the client's authorization letter ready if Apple asks about the company name.
