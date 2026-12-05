import { Link } from "wouter";
import { Layout } from "@/components/Layout";
export default function NotFound() {
  return (
    <Layout theme="bright" title="Page Not Found — Infinite Vibes Collective" description="">
      <div style={{ padding: "10vw 6vw", textAlign: "center" }}>
        <h1>Page Not Found</h1>
        <p style={{ marginTop: 24 }}><Link href="/">Return home</Link></p>
      </div>
    </Layout>
  );
}
