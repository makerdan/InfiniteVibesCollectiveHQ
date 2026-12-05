import { Layout } from "@/components/Layout";
import { Fe, Block } from "@/components/Fe";
import { useGetPublicWebsiteContent } from "@workspace/api-client-react";

const FALLBACK = "We are generally a private group with diverse membership; so it may take some time for us to respond. You can contact us at this email address:\n\ninfinite.vibes.collective@gmail.com";
const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

export default function Contact() {
  const { data, isLoading } = useGetPublicWebsiteContent();
  const copy = data?.contactText?.trim() || FALLBACK;
  const paragraphs = copy.split(/\n\s*\n/);
  return (
    <Layout theme="light" title="Contact Infinite Vibes Collective" description="Contact Infinite Vibes Collective by email for music, collaboration, and other inquiries. We appreciate your patience while our members respond." shareImage="/images/c046384e3bc3.png">
      <Fe rows={23}>
        <Block area="2/2/5/14"><h1>Contact Us</h1></Block>
        <Block area="5/2/8/12">
          {isLoading ? <div className="copy-skeleton" aria-label="Loading contact content" /> : paragraphs.map((paragraph, index) => (
            <p key={index}>
              {paragraph.includes("@") ? paragraph.split(/([^\s@]+@[^\s@]+\.[^\s@]+)/g).map((part, partIndex) =>
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)
                  ? <a key={partIndex} href={`mailto:${part}`} data-testid="link-email">{part}</a>
                  : part
              ) : paragraph}
            </p>
          ))}
        </Block>
        <Block area="2/15/24/27" className="bleed"><img className="img-fill" src={asset("images/c046384e3bc3.png")} alt="" /></Block>
      </Fe>
    </Layout>
  );
}
