import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
import { Link } from "wouter";
import { useGetPublicWebsiteContent, useListPublicWebsiteReleases } from "@workspace/api-client-react";
import { SocialIcons } from "@/components/Social";
import { websiteImageUrl } from "@/lib/public-asset";

export default function Music() {
  const { data: releases, isLoading, isError, refetch } = useListPublicWebsiteReleases();
  const { data: content } = useGetPublicWebsiteContent();
  const links = content?.socialLinks?.length ? content.socialLinks : [
    { label: "YouTube Music", url: "https://music.youtube.com/channel/UCRFh8K-OwkN5c_tnD1VuewQ" },
    { label: "TikTok", url: "https://www.tiktok.com/@infinitevibescollective" },
  ];
  return (
    <Layout theme="light" title="Infinite Vibes Collective | Music - Discover, Listen, Engage Now — Infinite Vibes Collective" description="Listen to the music from the Infinite Vibes Collective and explore its diverse range of genres and collaborative soundscapes. Discover tracks, lyrics, and links to immerse yourself in our musical universe.">
      <Fe rows={13}>
        <Block area="1/7/8/21" className="mid music-head">
          <h1> The Music of the </h1><h1> Infinite Vibes </h1><h1> Collective </h1>
        </Block>
        <Block area="10/6/14/22"><p className="music-intro">Our collective produces music in a wide range of genres and styles. The members collaborate to create distinctive soundscapes that transcend traditional classifications. Most of our releases are singles, but we sometimes compile tracks into albums. You can explore all our published music here, along with lyrics and listening links.</p></Block>
      </Fe>
      <section className="grid-basic">
        {isLoading ? Array.from({ length: 6 }, (_, index) => <div className="release-skeleton" key={index} aria-hidden="true"><div /><span /></div>) :
          isError ? <div className="catalog-state"><p>We could not load the published releases right now.</p><button type="button" className="text-retry" onClick={() => refetch()}>Try again</button></div> :
          releases?.length ? releases.slice().sort((a, b) => a.websiteOrder - b.websiteOrder).map((release) => (
            <Link key={release.slug} href={`/collectivemusic/${encodeURIComponent(release.slug)}`} className="grid-item" data-testid={`link-release-${release.slug}`}>
              <div className="grid-image">
                {release.imageUrl ? <img src={websiteImageUrl(release.imageUrl)} alt={`${release.title} artwork`} loading="lazy" /> : <div className="artwork-empty"><span>Infinite Vibes Collective</span><strong>{release.title}</strong></div>}
              </div>
              <h3>{release.title}</h3>
            </Link>
          )) : <div className="catalog-state"><p>No published releases are available yet.</p></div>}
      </section>
      <Fe rows={6}>
        <Block area="1/10/5/18" className="mid social-h3">
          {links.filter((link) => /^https?:\/\//i.test(link.url)).map((link) => <h3 key={`${link.label}-${link.url}`}><a href={link.url} target="_blank" rel="noreferrer">{link.label}</a></h3>)}
        </Block>
        <Block area="5/10/7/14" className="mid"><SocialIcons /></Block>
      </Fe>
    </Layout>
  );
}
