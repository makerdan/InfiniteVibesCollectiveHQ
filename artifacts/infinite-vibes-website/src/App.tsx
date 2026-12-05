import { useEffect } from "react";
import { Route, Switch, Router as WouterRouter } from "wouter";
import Home from "@/pages/Home";
import About from "@/pages/About";
import Contact from "@/pages/Contact";
import Music from "@/pages/Music";
import Release from "@/pages/Release";
import NotFound from "@/pages/not-found";

function LegacyDashboardRedirect() {
  useEffect(() => {
    window.location.replace(`/hq/dashboard${window.location.search}${window.location.hash}`);
  }, []);

  return (
    <main role="status">
      <p>Opening the private studio… <a href="/hq/dashboard">Continue</a></p>
    </main>
  );
}

function LegacyRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(`${to}${window.location.search}${window.location.hash}`);
  }, [to]);

  return (
    <main role="status">
      <p>Opening the updated page… <a href={to}>Continue</a></p>
    </main>
  );
}

const LEGACY_RELEASE_PATHS: Record<string, string> = {
  "/the-ballad-of-ol-tentacly-tim": "/collectivemusic/the-ballad-of-ol-tentacly-tim",
  "/thank-ye-yodeling-man": "/collectivemusic/thank-ye-yodeling-man",
  "/mountainjimandthedevilsdice": "/collectivemusic/mountainjimandthedevilsdice",
  "/abigail-the-lusty-pirate-queen": "/collectivemusic/abigail-the-lusty-pirate-queen",
  "/sail-away-through-night-and-day": "/collectivemusic/sail-away-through-night-and-day",
  "/the-deep-darks-call": "/collectivemusic/the-deep-darks-call",
  "/mariners-call": "/collectivemusic/mariners-call",
  "/the-peg-leg-pirates": "/collectivemusic/the-peg-leg-pirates",
  "/the-sailor-boy-and-his-ships-figurehead": "/collectivemusic/the-sailor-boy-and-his-ships-figurehead",
};

function App() {
  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/dashboard" component={LegacyDashboardRedirect} />
        <Route path="/home"><LegacyRedirect to="/" /></Route>
        {Object.entries(LEGACY_RELEASE_PATHS).map(([path, to]) => (
          <Route key={path} path={path}><LegacyRedirect to={to} /></Route>
        ))}
        <Route path="/proposed-wire-count-methods"><LegacyRedirect to="/collectivemusic" /></Route>
        <Route path="/about" component={About} />
        <Route path="/collectivemusic" component={Music} />
        <Route path="/collectivemusic/:slug" component={Release} />
        <Route path="/contact" component={Contact} />
        <Route component={NotFound} />
      </Switch>
    </WouterRouter>
  );
}

export default App;
