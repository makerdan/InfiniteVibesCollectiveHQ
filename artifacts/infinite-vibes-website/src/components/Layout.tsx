import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { SocialIcons } from "./Social";

const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;

const NAV = [
  { href: "/", label: "Home" },
  { href: "/collectivemusic", label: "Collective Music" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Layout({ theme, title, description, children }: { theme: "bright" | "light"; title: string; description: string; children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.title = title;
    let m = document.querySelector('meta[name="description"]');
    if (!m) { m = document.createElement("meta"); m.setAttribute("name", "description"); document.head.appendChild(m); }
    m.setAttribute("content", description);
    window.scrollTo(0, 0);
  }, [title, description]);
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
