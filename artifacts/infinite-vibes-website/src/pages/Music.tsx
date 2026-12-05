import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
import { SocialIcons, YT, TT } from "@/components/Social";

const BASE = "https://www.infinitevibescollective.com/collectivemusic/";
const RELEASES: [string, string, string][] = [
  ["Kinrowan's Sea Shanties - Volume 01", "kinrowansseashantiesvolume01", "d1d18405a411.jpg"],
  ["Where Thunder Meets Emerald", "wherethundermeetsemerald", "82803d9554fb.jpeg"],
  ["Don't Pull On Me, Devil", "dontpullonmedevil", "95380d29f529.jpeg"],
  ["Hood Precision", "hoodprecision", "9e9aafc561cb.png"],
  ["Unity's Call", "unityscall", "c3964862c312.jpeg"],
  ["In Mordor", "inmordor", "685f84b57dce.jpg"],
  ["Strike Force 5 Anthem", "strikeforce5anthem", "5eea270cabb7.png"],
  ["55 ALIVE", "55alive", "d514005b7beb.png"],
  ["Bright Lights, Fast Cars", "brightlightsfastcars", "7d7f8d731f68.jpeg"],
  ["Old Friends", "oldfriends", "54dedee97943.png"],
  ["Thunder's Embrace", "thundersembrace", "74debd55558b.png"],
  ["A Call To Arms", "acalltoarms", "b39284af6cfc.png"],
  ["Midnight Whispers", "midnightwhispers", "878211b4133a.jpeg"],
  ["They Call Me 'Dragon'", "theycallmedragon", "d858507ba2e3.jpeg"],
  ["Clean, Neat, Compact", "cleanneatcompact", "73f7027d7655.png"],
  ["A Single Man Tear", "asinglemantear", "69a1b6022ce1.png"],
];

export default function Music() {
  return (
    <Layout theme="light" title="Infinite Vibes Collective | Music - Discover, Listen, Engage Now — Infinite Vibes Collective" description="Listen to the music from the Infinite Vibes Collective and explore its diverse range of genres and collaborative soundscapes. Discover tracks, lyrics, and links to immerse yourself in our musical universe.">
      <Fe rows={13}>
        <Block area="1/7/8/21" className="mid music-head">
          <h1> The Music of the </h1><h1> Infinite Vibes </h1><h1> Collective </h1>
        </Block>
        <Block area="10/6/14/22"><p className="music-intro">Our collective produces music in a wide range of genres and styles. The members collaborate to create distinctive soundscapes that transcend traditional classifications. Most of our releases are singles, but we sometimes compile tracks into albums. You can explore all our published music here, along with lyrics and listening links.</p></Block>
      </Fe>
      <section className="grid-basic">
        {RELEASES.map(([t, slug, img]) => (
          <a key={slug} href={BASE + slug} className="grid-item" data-testid={`link-release-${slug}`}>
            <div className="grid-image"><img src={`/images/${img}`} alt="" loading="lazy" /></div>
            <h3>{t}</h3>
          </a>
        ))}
      </section>
      <Fe rows={6}>
        <Block area="1/10/5/18" className="mid social-h3">
          <h3><a href={YT} target="_blank" rel="noreferrer">YouTube Music</a></h3>
          <h3><a href={TT} target="_blank" rel="noreferrer">TikTok</a></h3>
        </Block>
        <Block area="5/10/7/14" className="mid"><SocialIcons /></Block>
      </Fe>
    </Layout>
  );
}
