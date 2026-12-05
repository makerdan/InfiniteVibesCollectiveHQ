import { Link } from "wouter";
import { Layout } from "@/components/Layout";
export default function NotFound() {
  return (
    <Layout theme="bright" title="Page Not Found | Infinite Vibes Collective" description="This page could not be found. Browse Infinite Vibes Collective music or return to the home page." indexable={false}>
      <div style={{ padding: "10vw 6vw", textAlign: "center" }}>
        <h1>Page Not Found</h1>
        <p style={{ marginTop: 24 }}><Link href="/">Return home</Link></p>
      </div>
    </Layout>
  );
}
