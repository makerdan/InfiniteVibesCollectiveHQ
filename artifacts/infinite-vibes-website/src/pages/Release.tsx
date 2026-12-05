import { Link, useParams } from "wouter";
import { useGetPublicWebsiteRelease, getGetPublicWebsiteReleaseQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
import { websiteImageUrl } from "@/lib/public-asset";

export default function Release() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { data: release, error, isLoading, isError, refetch } = useGetPublicWebsiteRelease(slug, {
    query: { enabled: Boolean(slug), queryKey: getGetPublicWebsiteReleaseQueryKey(slug) },
  });
  const isNotFound =
    isError &&
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 404;

  if (isLoading) {
    return <Layout theme="light" title="Collective Music | Infinite Vibes Collective" description="Explore a release from Infinite Vibes Collective.">
      <div className="detail-state"><div className="detail-skeleton-art" /><div className="detail-skeleton-copy" /></div>
    </Layout>;
  }
  if (isNotFound) {
    return <Layout theme="light" title="Release not found | Infinite Vibes Collective" description="This published release could not be found." indexable={false}>
      <div className="detail-state"><h1>Release not found</h1><p>This release may no longer be published.</p><Link href="/collectivemusic" className="detail-back">Back to Collective Music</Link></div>
    </Layout>;
  }
  if (isError) {
    return <Layout theme="light" title="Release unavailable | Infinite Vibes Collective" description="This release could not be loaded.">
      <div className="detail-state"><p>We could not load this release right now.</p><button type="button" className="text-retry" onClick={() => refetch()}>Try again</button><Link href="/collectivemusic" className="detail-back">Back to Collective Music</Link></div>
    </Layout>;
  }
  if (!release) {
    return <Layout theme="light" title="Release not found | Infinite Vibes Collective" description="This published release could not be found." indexable={false}>
      <div className="detail-state"><h1>Release not found</h1><p>This release may no longer be published.</p><Link href="/collectivemusic" className="detail-back">Back to Collective Music</Link></div>
    </Layout>;
  }

  const listeningLinks = release.listeningLinks.filter((link) => /^https?:\/\//i.test(link.url));
  const tracks = release.tracks.slice().sort((a, b) => a.position - b.position);
  return (
    <Layout theme="light" title={`${release.title} | Infinite Vibes Collective`} description={release.description || `Listen to ${release.title} by Infinite Vibes Collective.`} shareImage={release.imageUrl ? websiteImageUrl(release.imageUrl) : "/images/8f0aa5173ade.jpg"}>
      <Fe rows={16}>
        <Block area="2/2/14/12" className="detail-artwork">
          {release.imageUrl ? <img className="img-fill" src={websiteImageUrl(release.imageUrl)} alt={`${release.title} artwork`} /> : <div className="artwork-empty detail-artwork-empty"><span>Infinite Vibes Collective</span><strong>{release.title}</strong></div>}
        </Block>
        <Block area="2/14/8/26" className="release-heading">
          <Link href="/collectivemusic" className="detail-back">Collective Music</Link>
          <h1>{release.title}</h1>
          {release.description && <p className="release-description">{release.description}</p>}
          {listeningLinks.length > 0 && <div className="listen-links" aria-label="Listening links">
            {listeningLinks.map((link) => <a key={`${link.platform}-${link.url}`} href={link.url} target="_blank" rel="noreferrer">{link.platform}<span aria-hidden="true">↗</span></a>)}
          </div>}
        </Block>
        <Block area="9/14/16/26" className="tracklist">
          <h2>Tracklist</h2>
          {tracks.length ? <ol>{tracks.map((track) => (
            <li key={`${track.position}-${track.title}`}>
              <div className="track-row"><span className="track-number">{String(track.position).padStart(2, "0")}</span><span>{track.title}</span></div>
              {track.lyrics && <details className="lyrics"><summary>Lyrics</summary><div className="lyrics-copy">{track.lyrics}</div></details>}
            </li>
          ))}</ol> : <p className="track-empty">Track information will be available soon.</p>}
        </Block>
      </Fe>
    </Layout>
  );
}
