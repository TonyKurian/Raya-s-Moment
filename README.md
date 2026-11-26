# Raya’s Moments

The story of Raya, one Moment at a time. Family and anyone with the link can view. Only Tony can upload and edit.

- **Home:** a slideshow of featured prints, her age today, the countdown to her next birthday, "On this day" and a full-screen screensaver.
- **Moments:** one chapter per year, with a bead for each Moment. Tony can edit everything inline: title, words, date, cover, photos, first, birthday and album look.
- **Gallery:** every photo and video, filed by month from the date it was taken. It has bulk upload, select, move, replace, delete and "Make a Moment".
- **Firsts:** the milestone checklist. A first is ticked when a Moment is marked with it.
- **Letters:** family write a letter that stays sealed until a chosen birthday. Tony approves each letter before it shows.
- **Photo book:** each year's Moments as a flip book, which can be printed or saved as a PDF.
- **Installs as an app** on phones, using "Add to Home Screen".

Photos placed in Moments get a soft pink film tone that is added when they are shown. The uploaded originals are never changed, and the Gallery shows them untouched. Tony can turn the tone off for any Moment.

## How it is built

| Part | Where |
|---|---|
| Pages and app code | `public/` (plain HTML, CSS and JS, with no build step) |
| Public API: view, hearts, letters | `functions/api/` |
| Tony's API: upload and edit | `functions/tony/api/`, guarded by `functions/tony/_middleware.js` |
| Photo and video files | `functions/media/`, served from R2 |
| Database tables | `lib/schema.js`, created automatically on first use |
| Sign-in check | `lib/auth.js`, which verifies Cloudflare Access tokens |

Hosting is on Cloudflare Pages, with these pieces:

| Piece | What it does |
|---|---|
| R2 | Stores the files (no fee for viewing) |
| D1 | Stores Moments, Gallery details, firsts and letters |
| Cloudflare Access | Handles Tony's sign-in with a one-time code sent to his email |

### Uploads

When you upload a photo, your phone makes two smaller copies before sending it:

- a fast copy up to 1800 px, for the album;
- a 480 px thumbnail, for the Gallery.

The original is then uploaded untouched. Videos get a poster frame. Videos over 90 MB are uploaded in 50 MB parts.

## Going live (one time, about 15 minutes in the Cloudflare dashboard)

1. **R2 storage.** Go to **R2 Object Storage** and enable it. Cloudflare asks for a card even on the free plan. Then select **Create bucket** and name it `rayas-moments-media`.
2. **Database.** Go to **Storage & Databases → D1**, select **Create**, and name it `rayas-moments`.
3. **The site.**
   1. Go to **Workers & Pages → Create → Pages → Connect to Git**, then pick this repository.
   2. Set the framework preset to **None**.
   3. Leave the build command empty.
   4. Set the build output directory to `public`.
   5. Select **Save and Deploy**.
4. **Connect storage.** Go to the Pages project, then **Settings → Bindings**.
   1. Add **D1 database**: variable name `DB`, database `rayas-moments`.
   2. Add **R2 bucket**: variable name `MEDIA`, bucket `rayas-moments-media`.
5. **Tony's sign-in.**
   1. Go to **Zero Trust**. The first time, pick a team name, for example `rayas`, and choose the Free plan.
   2. Go to **Access → Applications → Add an application → Self-hosted**.
   3. Set the name to Raya's Moments, the domain to `<your-project>.pages.dev`, and the path to `tony`.
   4. Add a policy: Action **Allow**, Include **Emails**, then Tony's email.
   5. For the login method, keep **One-time PIN**.
   6. Save, then copy the **Application Audience (AUD) Tag**.
6. **Settings.** Go to the Pages project, then **Settings → Variables and Secrets**, and add these three:

   | Variable | Value |
   |---|---|
   | `OWNER_EMAIL` | Tony's email (several emails can be separated by commas) |
   | `ACCESS_TEAM` | the team name from step 5, for example `rayas` |
   | `ACCESS_AUD` | the AUD tag from step 5 |

7. **Redeploy** so the new settings apply. In the Pages project, open the **Deployments** tab, press the **⋯** menu at the right of the latest deployment, and choose **Retry deployment**. Any new push to `main` does the same. Then open the site and press **Tony's sign in**.

From then on, every change pushed to the `main` branch goes live by itself.

## Working on it locally

```
npm install
npm run dev          # http://localhost:8788, everyone counts as Tony
npm test             # sign-in check + full browser test (needs the dev server running)
```

To see the family view while running locally, add `?as=family` to the address.

Settings that rarely change, such as her name, her birthday and Dad's name, are at the top of `public/app.js` and in `lib/util.js`.
