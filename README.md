# TVTT Artist Directory

Static GitHub Pages site for [artist.treasurevalleytechtavern.com](https://artist.treasurevalleytechtavern.com/). TVTT Core supplies the directory cards, artist profile refreshes and shows. The Control Room reserves profile URLs, generates HTML and records upload confirmations.

## One-time setup

1. In the TVTT Core Supabase SQL Editor, run the unapplied Artist Directory migrations from the `tvtt-control-room` checkout in order: `20261201000600_tvtt_artist_directory.sql` for the directory and `20261201000700_tvtt_artist_directory_tickets.sql` for next-show tickets and admission status. The first migration starts with zero artists included. Existing access policies stay in place.
2. Start the updated Control Room. For a hosted Control Room, deploy its updated static build. The directory uses the TVTT Core browser publishable key in `assets/config.mjs`.
3. In this GitHub repository, open **Settings → Pages**. Choose **Deploy from a branch**, then **main / (root)**. Verify the domain in GitHub. In the repository’s Pages settings, save `artist.treasurevalleytechtavern.com` as the custom domain. Then add the DNS CNAME `artist` pointing to `treasurevalleytechtavern.github.io`. Enable **Enforce HTTPS** when available. GitHub adds the repository’s `CNAME` file when the domain is saved. [GitHub Pages custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)

## Publish an artist

1. In Control Room, open **Artists**, select the artist, and expand **TVTT Artist Directory**. Set the registry status to **Active**. Review the public biography, short description, photo and links. Set the region to **Treasure Valley** for a local artist and use the artist’s actual home region when known.
2. Check **Include in TVTT Artist Directory**, review the slug and choose **Save inclusion**. The first save reserves that path for the artist.
3. For eligible directly linked managed artist organizations, approve **Part of the Tavern** if authorized for public display. Enter the actual client relationship start date if known. Without a date, that relationship sorts after dated relationships in its group and ties sort alphabetically.
4. Choose **Generate artist HTML**, then **Download index.html**. In this repository, commit it as the path shown in Control Room, such as `oathbound/index.html`.
5. After GitHub Pages deploys, open the public URL and verify the page. Choose **Confirm page is published** in Control Room. Choose **Download sitemap.xml** and replace the file at this repository’s root.

The generated page contains a searchable static profile. The deployed page refreshes public artist fields and shows by artist ID. The show list stays empty until TVTT Core has an approved, announced event and website publication with the artist confirmed on the lineup. Past events need existing website publication history. The Control Room content preview shows the profile fields and links before upload.

Set **Spotify URL** on the artist record to their Spotify artist profile to display the artist player. The profile loads one responsive Spotify iframe as the visitor approaches it.

## Publish a ticket link

In **Control Room → Events → Tickets and admission**, enter the ticket URL, set its availability, and enable **Show on approved websites** for that link. Set ticket on-sale dates, presale type, and sale windows as applicable. The site uses the first available public URL, prioritizing the primary ticket link. It shows **Get Tickets** on the artist's next-show card and in the profile's upcoming shows. Explicit free, sold-out, and door-only states come from the same event data.

Set the event's **Event information URL** or **Facebook event URL** to add **View Show** on the profile. The site uses those recorded URLs for public event details. Existing artist pages load the shared renderer and pick up these changes on refresh after deployment and migration.

## Update or unpublish an artist

- **Update.** Edit the artist in Control Room, generate a fresh `index.html`, and replace the file in the same folder. This refreshes the static profile, search metadata, and social preview. Live fields and events update on page load.
- **Unpublish.** Clear the inclusion checkbox and save. Delete the artist’s `index.html`, replace the root sitemap with the fresh Control Room export, and let GitHub Pages redeploy. Deactivation also removes an artist from the live directory and clears confirmation. Export and deploy the sitemap again after deactivation. Previously published data can persist in Git history or external caches.

## Shared code and future publishing

`assets/artist-sort-v1.mjs` pins the shared TVTT artist-name comparator alongside the GitHub Pages assets. It ignores case, decorative punctuation, and a leading standalone A, An, or The. The Recommended sort uses the feed's priority rank before comparing names, so client seniority stays private and takes precedence. Migration `20261202000200_tvtt_artist_directory_sort_rank.sql` supplies that rank. With an older feed, the directory retains the server's client order and applies the comparator within the remaining Recommended groups.

`assets/profile-template.mjs` exports the profile HTML and sitemap generators as pure JavaScript functions and also provides the browser rendering helpers. Update the Control Room’s `profile-template.mjs` copy when this source changes. CSS, icon assets, and live data modules are shared by all deployed pages.

`assets/show-card.mjs` exports the show card and its ticket controls separately. Other TVTT sites can reuse them with their public show feed. Pass a publication-filtered `ticket_url`, public `status`, `admission_type`, and `ticket_status`, and set `past: true` for archived listings.

A future GitHub Actions workflow can use the same generators. Fetch approved records through a publisher-scoped credential kept in GitHub Actions secrets, generate the approved profiles and sitemap, and remove obsolete pages using a manifest of previously generated paths. Confirm newly deployed pages after Pages succeeds. Start with `workflow_dispatch` and add a Sunday night schedule using `America/Boise` when ready. [GitHub Actions schedule syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule)

Platform icons are from [Simple Icons](https://simpleicons.org/). The license is included in `assets/simple-icons-LICENSE.md`.
