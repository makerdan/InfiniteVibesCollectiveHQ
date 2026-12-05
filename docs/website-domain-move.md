# Move Infinite Vibes Collective to Replit

This checklist prepares the public website for the domain switch. Do not change DNS or cancel Squarespace until the owner is ready.

## Before changing DNS

- [ ] Confirm the public website is published on Replit and its home, music, about, and contact pages work.
- [ ] In Replit's **Domains** tool for the published website, add `infinitevibescollective.com` and copy the DNS records Replit displays.
- [ ] Add `www.infinitevibescollective.com` as a separate domain entry if both addresses should work; copy its records too.
- [ ] Sign in to the current domain registrar and save or export the existing DNS records before editing them.
- [ ] Confirm where email is hosted. Do not remove or change MX records or unrelated TXT records used for email or other services.

## Change DNS at the current registrar

- [ ] For the root domain, replace conflicting website records with the Replit-provided **A** record and `replit-verify=...` **TXT** record.
- [ ] Apply the separate Replit-provided records for `www`. A root/apex CNAME is not supported.
- [ ] Keep Replit's verification TXT record in DNS permanently; Replit uses it to renew the domain's SSL certificate.
- [ ] Wait for DNS to update. It can take up to 48 hours.
- [ ] In Replit's Domains tool, confirm both domain entries verify and HTTPS is active.

## Check the site after the switch

- [ ] Open the root domain and the `www` domain over HTTPS; confirm both reach the public website.
- [ ] Check Home, About, Collective Music, Contact, and a published release directly by URL.
- [ ] Confirm `/sitemap.xml` and `/robots.txt` load. The sitemap should contain the four public pages and published releases only.
- [ ] Test `/home` and the old song links listed in the live sitemap, especially `/thank-ye-yodeling-man`.
- [ ] Check page titles and descriptions plus the Open Graph/Twitter preview image on the main pages and a release.
- [ ] Confirm `/hq` remains private and excluded from search indexing.
- [ ] If the site is listed in Google Search Console, verify the new domain there and submit `/sitemap.xml`.

## Cancel Squarespace safely

- [ ] Keep the Squarespace site available until the Replit website, domain, email, and old links have been checked.
- [ ] Squarespace's cart/shop is **not carried over**. Export any product, order, or customer information you need before closing the Squarespace site.
- [ ] Cancel only the Squarespace website plan after the checks above pass.
- [ ] Do not cancel or transfer the domain registration by mistake. Keep the domain registered and renewing at the chosen registrar, and retain the DNS records Replit requires.

Replit's current setup guide: [Custom domains](https://docs.replit.com/features/publishing/custom-domains). Replit displays the required record values for each domain; use those values rather than copying examples from another site.
