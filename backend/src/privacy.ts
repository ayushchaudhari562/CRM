// Privacy policy page, served at GET /privacy (the App Store and Play Store need a public link).
// Written to match what the app really does. If the app collects something new, update this page too.
// CONTACT_EMAIL is shown to the public on this page. Change it here if the company wants another address.
const CONTACT_EMAIL = 'baidp707@gmail.com';

export const PRIVACY_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>JTA Privacy Policy</title>
<style>
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; max-width: 720px; margin: 0 auto; padding: 24px; line-height: 1.6; color: #1b1b1b; }
  h1 { font-size: 1.6rem; } h2 { font-size: 1.1rem; margin-top: 1.6rem; }
  li { margin: 4px 0; } small { color: #666; }
</style>
</head>
<body>
<h1>JTA Privacy Policy</h1>
<small>Effective 9 December 2026</small>

<p>JTA is a sales-visit app used by the salesmen and managers of Jain Tyres &amp; Automobiles ("the company").
It is not a public app: accounts are created by the company, and there is no public sign-up.</p>

<h2>What the app collects</h2>
<ul>
  <li><b>Name and mobile number</b>, entered by your manager, used to sign you in.</li>
  <li><b>Work attendance:</b> the times you punch in and punch out.</li>
  <li><b>Location:</b> at each check-in, and about once a minute while you are punched in and the app is open, so your manager can see your position and route during work hours. The app does not send your location when you are punched out, and it does not track you in the background when the app is closed.</li>
  <li><b>Visit details:</b> client and shop names, shop address, notes, outcome, items ordered with quantity, and follow-up dates.</li>
  <li><b>Photos and audio you create in the app:</b> a check-in selfie, photos you attach, and voice notes you choose to record.</li>
</ul>

<h2>How it is used</h2>
<p>To confirm that visits happened, to let managers monitor the field team and see reports, to record orders, and to send
you your login code and visit reminders on WhatsApp. It is not used for advertising and it is not sold.</p>

<h2>Who else handles the data</h2>
<ul>
  <li><b>Supabase</b> (database and file storage) and <b>Render</b> (server) store and process the data for the company.</li>
  <li><b>Meta (WhatsApp Business Platform)</b> delivers login codes and reminders to your number.</li>
  <li><b>Ola Maps</b> draws the map and turns a check-in position into a street address, so coordinates are sent to it for that.</li>
</ul>

<h2>Who can see it</h2>
<p>A salesman can see only their own data. Managers of the company can see the data of the whole team.</p>

<h2>How long it is kept</h2>
<p>Visit records, photos and voice notes are kept as business records for as long as the company needs them.</p>

<h2>Security</h2>
<p>Data travels over HTTPS, files are stored privately, and access is limited by role.</p>

<h2>Your choices</h2>
<p>You can sign out in the app at any time. To correct or delete your data, or to ask a question, contact the company at
<b>${CONTACT_EMAIL}</b>. The app is not meant for children.</p>

<h2>Changes</h2>
<p>If this policy changes, the new version will be published on this page with a new date.</p>
</body>
</html>`;
