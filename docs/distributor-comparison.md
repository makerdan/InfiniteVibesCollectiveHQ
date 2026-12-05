# Distributor comparison

**Reviewed:** 2026-12-05  
**Status:** Informational only. The project remains distributor-neutral; no account was connected and no release was submitted.

Prices below are the public U.S. prices shown on the review date. Taxes, optional extras, future price changes, and existing releases are excluded.

| Candidate | Catalog fit and pricing | Stores and workflow | API/MCP and royalty reports |
|---|---|---|---|
| **ONCE** | $1 per human track or $2 per AI-detected track at base credit pricing, paid once; larger credit packs discount the rate. No annual subscription or ONCE royalty commission. A hypothetical 120 human-track batch uses 120 credits: a 100-credit pack ($88) plus a 20-credit pack ($19) totals **$107**. | Official docs list 30+ stores, including Spotify, Apple Music, YouTube Music, TikTok, Amazon Music, and Tidal. No physical distribution; YouTube Content ID is not bundled and is currently limited to ONCE Insiders or approved partners. Workflow supports drafts, checks, quotes, submission, and delivery status. | Public REST API and MCP docs cover distribution. The API supports draft, quote, submit, status, and reporting endpoints. Stream analytics are documented; royalty exports are being enabled in stages and may return `403` until enabled for the account. |
| **DistroKid** | Musician plan displays **$24.99/year** for one artist with unlimited uploads and no distributor commission. Optional extras can add cost. If the subscription lapses, releases may be removed unless the per-release Leave a Legacy extra is added. | Delivers to **150+** services and lets the artist select stores during upload; examples include Spotify, Apple Music, YouTube Music, TikTok, Amazon Music, Tidal, and Deezer. Upload audio/artwork, enter release details, review, and submit. | No public general-purpose distribution API or MCP documentation was located in the official pages reviewed. This does not establish whether private access is available. The official Bank provides detailed earnings reports. |
| **TuneCore** | Core plan displays **$22.99/year** for unlimited releases to 150+ digital stores. Other annual and pay-per-release plans exist, but the public page reviewed did not show a current pay-per-release price. Some social-platform revenue has a displayed 20% fee; features vary by plan. | Lists **150+** stores, including Spotify, Apple Music, TikTok, Amazon Music, and Tidal. Create a release in the dashboard, submit it for content review, then deliver to stores. TuneCore recommends uploading 3–4 weeks before the target date. | No public general-purpose distribution API or MCP documentation was located in the official pages reviewed. This does not establish whether private access is available. Monthly sales reports and downloadable CSVs are documented; features vary by plan. |

## Confirmed facts

- For a large batch, the DistroKid and TuneCore annual plans have lower first-year list prices than ONCE's per-track fee, but create recurring annual costs. DistroKid explicitly documents removal risk if its subscription lapses.
- ONCE is the only option in this comparison with public REST and MCP documentation for the distribution workflow. Its API can quote a release before submission; submission is a separate action that consumes credits.
- DistroKid and TuneCore document detailed sales/royalty reporting. ONCE documents royalty endpoints, but access is account-dependent while rollout continues.
- All three list major streaming services. ONCE lists fewer stores, and Content ID/physical distribution differ across candidates.

## Unknowns

- Which of the roughly 120 songs are unique, approved, release-ready tracks versus alternate versions, and how they should be grouped. The archive's file count is not the number of distributable tracks.
- Which songs are covers, remixes, samples, or AI-assisted; whether required rights are in place; and which distributor's rules accept each track.
- Which stores, territories, YouTube Content ID, and release-level features are actually needed.
- Whether ONCE royalty exports or restricted YouTube features would be enabled for this account, and whether DistroKid or TuneCore offers private/API access not described in the public materials reviewed.
- The all-in price after artist-specific terms, optional features, rights costs, taxes, and any fees for moving already-released music.

## Recommendation

**Keep the app distributor-neutral and do not select one yet.** If most of the catalog will be released in a batch and an annual fee is acceptable, compare DistroKid and TuneCore as lower first-year-cost paths; weigh their recurring fees and required extras against how long the catalog must stay online. ONCE is the strongest candidate for app automation and avoids annual renewal, but a hypothetical 120-human-track batch is about $107 at current discounted credit-pack pricing. Confirm store coverage, rights eligibility, royalty-export access, and Content ID before choosing. Decide after the tracklist and rights review establish the actual number and type of releases.

## Official sources

Reviewed 2026-12-05:

- ONCE: [pricing](https://once.app/pricing), [FAQ and store list](https://docs.once.app/user-guide/faq), [REST API](https://docs.once.app/rest-api), [authentication](https://docs.once.app/rest-api/authentication), [reporting](https://docs.once.app/rest-api/reporting), and [MCP](https://docs.once.app/mcp).
- DistroKid: [pricing](https://distrokid.com/pricing), [supported stores](https://support.distrokid.com/hc/en-us/articles/360013649093-Which-Services-and-Stores-Does-DistroKid-Send-Music-To), [upload workflow](https://support.distrokid.com/hc/en-us/categories/360001857214-Uploading), [earnings reports](https://support.distrokid.com/hc/en-us/articles/360013534474-What-Info-Is-Contained-in-DistroKid-Earnings-Reports), [subscription lapse policy](https://support.distrokid.com/hc/en-us/articles/360013649233), [AI rules](https://support.distrokid.com/hc/en-us/articles/41182362733715-Can-I-Upload-Music-Made-With-AI-Tools-to-DistroKid), and [cover-song licensing](https://support.distrokid.com/hc/en-us/articles/360013648953-Uploading-Cover-Songs-to-DistroKid).
- TuneCore: [pricing](https://www.tunecore.com/pricing), [supported stores](https://support.tunecore.com/hc/en-us/articles/115006501147-What-stores-does-TuneCore-distribute-music-to-and-where-in-the-world-are-they-available), [release workflow](https://support.tunecore.com/hc/en-us/articles/115006689988-How-do-I-create-a-new-release), [sales reports](https://support.tunecore.com/hc/en-us/articles/115006684868-Sales-Reports), [AI rules](https://support.tunecore.com/hc/en-us/articles/46914166185236-TuneCore-s-GenAI-Music-Content-Framework), and [cover/remix rules](https://support.tunecore.com/hc/en-us/articles/115006695208-Distributing-Cover-Songs-Remixes-Mixtapes-MashUps-Samples-or-Interpolations).
