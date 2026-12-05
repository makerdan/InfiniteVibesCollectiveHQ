import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { SocialIcons } from "./Social";

const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;
const PUBLIC_SITE_URL = "https://www.infinitevibescollective.com";
const DEFAULT_SHARE_IMAGE = "/images/8f0aa5173ade.jpg";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/collectivemusic", label: "Collective Music" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

function setMeta(selector: string, attribute: string, value: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement("meta");
    const [key, expected] = selector.match(/\[(name|property)="([^"]+)"\]/)?.slice(1) ?? [];
    if (key && expected) element.setAttribute(key, expected);
    document.head.appendChild(element);
  }
  element.setAttribute(attribute, value);
}

function absoluteUrl(value: string): string {
  try {
    const url = new URL(value, PUBLIC_SITE_URL);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : new URL(DEFAULT_SHARE_IMAGE, PUBLIC_SITE_URL).toString();
  } catch {
    return new URL(DEFAULT_SHARE_IMAGE, PUBLIC_SITE_URL).toString();
  }
}

export function Layout({
  theme,
  title,
  description,
  shareImage = DEFAULT_SHARE_IMAGE,
  indexable = true,
  children,
}: {
  theme: "bright" | "light";
  title: string;
  description: string;
  shareImage?: string;
  indexable?: boolean;
  children: ReactNode;
}) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.title = title;
    const canonicalUrl = new URL(loc || "/", PUBLIC_SITE_URL).toString();
    const imageUrl = absoluteUrl(shareImage);
    setMeta('meta[name="description"]', "content", description);
    setMeta('meta[name="robots"]', "content", indexable ? "index, follow" : "noindex, nofollow");
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[property="og:description"]', "content", description);
    setMeta('meta[property="og:image"]', "content", imageUrl);
    setMeta('meta[property="og:url"]', "content", canonicalUrl);
    setMeta('meta[property="og:type"]', "content", "website");
    setMeta('meta[property="og:image:alt"]', "content", `${title} — Infinite Vibes Collective`);
    setMeta('meta[name="twitter:card"]', "content", "summary_large_image");
    setMeta('meta[name="twitter:title"]', "content", title);
    setMeta('meta[name="twitter:description"]', "content", description);
    setMeta('meta[name="twitter:image"]', "content", imageUrl);
    setMeta('meta[name="twitter:image:alt"]', "content", `${title} — Infinite Vibes Collective`);
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
    window.scrollTo(0, 0);
  }, [description, indexable, loc, shareImage, title]);
  useEffect(() => setOpen(false), [loc]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; }, [open]);
  return (
    <div className={`page theme-${theme}`}>
      <a href="#page" className="skip">Skip to Content</a>
      <header className="header">
        <div className="header-inner">
          <Link href="/" className="logo" data-testid="link-logo"><img src={asset("images/8f0aa5173ade.jpg")} alt="Infinite Vibes Collective" /></Link>
          <nav className="nav">
            {NAV.map((n) => <Link key={n.href} href={n.href} className={loc === n.href ? "active" : ""} data-testid={`link-nav-${n.label}`}>{n.label}</Link>)}
          </nav>
          <button className={`burger ${open ? "open" : ""}`} aria-label={open ? "Close Menu" : "Open Menu"} onClick={() => setOpen(!open)} data-testid="button-menu"><span /><span /><span /></button>
        </div>
      </header>
      <div className={`overlay theme-${theme} ${open ? "open" : ""}`}>
        {NAV.map((n) => <Link key={n.href} href={n.href} className={loc === n.href ? "active" : ""}>{n.label}</Link>)}
      </div>
      <main id="page">{children}</main>
      <footer className="footer">
        <div className="fe" style={{ ["--rows" as string]: 5 }}>
          <div className="fe-block mid" style={{ ["--area" as string]: "1/11/3/17" }}>
            <Link href="/collectivemusic" className="btn" data-testid="link-footer-music">Go to: Collective Music</Link>
          </div>
          <div className="fe-block mid" style={{ ["--area" as string]: "4/12/6/16" }}><SocialIcons /></div>
        </div>
      </footer>
    </div>
  );
}
