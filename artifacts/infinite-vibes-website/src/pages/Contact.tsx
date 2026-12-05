import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
export default function Contact() {
  return (
    <Layout theme="light" title="Contact | Connect with Infinite Vibes — Infinite Vibes Collective" description="Reach out to Infinite Vibes Collective via email for inquiries. We appreciate your patience and look forward to engaging with you.">
      <Fe rows={23}>
        <Block area="2/2/5/14"><h1>Contact Us</h1></Block>
        <Block area="5/2/8/12">
          <p>We are generally a private group with diverse membership; so it may take some time for us to respond. You can contact us at this email address:</p>
          <p><a href="mailto:infinite.vibes.collective@gmail.com" data-testid="link-email">infinite.vibes.collective@gmail.com</a></p>
        </Block>
        <Block area="2/15/24/27" className="bleed"><img className="img-fill" src="/images/c046384e3bc3.png" alt="" /></Block>
      </Fe>
    </Layout>
  );
}
