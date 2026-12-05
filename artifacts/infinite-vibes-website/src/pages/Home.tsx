import { Link } from "wouter";
import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
import { useGetPublicWebsiteContent } from "@workspace/api-client-react";

const FALLBACK = "We are a music collective based in the United States, comprising over two dozen members, each bringing expertise in various aspects of the music creation process. Our group includes professional and amateur musicians, songwriters, producers, and audio technicians, all united by a passion for creating music across every genre. We embrace creativity without boundaries—welcome to Infinite Vibes!";
const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

export default function Home() {
  const { data, isLoading } = useGetPublicWebsiteContent();
  const copy = data?.homeText?.trim() || FALLBACK;
  return (
    <Layout theme="bright" title="Infinite Vibes Collective | Music Without Limits" description="Meet Infinite Vibes Collective, a U.S.-based music group creating across genres through collaboration, original songs, and shared creativity." shareImage="/images/ab1bea5f564b.png">
      <Fe rows={38}>
        <Block area="7/2/13/13" className="center"><h1>Welcome to the Infinite Vibes Collective</h1></Block>
        <Block area="13/2/20/12">
          {isLoading ? <div className="copy-skeleton" aria-label="Loading home content" /> : copy.split(/\n\s*\n/).map((paragraph, index) => <p className="large" key={index}>{paragraph}</p>)}
        </Block>
        <Block area="20/2/22/6"><Link href="/about" className="btn" data-testid="link-learn-more">Learn more</Link></Block>
        <Block area="20/7/22/11"><Link href="/collectivemusic" className="btn" data-testid="link-hero-music">Collective Music</Link></Block>
        <Block area="2/13/39/27" className="bleed"><img className="img-fill" src={asset("images/ab1bea5f564b.png")} alt="" /></Block>
      </Fe>
    </Layout>
  );
}
