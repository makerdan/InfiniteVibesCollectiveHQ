import { Link } from "wouter";
import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
export default function Home() {
  return (
    <Layout theme="bright" title="Infinite Vibes Collective | Discover Music Made Collectively" description="Join Infinite Vibes Collective, a diverse U.S.-based music group blending genres and talent to inspire music lovers and creators alike.">
      <Fe rows={38}>
        <Block area="7/2/13/13" className="center"><h1>Welcome to the Infinite Vibes Collective</h1></Block>
        <Block area="13/2/20/12"><p className="large">We are a music collective based in the United States, comprising over two dozen members, each bringing expertise in various aspects of the music creation process. Our group includes professional and amateur musicians, songwriters, producers, and audio technicians, all united by a passion for creating music across every genre. We embrace creativity without boundaries—welcome to Infinite Vibes!</p></Block>
        <Block area="20/2/22/6"><Link href="/about" className="btn" data-testid="link-learn-more">Learn more</Link></Block>
        <Block area="20/7/22/11"><Link href="/collectivemusic" className="btn" data-testid="link-hero-music">Collective Music</Link></Block>
        <Block area="2/13/39/27" className="bleed"><img className="img-fill" src="/images/ab1bea5f564b.png" alt="" /></Block>
      </Fe>
    </Layout>
  );
}
