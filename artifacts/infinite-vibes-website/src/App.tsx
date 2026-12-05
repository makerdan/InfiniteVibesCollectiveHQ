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

function App() {
  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/dashboard" component={LegacyDashboardRedirect} />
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
