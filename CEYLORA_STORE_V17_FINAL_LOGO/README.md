# Ceylora Store V17.0 FINAL — Standalone website
Rebranded as Ceylora Store, © 2026 CEYLORA TECHNOLOGIES — Building the Digital Future. Converted from the recovered Ceylon App Store V12.1 Blogger design. Includes Sinhala/English storefront, Android / iPhone / PC Software categories, search, social links, app guide, download pages, WhatsApp paid purchase, and password-protected admin panel. Original SETH NAADA listing retained (LKR 2,500, Coming soon). No APK file was supplied.

## Railway deployment
1. Extract ZIP. Upload project files to a new GitHub repository (package.json and server.js at root).
2. Railway: New Project → Deploy from GitHub repo. Select repository. Start command: `npm start` (Node 20+).
3. In Variables set `ADMIN_PASSWORD` to a strong unique password of at least 12 characters. Set `NODE_ENV=production` and `DATA_DIR=/data`.
4. Attach a persistent Railway volume mounted at `/data` before adding catalog entries. Use one replica. Without a volume, saved changes may disappear on redeploy.
5. Generate a public domain in Networking. Open `/admin`, sign in and add apps. Set APK direct HTTPS download links after hosting the files separately. For PC Software select the PC platform and enter the direct HTTPS EXE/MSI/ZIP installer URL. Free PC downloads use /download/:id/pc and count redirect requests. No direct file upload or online payment processing is included. Paid APKs are delivered manually after payment.
6. Optional AdSense: set `ADSENSE_CLIENT=ca-pub-7371400127772137` (original publisher ID; verify ownership and domain approval first). Auto ads only; no mandatory ad viewing. Social follow/subscribe is optional, as in recovered V12.1. AdSense ads require Google approval.
7. If desired, set your original custom domain through Railway and your DNS provider. The existing legacy SETH NAADA APK may be hardcoded to `https://ceylon-app-store.ai.studio/seth-naada-force-update-v8.png`; that exact domain/path must be routed to this server for legacy clients to see the signal. Otherwise update the Android client to use the new domain. APKs must be signed with the original signing key to update installed apps.

## Local test
`ADMIN_PASSWORD='your-strong-test-password' npm start` then visit http://localhost:3000 and /admin. Windows PowerShell: `$env:ADMIN_PASSWORD='your-strong-test-password'; npm start`.

## Update endpoints
`/seth-naada-force-update-v8.png`: HTTP 404 when inactive; HTTP 200 PNG when force enabled, minimum code > 8, confirmed tested, public APK URL set. Initial version 2.6.0/code 8/minimum 8/force OFF. For 2.7 use version 2.7.0/code 9/minimum 9 only after uploading and testing APK. `/api/seth-naada-update` and `/seth-naada-update.json`: public JSON; do not store private URLs in update settings. Counters record download redirect requests, not installations or completed downloads.

## Limits
Single-server JSON database, admin sessions reset on restart. Use HTTPS in production, persistent disk and backups. Browser UI and Android integration require validation on real devices. Original Blogger XML is provided separately. No app APK included; no live deployment or external account access performed.

## V15 branding
The announcement ticker runs below the sticky main navigation and includes a pause button and reduced-motion support. Footer credits Kavindu Maleesha (Kavi Jay Graphy) and CEYLORA TECHNOLOGIES, with the existing store WhatsApp support number. Verify that number before public deployment. Edit `public/store.html` to change announcements or footer details. No additional email or company social profiles were supplied.

## V16 Universal Update Sync
- `/admin` → Universal Update Center. Select the catalog app and its platform, supply display version, strictly increasing numeric build code, minimum supported code, tested HTTPS installer/store link, release notes and optional required-update flag. Publish only when the new binary is actually available. Each platform has independent release history (latest release only). App IDs are stable; do not rename/reuse them.
- `GET /api/updates/<app-id>/<android|ios|windows>?installed=<numeric-build-code>` returns published, updateAvailable, required, version, code, minimum, message, publishedAt and updateUrl (relative to the website or absolute HTTPS). Unpublished channels return published:false. Use a real installed build code rather than display-version string. A free release redirects to the installer or official store; paid releases route to the store purchase/support page, not private files. iOS uses App Store/TestFlight. The legacy SETH NAADA endpoint is independent; maintain it for old clients as needed.
- Set the production HTTPS website URL, exact app ID and real installed build code in each application's code before compiling. Example integration files are in `integrations/`: Android Kotlin, iOS Swift, Windows Python/Tkinter. These are client integration examples, not compiled applications. All show an in-app dialog with a user-initiated update link; Windows also checks every 15 minutes while running. Android/iOS examples check when the app comes to foreground; add suitable lifecycle scheduling if needed. Samples do NOT enforce the required flag; an app must explicitly implement a blocking update screen if desired. Offline errors never lock out the sample clients. Keep legacy clients compatible. Test installation, signatures and platform distribution before publishing. Native push while closed requires separate FCM/APNs or Windows notification infrastructure, permission and device registration; not included. Already-installed old binaries need a one-time new build with the integration.
- Update publication and catalog changes share the same persistent JSON database. Existing V15 data is retained; releases initialize when first published. Back up /data before upgrading. Do not independently modify a published release's installer link via App Editor unless correcting a known issue; use Publish release for version changes. Paid updates require customer verification and delivery via support; no license service included.

## V17 final release
- Includes the V16 update API, original catalog, running header and developer footer. Fixed release notes appearing in the wrong page container. The copied API template explicitly uses VERSION_CODE; replace it with the installed numeric build code.
- Health endpoint: `/health`. Railway configuration included. Set ADMIN_PASSWORD, DATA_DIR=/data, NODE_ENV=production, and mount a persistent volume at /data before using the admin panel.
- Run `npm test` before deployment. Client examples are not compiled or verified on physical devices. No native background push or live domain is included.

## V17 logo update
The supplied original CEYLORA STORE artwork appears in the header and footer. Only transparent outer margins were cropped for placement; the footer uses a light backing for contrast. The backend and update API remain V17 compatible.
