import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
export default function About() {
  return (
    <Layout theme="light" title="About | Discover Dynamic Music Collaborations — Infinite Vibes Collective" description="Explore Infinite Vibes Collective, a versatile U.S.-based music group blending genres, innovative AI tech, and collaborative artistry to redefine modern music creation.">
      <Fe rows={30}>
        <Block area="2/2/5/14"><h1>Who we are</h1></Block>
        <Block area="5/2/21/11">
          <p>The Infinite Vibes Collective is a dynamic music collective based in the United States, boasting a diverse group of over two dozen members. This talented ensemble includes musicians, songwriters, producers, and technicians who bring their unique expertise to the table, combining professional skills with a shared passion for creativity.</p>
          <p>What sets Infinite Vibes apart is their commitment to making music without boundaries, seamlessly exploring every genre, flavor, and style. From jazz and rock to hip-hop and electronic, their versatility knows no limits. The collective thrives on collaboration, with every track representing the collective effort and ingenuity of the group. As a result, all music is released under the collective's name, symbolizing their unity and shared achievements.</p>
          <p>To discover our work, search for "Infinite Vibes Collective".</p>
          <p>Infinite Vibes isn't just pushing the envelope in music; they're also pushing the boundaries of technology. Some members are currently experimenting with artificial intelligence to enhance their creative workflows, from generating innovative soundscapes to streamlining production. This forward-thinking approach reflects their ethos of embracing new tools and perspectives to elevate their artistry.</p>
          <p>By blending human ingenuity with cutting-edge technology, Infinite Vibes continues to redefine what it means to create music in the modern age. Whether you're looking for soulful melodies or futuristic beats, Infinite Vibes Collective offers a musical journey unlike any other.</p>
        </Block>
        <Block area="2/15/31/26" className="bleed"><img className="img-fill" src="/images/0855a313758b.png" alt="" /></Block>
      </Fe>
    </Layout>
  );
}
