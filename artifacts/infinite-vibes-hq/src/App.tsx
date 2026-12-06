import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueries, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, Show, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, AudioLines, Check, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Disc3, FileAudio2, FileImage, FileText, FileVideo2,
  Folder, FolderSearch, HardDrive, LayoutDashboard, Link2, LoaderCircle,
  LogOut, Music2, Pencil, Plus, Search, Settings2, ShieldCheck,
  X, CalendarDays, ExternalLink, Save, Globe2, Eye, EyeOff, Trash2, RefreshCw,
} from 'lucide-react';
import { Link, Redirect, Route, Switch, Router as WouterRouter, useLocation, useRoute } from 'wouter';
import { refreshDrive } from './lib/refresh-drive';
import { isDriveIntroDismissed, saveDriveIntroPreference } from './lib/drive-intro-preference';
import { DriveGroupCard } from './components/DriveGroupCard';
import { useDriveGroupPass } from './hooks/use-drive-group-pass';
import { driveReviewRows, visibleDriveGroups } from './lib/drive-pass-preference';
import { DriveImportAll } from './components/DriveImportAll';
import { allReviewGroupsExpanded, toggleAllReviewGroups, toggleReviewGroup } from './lib/drive-review-expansion';
import { DriveReviewAudio, useDriveReviewAudio } from './components/DriveReviewAudio';
import {
  getFindDriveFoldersQueryKey, getFindDriveFoldersQueryOptions, getGetAdminStatusQueryKey, getGetDashboardQueryKey, getGetReleaseQueryKey, getGetSongQueryKey, getListCreativeAssetsQueryKey, getListDriveAssetsQueryKey,
  getListDriveGroupsQueryKey, getListReleasesQueryKey, getListReleasesQueryOptions, getListSongLyricsQueryKey, getListSongLyricsQueryOptions, getListSongsQueryKey, useAssignDriveAsset,
  useCreateSong, useFindDriveFolders, useGetAdminStatus, useGetDashboard, useGetSong, useHealthCheck,
  useImportDriveGroup, useIndexDriveFolder, useListDriveAssets, useListDriveGroups,
  useListSongs, useUpdateSong, useCreateSongLyric, useUpdateSongLyric, useListSongLyrics, useCreateRelease, useGetRelease, useListReleases, useUpdateRelease, useUpdateReleaseTracklist,
  useCreateCreativeAsset, useUpdateCreativeAsset, useListCreativeAssets,
  useIndexCoverArtFolder,
  getGetWebsiteContentQueryKey, getGetWebsiteReleaseQueryKey, getListWebsiteReleasesQueryKey,
  useGetWebsiteContent, useGetWebsiteRelease, useListWebsiteReleases, useUpdateWebsiteContent, useUpdateWebsiteRelease,
} from '@workspace/api-client-react';
import type { CreativeAsset, CreativeAssetStatus, CreativeAssetType, DriveAsset, DriveFolder, DriveGroup, LyricVersion, ListReleasesParams, Release, ReleaseStatus, ReleaseTrack, ReleaseType, Song, SongStatus, WebsiteReleaseAdmin, WebsiteListeningLink, WebsiteSocialLink } from '@workspace/api-client-react';
import NotFound from '@/pages/not-found';
import CoverArtReviewQueue from '@/components/CoverArtReviewQueue';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import './index.css';

import { DriveGroupingControls } from './components/DriveGroupingControls';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const SONG_STATUSES: SongStatus[] = ['idea', 'writing', 'demo', 'production', 'mixing', 'mastering', 'approved', 'released'];
const ACCENT_OPTIONS = [
  { id: 'copper', name: 'Copper', color: '#966446', dark: '#794d39', highlight: '#c7a064' },
  { id: 'sage', name: 'Sage', color: '#53796e', dark: '#3e5e54', highlight: '#a8c1a3' },
  { id: 'plum', name: 'Plum', color: '#745187', dark: '#583c69', highlight: '#c1a5d2' },
  { id: 'ocean', name: 'Ocean', color: '#3c6e83', dark: '#2e5364', highlight: '#9fc4d2' },
] as const;
type AccentId = typeof ACCENT_OPTIONS[number]['id'];
type AccentThemeContextValue = {
  accent: AccentId;
  setAccent: (nextAccent: AccentId) => boolean;
};
const ACCENT_STORAGE_KEY = 'ivc-hq-accent';
const AccentThemeContext = createContext<AccentThemeContextValue | null>(null);

function getSavedAccent(): AccentId {
  try {
    const saved = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    return ACCENT_OPTIONS.some((option) => option.id === saved) ? saved as AccentId : 'copper';
  } catch {
    return 'copper';
  }
}

function AccentTheme({ children }: { children: ReactNode }) {
  const [accent, setAccentState] = useState<AccentId>(getSavedAccent);
  const setAccent = (nextAccent: AccentId) => {
    setAccentState(nextAccent);
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
      return true;
    } catch {
      return false;
    }
  };
  const selected = ACCENT_OPTIONS.find((option) => option.id === accent) ?? ACCENT_OPTIONS[0];
  const themeStyle = {
    '--copper': selected.color,
    '--copper-dark': selected.dark,
    '--gold': selected.highlight,
    '--violet': selected.color,
  } as CSSProperties;

  return <AccentThemeContext.Provider value={{ accent, setAccent }}><div className="app-theme" style={themeStyle}>{children}</div></AccentThemeContext.Provider>;
}

function useAccentTheme() {
  const theme = useContext(AccentThemeContext);
  if (!theme) throw new Error('AccentTheme must be used within AccentTheme.');
  return theme;
}

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/infinite-vibes-logo.png`,
  },
  variables: {
    colorPrimary: '#966446',
    colorForeground: '#352d32',
    colorMutedForeground: '#81767a',
    colorDanger: '#a13e37',
    colorBackground: '#faf7ef',
    colorInput: '#faf7ef',
    colorInputForeground: '#352d32',
    colorNeutral: '#352d32',
    fontFamily: 'DM Sans',
    borderRadius: '12px',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#faf7ef] rounded-2xl w-[440px] max-w-full overflow-hidden border border-[#d7ccc0]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#352d32] font-semibold',
    headerSubtitle: 'text-[#81767a]',
    socialButtonsBlockButtonText: 'text-[#352d32] font-medium',
    formFieldLabel: 'text-[#352d32] font-medium',
    footerActionLink: 'text-[#966446] font-semibold',
    footerActionText: 'text-[#81767a]',
    dividerText: 'text-[#81767a]',
    identityPreviewEditButton: 'text-[#966446]',
    formFieldSuccessText: 'text-[#397264]',
    alertText: 'text-[#352d32]',
    logoBox: 'mb-3',
    logoImage: 'max-h-[112px] w-auto max-w-full object-contain rounded-md bg-white',
    socialButtonsBlockButton: 'border border-[#d7ccc0] bg-[#f3ede3] rounded-xl hover:bg-[#e9e0d5]',
    formButtonPrimary: 'bg-[#966446] hover:bg-[#794d39] text-[#fffaf1] rounded-xl shadow-none',
    formFieldInput: 'border-[#d7ccc0] bg-[#faf7ef] text-[#352d32] rounded-xl',
    footerAction: 'border-t border-[#e4d9cf]',
    dividerLine: 'bg-[#d7ccc0]',
    alert: 'bg-[#f3e7da] border border-[#d7ccc0]',
    otpCodeFieldInput: 'border-[#d7ccc0] bg-[#faf7ef] text-[#352d32]',
    formFieldRow: 'gap-1.5',
    main: 'gap-5',
  },
};

function ClerkCacheSync() {
  const { addListener } = useClerk();
  const client = useQueryClient();
  useEffect(() => {
    let lastId: string | null | undefined;
    return addListener(({ user }) => {
      const id = user?.id ?? null;
      if (lastId !== undefined && id !== lastId) client.clear();
      lastId = id;
    });
  }, [addListener, client]);
  return null;
}

function SignInPage() {
  return <div className="auth-backdrop"><BrandStamp /><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/dashboard`} /></div>;
}
function SignUpPage() {
  return <div className="auth-backdrop"><BrandStamp /><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/dashboard`} /></div>;
}

function BrandStamp() {
  return <div className="auth-brand"><BrandMark /><span>INFINITE VIBES COLLECTIVE</span></div>;
}

function Home() {
  return (
    <main className="landing grain">
      <div className="landing-top"><BrandStamp /><span className="landing-edition">PRIVATE STUDIO ARCHIVE <i /></span></div>
      <div className="landing-hero">
        <div className="hero-copy enter">
          <p className="eyebrow"><span className="eyebrow-rule" /> A home for the work in progress</p>
          <h1>Make room<br />for <em>the music.</em></h1>
          <p className="landing-lede">A considered archive for songs, sessions, and every small thing that becomes something bigger.</p>
          <Link href="/sign-in" className="btn btn-copper" data-testid="link-sign-in">Enter the studio <ArrowRight size={16} /></Link>
          <p className="private-note"><ShieldCheck size={14} /> Private workspace · access by invitation</p>
        </div>
        <div className="hero-art enter-delay" aria-label="Abstract sound archive artwork">
          <div className="art-rings"><span /><span /><span /><span /></div>
          <div className="art-disc"><div className="disc-label"><span>IVC</span><small>ARCHIVE</small></div></div>
          <div className="art-note art-note-one">SIDE A <span>◇</span></div>
          <div className="art-note art-note-two"><AudioLines size={18} /><span>IN THE MAKING</span></div>
          <span className="art-index">COLLECTIVE SOUND</span>
        </div>
      </div>
      <div className="landing-bottom">
        <span>SONGS · SESSIONS · SHARED MEMORY</span><span>BUILT FOR THE LONG PLAY <ArrowDownLeft size={13} /></span>
      </div>
    </main>
  );
}

function HomeRedirect() {
  return <><Show when="signed-in"><Redirect to="/dashboard" /></Show><Show when="signed-out"><Home /></Show></>;
}

function AuthGate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();
  const adminStatus = useGetAdminStatus({
    query: {
      enabled: isLoaded && Boolean(isSignedIn),
      queryKey: getGetAdminStatusQueryKey(),
    },
  });
  const { signOut } = useClerk();
  if (!isLoaded) {
    return <div className="auth-loading"><LoaderCircle className="spin" size={20} /><span>Opening the studio…</span></div>;
  }
  if (!isSignedIn) return <Redirect to="/" />;
  if (adminStatus.isLoading) {
    return <div className="auth-loading"><LoaderCircle className="spin" size={20} /><span>Checking studio access…</span></div>;
  }
  if (adminStatus.isError) {
    return <div className="auth-backdrop"><div className="access-card"><BrandStamp /><h1>Access check unavailable.</h1><p>The studio could not confirm this account right now. Try again in a moment.</p><button className="btn btn-outline" onClick={() => adminStatus.refetch()} data-testid="button-retry-admin-check">Try again <ArrowRight size={14} /></button></div></div>;
  }
  if (!adminStatus.data?.isAdmin) {
    return <div className="auth-backdrop"><div className="access-card"><BrandStamp /><span className="section-eyebrow">PRIVATE STUDIO ARCHIVE</span><h1>This account doesn’t have access.</h1><p>The Infinite Vibes Collective HQ is restricted to its studio administrator.</p><button className="btn btn-copper" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-sign-out-unauthorized"><LogOut size={14} /> Sign out</button></div></div>;
  }
  return <>{children}</>;
}

const navItems = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/songs', label: 'Song catalog', icon: Music2 },
  { href: '/releases', label: 'Releases', icon: Disc3 },
  { href: '/creative-assets', label: 'Creative assets', icon: FileImage },
  { href: '/website', label: 'Website', icon: Globe2 },
  { href: '/drive', label: 'Drive index', icon: HardDrive },
  { href: '/settings', label: 'Settings', icon: Settings2 },
];

function Shell({ children, title, kicker }: { children: ReactNode; title: string; kicker: string }) {
  const [location] = useLocation();
  const { user } = useUser();
  const { signOut } = useClerk();
  return <ShellFrame
    children={children}
    title={title}
    kicker={kicker}
    location={location}
    user={user}
    onSignOut={() => { void signOut({ redirectUrl: basePath || '/' }); }}
  />;
}

type ShellUser = {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  primaryEmailAddress?: { emailAddress?: string | null } | null;
};

function ShellFrame({
  children,
  title,
  kicker,
  location,
  user,
  onSignOut,
}: {
  children: ReactNode;
  title: string;
  kicker: string;
  location: string;
  user: ShellUser | null | undefined;
  onSignOut: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const initials = `${user?.firstName?.[0] ?? 'I'}${user?.lastName?.[0] ?? 'V'}`;
  const closeMobileMenu = () => {
    setMobileOpen(false);
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('[data-testid="button-mobile-menu"]')?.focus();
    });
  };

  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(
      sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [],
    ).filter((element) => element.getClientRects().length > 0);
    const first = focusable()[0];
    first?.focus();

    const onResize = () => {
      requestAnimationFrame(() => {
        const activeElement = document.activeElement;
        if (activeElement instanceof HTMLElement && sidebarRef.current?.contains(activeElement)) {
          activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      });
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileMenu();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (mobileOpen) closeMobileMenu();
  }, [location]);

  return (
    <div className="app-shell">
      <aside
        ref={sidebarRef}
        id="mobile-sidebar"
        className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label="Studio navigation"
      >
        <button className="mobile-drawer-close" onClick={closeMobileMenu} aria-label="Close navigation menu" data-testid="button-close-mobile-menu"><X size={19} /></button>
        <Link href="/dashboard" className="brand-lockup" data-testid="link-brand-home"><BrandMark /><span><b>Infinite Vibes</b><small>COLLECTIVE HQ</small></span></Link>
        <div className="side-label">THE WORKROOM</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = location === href || (href === '/songs' && location.startsWith('/songs/'));
            return <Link key={href} href={href} className={`nav-link ${active ? 'nav-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={closeMobileMenu} data-testid={`link-nav-${label.toLowerCase().replace(' ', '-')}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{active && <span className="nav-active-dot" />}</Link>;
          })}
        </nav>
        <div className="sidebar-lower">
          <div className="archive-prompt"><div className="prompt-mark"><AudioLines size={17} /></div><p>Keep the signal.<br /><em>Lose the clutter.</em></p><span>ONE ARCHIVE, ALL THE WAY THROUGH.</span></div>
          <button className="profile-row" onClick={onSignOut} data-testid="button-sign-out">
            <span className="avatar">{initials}</span><span className="profile-copy"><b>{user?.fullName || user?.primaryEmailAddress?.emailAddress || 'Studio admin'}</b><small>Studio administrator</small></span><LogOut size={15} />
          </button>
        </div>
      </aside>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation menu" onClick={closeMobileMenu} data-testid="button-mobile-scrim" />}
      <div className="work-area" inert={mobileOpen ? true : undefined}>
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-controls="mobile-sidebar"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((value) => !value)}
            data-testid="button-mobile-menu"
          >
            <span /><span />
          </button>
          <div className="breadcrumb"><span>HQ</span><span className="crumb-slash">/</span><b>{title}</b></div>
          <div className="topbar-right"><span className="system-state"><i /> PRIVATE ARCHIVE</span><span className="topbar-divider" /><span className="today-stamp">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></div>
        </header>
        <main className="page-content">
          <div className="page-heading"><div>{kicker && <p className="eyebrow">{kicker}</p>}<h1>{title}</h1></div></div>
          {children}
        </main>
        <footer className="shell-footer"><span>INFINITE VIBES COLLECTIVE</span><span>STUDIO ARCHIVE</span></footer>
      </div>
    </div>
  );
}

function TestHQShell() {
  const [location] = useLocation();
  const activePage = navItems.find((item) => item.href === location);
  const title = activePage?.label ?? 'Overview';
  return (
    <ShellFrame
      title={title}
      kicker="Responsive navigation test"
      location={location}
      user={{ firstName: 'Studio', lastName: 'Admin', fullName: 'Studio Admin' }}
      onSignOut={() => {}}
    >
      <section className="panel mobile-test-content">
        <h2>Test page content</h2>
        <p>Use the studio navigation to move between pages.</p>
        <Link className="btn btn-copper" href="/settings">Open settings</Link>
      </section>
    </ShellFrame>
  );
}

function TestAuthPage({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const isSignIn = mode === 'sign-in';
  return (
    <div className="auth-backdrop">
      <BrandStamp />
      <section className="cl-cardBox test-auth-card" aria-label={isSignIn ? 'Sign in' : 'Sign up'}>
        <div className="cl-header">
          <h1 className="cl-headerTitle">{isSignIn ? 'Welcome back' : 'Join the collective'}</h1>
          <p className="cl-headerSubtitle">
            {isSignIn ? 'Sign in to return to your studio archive' : 'Create your studio archive account'}
          </p>
        </div>
        <form className="cl-form" onSubmit={(event) => event.preventDefault()}>
          <div className="cl-formField">
            <label className="cl-formFieldLabel" htmlFor={`${mode}-email`}>Email address</label>
            <input
              className="cl-formFieldInput"
              id={`${mode}-email`}
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
          </div>
          <button className="cl-formButtonPrimary" type="submit">Continue</button>
        </form>
        <div className="cl-footerAction">
          <span className="cl-footerActionText">{isSignIn ? 'New to the collective?' : 'Already have an account?'}</span>
          <Link className="cl-footerActionLink" href={isSignIn ? '/sign-up' : '/sign-in'}>
            {isSignIn ? 'Create an account' : 'Sign in'}
          </Link>
        </div>
      </section>
    </div>
  );
}

function BrandMark() {
  return <img className="brand-mark" src={`${basePath}/infinite-vibes-logo.png`} alt="" aria-hidden="true" />;
}

function PageLoading() {
  return <div className="loading-surface"><div className="skeleton skeleton-title" /><div className="skeleton-grid"><span /><span /><span /></div><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table short" /></div>;
}
function ErrorState({ onRetry, message = 'We couldn’t reach the archive just now.' }: { onRetry: () => void; message?: string }) {
  return <div className="empty-panel error-panel"><span className="empty-icon"><CircleHelp size={19} /></span><h3>Signal interrupted</h3><p>{message}</p><button className="btn btn-outline" onClick={onRetry} data-testid="button-retry">Try again <ArrowRight size={14} /></button></div>;
}
function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Music2; title: string; text: string; action?: ReactNode }) {
  return <div className="empty-panel"><span className="empty-icon"><Icon size={20} /></span><h3>{title}</h3><p>{text}</p>{action}</div>;
}
function Metric({ href, destination, testId, label, value, detail, icon: Icon, tone = '' }: { href: string; destination: string; testId: string; label: string; value: string | number; detail: string; icon: typeof Music2; tone?: string }) {
  return <Link href={href} className={`metric metric-link ${tone}`} aria-label={`${label}: ${value}. ${detail}. Open ${destination}.`} data-testid={testId}><div className="metric-top"><span>{label}</span><span className="metric-icons"><Icon size={16} strokeWidth={1.7} aria-hidden="true" /><ArrowRight className="metric-arrow" size={14} aria-hidden="true" /></span></div><strong>{value}</strong><small>{detail}</small></Link>;
}
function statusLabel(status: string) {
  return status.replace('-', ' ').replace(/\b\w/g, (m) => m.toUpperCase());
}
function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill status-${status}`}><i />{statusLabel(status)}</span>;
}
function SectionHeader({ eyebrow, title, trailing }: { eyebrow?: string; title: string; trailing?: ReactNode }) {
  return <div className="section-header"><div>{eyebrow && <span className="section-eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>{trailing}</div>;
}

function DashboardPage() {
  const { data, isLoading, isError, refetch } = useGetDashboard();
  if (isLoading) return <Shell title="Overview" kicker=""><PageLoading /></Shell>;
  if (isError || !data) return <Shell title="Overview" kicker=""><ErrorState onRetry={() => refetch()} /></Shell>;
  const bytes = data.totalDriveBytes >= 1_000_000_000 ? `${(data.totalDriveBytes / 1_000_000_000).toFixed(1)} GB` : data.totalDriveBytes >= 1_000_000 ? `${(data.totalDriveBytes / 1_000_000).toFixed(1)} MB` : `${(data.totalDriveBytes / 1000).toFixed(0)} KB`;
  return (
    <Shell title="Overview" kicker="">
      <section className="dashboard-intro dashboard-photo-hero enter">
        <div className="intro-art"><img src={`${basePath}/infinite-vibes-studio-hero.jpeg`} alt="Infinite Vibes Collective lettering in a recording studio" /></div>
      </section>
      <section className="metrics-grid enter-delay">
        <Metric href="/songs" destination="the song catalog" testId="link-overview-songs" label="SONGS IN CATALOG" value={data.totalSongs} detail={`${data.releasedSongs} released · ${data.inProgressSongs} in progress`} icon={Disc3} />
        <Metric href="/releases" destination="the release library" testId="link-overview-releases" label="RELEASES IN PIPELINE" value={data.totalReleases} detail={`${data.draftReleases} draft · ${data.preparingReleases} preparing · ${data.readyReleases} ready · ${data.releasedReleases} released`} icon={AudioLines} tone="metric-sage" />
        <Metric href="/drive" destination="the Drive index" testId="link-overview-drive" label="INDEXED DRIVE FILES" value={data.indexedFiles} detail={`${bytes} held in the archive`} icon={Folder} tone="metric-sage" />
        <Metric href="/drive" destination="the Drive index to review unlinked files" testId="link-overview-unlinked-files" label="NEED A SONG" value={data.unassignedFiles} detail="Unlinked files to review" icon={Link2} tone="metric-copper" />
      </section>
      <nav className="overview-actions" aria-label="Overview actions">
        <Link href="/drive" className="text-link" data-testid="link-review-drive">Review your index <ArrowRight size={14} /></Link>
      </nav>
      <section className={data.upcomingReleases.length ? 'panel upcoming-panel' : 'overview-section'}>
        <SectionHeader eyebrow="ON THE HORIZON" title="Upcoming releases" trailing={<Link href="/releases" className="text-link" data-testid="link-open-upcoming-releases">View releases <ArrowRight size={14} /></Link>} />
        {!data.upcomingReleases.length
          ? null
          : <div className="upcoming-release-list">{data.upcomingReleases.map((release) => (
            <Link href={`/releases/${release.id}`} className="upcoming-release-row" key={release.id} data-testid={`upcoming-release-${release.id}`}>
              <span className="upcoming-date"><CalendarDays size={14} />{new Date(`${release.releaseDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              <span className="upcoming-release-copy"><b>{release.title}</b><small>{statusLabel(release.type)}</small></span>
              <StatusPill status={release.status} />
              <ArrowRight size={15} className="upcoming-arrow" />
            </Link>
          ))}</div>}
      </section>
      <section className="dashboard-lower">
        <div className={data.recentAssets.length ? 'panel recent-panel' : 'overview-section'}>
          <SectionHeader eyebrow="LATEST IN THE ARCHIVE" title="Recently indexed" trailing={<Link href="/drive" className="text-link" data-testid="link-open-drive">Open Drive index <ArrowRight size={14} /></Link>} />
          {data.recentAssets.length === 0 ? <Link href="/drive" className="text-link" data-testid="link-index-drive">Set up Drive index <ArrowRight size={14} /></Link> : <div className="asset-list">{data.recentAssets.slice(0, 6).map((asset) => <AssetRow key={asset.id} asset={asset} />)}</div>}
        </div>
      </section>
    </Shell>
  );
}

function AssetRow({ asset }: { asset: DriveAsset }) {
  const Icon = asset.kind === 'audio' ? FileAudio2 : asset.kind === 'video' ? FileVideo2 : asset.kind === 'image' ? FileImage : FileText;
  return <div className="asset-row" data-testid={`row-asset-${asset.id}`}><span className={`file-icon file-${asset.kind}`}><Icon size={16} /></span><div className="asset-main"><b>{asset.name}</b><small>{asset.assignedSongTitle ? `Linked to ${asset.assignedSongTitle}` : asset.kind.toUpperCase()} · {asset.modifiedTime ? new Date(asset.modifiedTime).toLocaleDateString() : 'Date not available'}</small></div>{asset.assignedSongId ? <span className="linked-tag"><Check size={12} /> LINKED</span> : <span className="unlinked-tag">UNLINKED</span>}<a className="asset-open" href={asset.webViewLink} target="_blank" rel="noreferrer" aria-label={`Open ${asset.name} in Drive`} data-testid={`link-asset-${asset.id}`}><ArrowRight size={15} /></a></div>;
}

function SongModal({ initial, onClose, onSaved }: { initial?: Song; onClose: () => void; onSaved: (song: Song) => void }) {
  const create = useCreateSong();
  const update = useUpdateSong();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [status, setStatus] = useState<SongStatus>(initial?.status ?? 'idea');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [alternateTitle, setAlternateTitle] = useState(initial?.alternateTitle ?? '');
  const [genre, setGenre] = useState(initial?.genre ?? '');
  const [mood, setMood] = useState(initial?.mood ?? '');
  const [language, setLanguage] = useState(initial?.language ?? '');
  const [bpm, setBpm] = useState(initial?.bpm ? String(initial.bpm) : '');
  const [musicalKey, setMusicalKey] = useState(initial?.musicalKey ?? '');
  const [explicitFlag, setExplicitFlag] = useState(initial?.explicitFlag ?? false);
  const [error, setError] = useState('');
  const isPending = create.isPending || update.isPending;
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError('Give this song a title before saving.'); return; }
    const onError = () => setError(initial ? 'Could not save these changes. Please try again.' : 'Could not create this song. Please try again.');
    if (initial) {
      update.mutate({ songId: initial.id, data: {
        title: title.trim(), status, notes: notes.trim() || null,
        alternateTitle: alternateTitle.trim() || null, genre: genre.trim() || null,
        mood: mood.trim() || null, language: language.trim() || null,
        bpm: bpm.trim() ? Number(bpm) : null, musicalKey: musicalKey.trim() || null, explicitFlag,
      } }, { onSuccess: onSaved, onError });
    } else {
      create.mutate({ data: {
        title: title.trim(), status, notes: notes.trim() || undefined,
        alternateTitle: alternateTitle.trim() || undefined, genre: genre.trim() || undefined,
        mood: mood.trim() || undefined, language: language.trim() || undefined,
        bpm: bpm.trim() ? Number(bpm) : undefined, musicalKey: musicalKey.trim() || undefined, explicitFlag,
      } }, { onSuccess: onSaved, onError });
    }
  };
  return <div className="modal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="modal-card wide-modal" role="dialog" aria-modal="true" aria-labelledby="song-form-title"><div className="modal-top"><span className="modal-kicker">{initial ? 'EDIT CATALOG RECORD' : 'NEW CATALOG RECORD'}</span><button className="icon-button" onClick={onClose} aria-label="Close" data-testid="button-close-song-modal"><X size={17} /></button></div><h2 id="song-form-title">{initial ? 'Refine the record.' : 'Start with a title.'}</h2><p className="modal-description">A song is more than its filename. Keep its useful details together.</p><form onSubmit={save}>
    <label className="field-label" htmlFor="song-title">Song title</label><input id="song-title" className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={240} placeholder="Untitled session" autoFocus data-testid="input-song-title" />
    <div className="field-grid"><div><label className="field-label" htmlFor="song-alt-title">Alternate title</label><input id="song-alt-title" className="text-input" value={alternateTitle} onChange={(e) => setAlternateTitle(e.target.value)} maxLength={240} placeholder="Working title or alias" /></div><div><label className="field-label" htmlFor="song-status">Current stage</label><div className="select-wrap"><select id="song-status" className="text-input" value={status} onChange={(e) => setStatus(e.target.value as SongStatus)} data-testid="select-song-status">{SONG_STATUSES.map((s) => <option value={s} key={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={15} /></div></div></div>
    <div className="field-grid field-grid-three"><div><label className="field-label" htmlFor="song-genre">Genre</label><input id="song-genre" className="text-input" value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="Genre" /></div><div><label className="field-label" htmlFor="song-mood">Mood</label><input id="song-mood" className="text-input" value={mood} onChange={(e) => setMood(e.target.value)} placeholder="Mood" /></div><div><label className="field-label" htmlFor="song-language">Language</label><input id="song-language" className="text-input" value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language" /></div><div><label className="field-label" htmlFor="song-bpm">BPM</label><input id="song-bpm" className="text-input" type="number" min="1" max="400" value={bpm} onChange={(e) => setBpm(e.target.value)} placeholder="—" /></div><div><label className="field-label" htmlFor="song-key">Musical key</label><input id="song-key" className="text-input" value={musicalKey} onChange={(e) => setMusicalKey(e.target.value)} placeholder="e.g. C minor" /></div><label className="check-field"><input type="checkbox" checked={explicitFlag} onChange={(e) => setExplicitFlag(e.target.checked)} /> Explicit content</label></div>
    <label className="field-label" htmlFor="song-notes">Working notes <span>OPTIONAL</span></label><textarea id="song-notes" className="text-input textarea" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={10000} placeholder="A thought worth keeping…" data-testid="input-song-notes" />
    {error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={onClose} data-testid="button-cancel-song">Cancel</button><button type="submit" className="btn btn-copper" disabled={isPending} data-testid="button-save-song">{isPending ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}{initial ? 'Save changes' : 'Create song'}</button></div></form></div></div>;
}

function SongsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modal, setModal] = useState(false);
  const queryClient = useQueryClient();
  const params = useMemo(() => ({ search: search.trim() || undefined, status: statusFilter ? statusFilter as SongStatus : undefined, limit: 200 }), [search, statusFilter]);
  const { data, isLoading, isError, refetch } = useListSongs(params);
  const saved = () => { setModal(false); queryClient.invalidateQueries({ queryKey: getListSongsQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  return <Shell title="Song catalog" kicker="The work, kept in motion">
    <div className="catalog-toolbar"><div className="catalog-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a song by name…" aria-label="Search songs" data-testid="input-search-songs" />{search && <button onClick={() => setSearch('')} aria-label="Clear search" data-testid="button-clear-search"><X size={14} /></button>}</div><div className="catalog-controls"><div className="select-wrap filter-select"><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status" data-testid="select-filter-status"><option value="">Every stage</option>{SONG_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={14} /></div><button className="btn btn-copper" onClick={() => setModal(true)} data-testid="button-new-song"><Plus size={15} /> New song</button></div></div>
    <div className="catalog-meta"><span>{isLoading ? 'READING THE CATALOG…' : `${data?.length ?? 0} ${data?.length === 1 ? 'RECORD' : 'RECORDS'}`}</span><span>ORDERED BY RECENT ACTIVITY</span></div>
    {isLoading ? <div className="loading-surface"><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table short" /></div> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.length ? <EmptyState icon={Music2} title={search || statusFilter ? 'Nothing in this part of the catalog' : 'A fresh page for the next song'} text={search || statusFilter ? 'Try a broader title or a different stage.' : 'Every record starts somewhere. Add the first one when you are ready.'} action={!search && !statusFilter ? <button className="btn btn-copper" onClick={() => setModal(true)} data-testid="button-empty-new-song"><Plus size={15} /> Create a song</button> : undefined} /> : <div className="song-table-wrap"><table className="song-table"><thead><tr><th>SONG / RECORD</th><th>STAGE</th><th>DRIVE LINKS</th><th>LAST TOUCHED</th><th /></tr></thead><tbody>{data.map((song, index) => <tr key={song.id} data-testid={`row-song-${song.id}`}><td><Link href={`/songs/${song.id}`} className="song-title-link" data-testid={`link-song-${song.id}`}><span className="row-number">{String(index + 1).padStart(2, '0')}</span><span><b>{song.title}</b><small>Catalog no. {String(song.id).padStart(3, '0')}</small></span></Link></td><td><StatusPill status={song.status} /></td><td><span className="asset-count"><Link2 size={13} />{song.assetCount} {song.assetCount === 1 ? 'file' : 'files'}</span></td><td><span className="date-cell">{new Date(song.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></td><td><Link href={`/songs/${song.id}`} className="row-arrow" aria-label={`Open ${song.title}`} data-testid={`link-open-song-${song.id}`}><ArrowRight size={16} /></Link></td></tr>)}</tbody></table></div>}
    {modal && <SongModal onClose={() => setModal(false)} onSaved={saved} />}
  </Shell>;
}

function SongDetailPage() {
  const [, params] = useRoute('/songs/:songId');
  const songId = Number(params?.songId);
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useGetSong(songId, { query: { enabled: Number.isFinite(songId) && songId > 0, queryKey: getGetSongQueryKey(songId) } });
  const [editing, setEditing] = useState(false);
  if (!Number.isFinite(songId)) return <NotFound />;
  if (isLoading) return <Shell title="Song record" kicker="Catalog entry"><PageLoading /></Shell>;
  if (isError || !data) return <Shell title="Song record" kicker="Catalog entry"><ErrorState onRetry={() => refetch()} /></Shell>;
  const { song, assets } = data;
  const save = () => { setEditing(false); queryClient.invalidateQueries({ queryKey: getGetSongQueryKey(songId) }); queryClient.invalidateQueries({ queryKey: getListSongsQueryKey() }); };
  return <Shell title="Song record" kicker="A closer look at the work">
    <div className="back-link-row"><Link href="/songs" className="back-link" data-testid="link-back-catalog"><ArrowLeft size={15} /> All songs</Link><button className="btn btn-outline" onClick={() => setEditing(true)} data-testid="button-edit-song"><Pencil size={14} /> Edit record</button></div>
    <section className="song-detail-hero">
      <div className="detail-main"><span className="detail-number">CATALOG NO. {String(song.id).padStart(3, '0')}</span><h2>{song.title}</h2><div className="detail-status-row"><StatusPill status={song.status} /><span>Added {new Date(song.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span></div></div>
      <div className="detail-badge"><Disc3 size={26} /><span>{String(assets.length).padStart(2, '0')}</span><small>WAV FOLDER<br />FILES</small></div>
    </section>
    <section className="panel metadata-panel"><SectionHeader eyebrow="THE SONG, IN CONTEXT" title="Creative metadata" trailing={<span className="section-eyebrow">RECORD DETAILS</span>} /><div className="metadata-grid">
      <MetaItem label="Alternate title" value={song.alternateTitle} /><MetaItem label="Genre" value={song.genre} /><MetaItem label="Mood" value={song.mood} /><MetaItem label="Language" value={song.language} /><MetaItem label="Tempo" value={song.bpm ? `${song.bpm} BPM` : null} /><MetaItem label="Musical key" value={song.musicalKey} /><MetaItem label="Content" value={song.explicitFlag ? 'Explicit' : 'Not marked explicit'} />
    </div></section>
    <div className="detail-columns">
      <section className="panel detail-assets"><SectionHeader eyebrow="ORIGINALS IN DRIVE" title="Linked assets" trailing={<span className="asset-count-badge">{assets.length} FILES</span>} />
        {assets.length ? <div className="asset-list">{assets.map((asset) => <AssetRow key={asset.id} asset={asset} />)}</div> : <EmptyState icon={Link2} title="No files linked yet" text="Linking happens from the Drive index. Your original files remain untouched." action={<Link href="/drive" className="btn btn-outline" data-testid="link-detail-drive">Go to Drive index <ArrowRight size={14} /></Link>} />}
      </section>
      <aside className="panel notes-panel"><span className="section-eyebrow">STUDIO NOTES</span><h3>A note to<br /><em>future you.</em></h3>{song.notes ? <p className="song-notes">{song.notes}</p> : <p className="muted-copy">Nothing written down yet. Add a note while the thought is still fresh.</p>}<div className="notes-footer"><Clock3 size={13} /> UPDATED {new Date(song.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}</div></aside>
    </div>
    <SongCreativeAssets songId={songId} />
    <LyricsSection songId={songId} />
    {editing && <SongModal initial={song} onClose={() => setEditing(false)} onSaved={save} />}
  </Shell>;
}

function SongCreativeAssets({ songId }: { songId: number }) {
  const query = useListCreativeAssets(
    { songId, limit: 500 },
    { query: { queryKey: getListCreativeAssetsQueryKey({ songId, limit: 500 }) } },
  );
  return <section className="panel song-creative-assets">
    <SectionHeader eyebrow="ARTWORK AND MOVING IMAGE" title="Creative assets" trailing={<Link href="/creative-assets" className="text-link">Open asset library <ArrowRight size={14} /></Link>} />
    {query.isLoading ? <div className="skeleton skeleton-table" /> : query.isError ? <ErrorState onRetry={() => query.refetch()} message="Couldn’t load creative assets for this song." /> : !query.data?.length ? <EmptyState icon={FileImage} title="No creative assets linked" text="Song artwork, videos, and other visual records will appear here when linked in the creative asset library." action={<Link href="/creative-assets" className="btn btn-outline">Open creative assets <ArrowRight size={14} /></Link>} /> : <div className="creative-asset-list">{query.data.map((asset) => <CreativeAssetRow key={asset.id} asset={asset} />)}</div>}
  </section>;
}

function MetaItem({ label, value }: { label: string; value?: string | number | null }) {
  return <div className="meta-item"><span>{label}</span><b>{value || 'Not recorded'}</b></div>;
}

function LyricsSection({ songId }: { songId: number }) {
  const client = useQueryClient();
  const lyrics = useListSongLyrics(songId, { query: { enabled: songId > 0, queryKey: getListSongLyricsQueryKey(songId) } });
  const create = useCreateSongLyric();
  const update = useUpdateSongLyric();
  const [editing, setEditing] = useState<LyricVersion | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [language, setLanguage] = useState('');
  const [content, setContent] = useState('');
  const [explicitFlag, setExplicitFlag] = useState(false);
  const [isCurrent, setIsCurrent] = useState(true);
  const [error, setError] = useState('');
  const pending = create.isPending || update.isPending;
  const startNew = () => { setEditing(null); setLabel(''); setLanguage(''); setContent(''); setExplicitFlag(false); setIsCurrent(true); setError(''); setEditorOpen(true); };
  const startEdit = (lyric: LyricVersion) => { setEditing(lyric); setLabel(lyric.label); setLanguage(lyric.language ?? ''); setContent(lyric.content); setExplicitFlag(lyric.explicitFlag); setIsCurrent(lyric.isCurrent); setError(''); setEditorOpen(true); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) { setError('Name this lyric version before saving.'); return; }
    const data = { label: label.trim(), language: language.trim() || null, content, explicitFlag, isCurrent };
    const success = () => { setEditing(null); setEditorOpen(false); client.invalidateQueries({ queryKey: getListSongLyricsQueryKey(songId) }); client.invalidateQueries({ queryKey: getGetSongQueryKey(songId) }); client.invalidateQueries({ queryKey: getListSongsQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
    if (editing) update.mutate({ songId, lyricId: editing.id, data }, { onSuccess: success, onError: () => setError('Could not update this version. Try again.') });
    else create.mutate({ songId, data }, { onSuccess: success, onError: () => setError('Could not save this version. Try again.') });
  };
  return <section className="lyrics-section">
    <SectionHeader eyebrow="WORDS, AS THEY WERE" title="Lyric versions" trailing={<button className="btn btn-copper" onClick={startNew} data-testid="button-new-lyrics"><Plus size={14} /> New version</button>} />
    {lyrics.isLoading ? <div className="skeleton skeleton-table" /> : lyrics.isError ? <ErrorState onRetry={() => lyrics.refetch()} message="Couldn’t read lyric versions for this song." /> : !lyrics.data?.length ? <EmptyState icon={FileText} title="No lyric pages yet" text="Keep each draft as its own version. Earlier words stay part of the record." action={<button className="btn btn-outline" onClick={startNew}><Plus size={14} /> Add the first version</button>} /> : <div className="lyric-version-list">{lyrics.data.map((lyric) => <article className={`lyric-card ${lyric.isCurrent ? 'lyric-current' : ''}`} key={lyric.id} data-testid={`card-lyric-${lyric.id}`}><div className="lyric-version-top"><div><span className="section-eyebrow">VERSION {String(lyric.versionNumber).padStart(2, '0')}</span><h3>{lyric.label}</h3></div><div className="lyric-tags">{lyric.isCurrent && <span className="linked-tag"><Check size={11} /> CURRENT</span>}{lyric.explicitFlag && <span className="unlinked-tag">EXPLICIT</span>}</div></div><p className="lyric-meta">{lyric.language || 'Language not specified'} · Updated {new Date(lyric.updatedAt).toLocaleDateString()}</p><pre className="lyric-content">{lyric.content}</pre><button className="text-link" onClick={() => startEdit(lyric)} data-testid={`button-edit-lyric-${lyric.id}`}><Pencil size={13} /> Edit this version</button></article>)}</div>}
    {editorOpen ? <div className="modal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditorOpen(false); }}><div className="modal-card wide-modal" role="dialog" aria-modal="true" aria-labelledby="lyric-form-title"><div className="modal-top"><span className="modal-kicker">{editing ? `VERSION ${String(editing.versionNumber).padStart(2, '0')}` : 'NEW LYRIC VERSION'}</span><button className="icon-button" onClick={() => setEditorOpen(false)} aria-label="Close lyric editor"><X size={17} /></button></div><h2 id="lyric-form-title">{editing ? 'Keep the page true.' : 'Save these words.'}</h2><form onSubmit={save}><div className="field-grid"><div><label className="field-label">Version label</label><input className="text-input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="First pass, chorus revision…" autoFocus /></div><div><label className="field-label">Language</label><input className="text-input" value={language} onChange={(e) => setLanguage(e.target.value)} maxLength={80} placeholder="Language" /></div></div><label className="field-label">Lyrics</label><textarea className="text-input textarea lyrics-editor" value={content} onChange={(e) => setContent(e.target.value)} maxLength={100000} placeholder="Keep the line breaks. Keep the moment." /><div className="lyric-checks"><label className="check-field"><input type="checkbox" checked={isCurrent} onChange={(e) => setIsCurrent(e.target.checked)} /> Mark as current version</label><label className="check-field"><input type="checkbox" checked={explicitFlag} onChange={(e) => setExplicitFlag(e.target.checked)} /> Explicit content</label></div>{error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={() => setEditorOpen(false)}>Cancel</button><button className="btn btn-copper" disabled={pending}>{pending ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />} Save version</button></div></form></div></div> : null}
  </section>;
}

const RELEASE_TYPES: ReleaseType[] = ['single', 'ep', 'album', 'deluxe', 'compilation'];
const RELEASE_STATUSES: ReleaseStatus[] = ['draft', 'preparing', 'ready', 'released'];
const MAX_VISIBLE_CALENDAR_RELEASES = 2;
const CREATIVE_TYPES: CreativeAssetType[] = ['song_artwork', 'album_artwork', 'cover_art_candidate', 'press_photo', 'music_video', 'lyric_video', 'visualizer', 'live_video', 'promo_video', 'other'];
const CREATIVE_STATUSES: CreativeAssetStatus[] = ['working', 'approved', 'archived'];

function readReleaseFilters(query: string): { search: string; type: ReleaseType | ''; status: ReleaseStatus | ''; dateFrom: string; dateTo: string; sort: NonNullable<ListReleasesParams['sort']> } {
  const params = new URLSearchParams(query);
  const dateValue = (key: string) => {
    const value = params.get(key) ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? '' : value;
  };
  const rawType = params.get('type') ?? '';
  const rawStatus = params.get('status') ?? '';
  const rawSort = params.get('sort') ?? '';
  const allowedSorts: NonNullable<ListReleasesParams['sort']>[] = ['recent', 'title', 'date_asc', 'date_desc'];
  return {
    search: params.get('search') ?? '',
    type: RELEASE_TYPES.includes(rawType as ReleaseType) ? rawType as ReleaseType : '',
    status: RELEASE_STATUSES.includes(rawStatus as ReleaseStatus) ? rawStatus as ReleaseStatus : '',
    dateFrom: dateValue('dateFrom'),
    dateTo: dateValue('dateTo'),
    sort: allowedSorts.includes(rawSort as NonNullable<ListReleasesParams['sort']>)
      ? rawSort as NonNullable<ListReleasesParams['sort']>
      : 'recent',
  };
}

function releaseFiltersQuery(filters: { search: string; type: ReleaseType | ''; status: ReleaseStatus | ''; dateFrom: string; dateTo: string; sort: NonNullable<ListReleasesParams['sort']> }) {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.type) params.set('type', filters.type);
  if (filters.status) params.set('status', filters.status);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.sort !== 'recent') params.set('sort', filters.sort);
  return params.toString();
}

function readReleasePagination(query: string): { page: number; pageSize: number } {
  const params = new URLSearchParams(query);
  const rawPage = Number(params.get('page'));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const rawPageSize = Number(params.get('pageSize'));
  const pageSize = [12, 24, 48, 100].includes(rawPageSize) ? rawPageSize : 24;
  return { page, pageSize };
}

function releaseCatalogQuery(
  filters: { search: string; type: ReleaseType | ''; status: ReleaseStatus | ''; dateFrom: string; dateTo: string; sort: NonNullable<ListReleasesParams['sort']> },
  page: number,
  pageSize: number,
) {
  const params = new URLSearchParams(releaseFiltersQuery(filters));
  if (page > 1) params.set('page', String(page));
  if (pageSize !== 24) params.set('pageSize', String(pageSize));
  return params.toString();
}

function calendarDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function ReleaseForm({ initial, onClose, onSaved }: { initial?: Release; onClose: () => void; onSaved: (release: Release) => void }) {
  const create = useCreateRelease();
  const update = useUpdateRelease();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [type, setType] = useState<ReleaseType>(initial?.type ?? 'single');
  const [status, setStatus] = useState<ReleaseStatus>(initial?.status ?? 'draft');
  const [date, setDate] = useState(initial?.releaseDate?.slice(0, 10) ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState('');
  const pending = create.isPending || update.isPending;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Give this release a title.'); return; }
    const data = { title: title.trim(), type, status, releaseDate: date || null, notes: notes.trim() || null };
    const done = (release: Release) => onSaved(release);
    if (initial) update.mutate(
      { releaseId: initial.id, data: { ...data, expectedUpdatedAt: initial.updatedAt } },
      {
        onSuccess: done,
        onError: (saveError: unknown) => {
          const status = saveError && typeof saveError === 'object' && 'status' in saveError
            ? saveError.status
            : undefined;
          setError(status === 409
            ? 'This release changed since you opened it. Reload the latest version before saving.'
            : 'Could not update this release.');
        },
      },
    );
    else create.mutate({ data }, { onSuccess: done, onError: () => setError('Could not create this release.') });
  };
  return <div className="modal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="release-form-title"><div className="modal-top"><span className="modal-kicker">{initial ? 'EDIT RELEASE RECORD' : 'NEW RELEASE RECORD'}</span><button className="icon-button" onClick={onClose} aria-label="Close release form"><X size={17} /></button></div><h2 id="release-form-title">{initial ? 'Adjust the release.' : 'Name this chapter.'}</h2><p className="modal-description">A distributor-neutral record for the work as it goes out into the world.</p><form onSubmit={submit}><label className="field-label">Release title</label><input className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={240} autoFocus placeholder="Release title" /><div className="field-grid"><div><label className="field-label">Format</label><div className="select-wrap"><select className="text-input" value={type} onChange={(e) => setType(e.target.value as ReleaseType)}>{RELEASE_TYPES.map((t) => <option key={t} value={t}>{statusLabel(t)}</option>)}</select><ChevronDown size={14} /></div></div><div><label className="field-label">Stage</label><div className="select-wrap"><select className="text-input" value={status} onChange={(e) => setStatus(e.target.value as ReleaseStatus)}>{RELEASE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={14} /></div></div></div><label className="field-label">Release date <span>OPTIONAL</span></label><input className="text-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /><label className="field-label">Notes <span>OPTIONAL</span></label><textarea className="text-input textarea" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={10000} placeholder="Context worth keeping with the release…" />{error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-copper" disabled={pending}>{pending ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />}{initial ? 'Save release' : 'Create release'}</button></div></form></div></div>;
}

function ReleasesPage() {
  const client = useQueryClient();
  const [view, setView] = useState<'shelf' | 'calendar'>('shelf');
  const [expandedCalendarDates, setExpandedCalendarDates] = useState<Set<string>>(() => new Set());
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [search, setSearch] = useState(() => readReleaseFilters(window.location.search).search);
  const [type, setType] = useState<ReleaseType | ''>(() => readReleaseFilters(window.location.search).type);
  const [status, setStatus] = useState<ReleaseStatus | ''>(() => readReleaseFilters(window.location.search).status);
  const [dateFrom, setDateFrom] = useState(() => readReleaseFilters(window.location.search).dateFrom);
  const [dateTo, setDateTo] = useState(() => readReleaseFilters(window.location.search).dateTo);
  const [sort, setSort] = useState<NonNullable<ListReleasesParams['sort']>>(() => readReleaseFilters(window.location.search).sort);
  const [page, setPage] = useState(() => readReleasePagination(window.location.search).page);
  const [pageInput, setPageInput] = useState(() => String(readReleasePagination(window.location.search).page));
  const [pageSize, setPageSize] = useState(() => readReleasePagination(window.location.search).pageSize);
  const pageCriteria = JSON.stringify([search, type, status, dateFrom, dateTo, sort, pageSize]);
  const previousPageCriteria = useRef(pageCriteria);
  useEffect(() => {
    if (previousPageCriteria.current === pageCriteria) return;
    previousPageCriteria.current = pageCriteria;
    setPage(1);
    setPageInput('1');
  }, [pageCriteria]);
  useEffect(() => { setPageInput(String(page)); }, [page]);
  const releaseQuery = useMemo<ListReleasesParams>(() => ({
    search: search.trim() || undefined,
    type: type || undefined,
    status: status || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sort,
    page,
    pageSize,
  }), [search, type, status, dateFrom, dateTo, sort, page, pageSize]);
  const hasFilters = Boolean(releaseQuery.search || type || status || dateFrom || dateTo);
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const releases = useListReleases(releaseQuery, { query: { enabled: !invalidDateRange, queryKey: getListReleasesQueryKey(releaseQuery) } });
  const monthStart = calendarDateKey(calendarMonth);
  const monthEnd = calendarDateKey(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0));
  const calendarStart = dateFrom && dateFrom > monthStart ? dateFrom : monthStart;
  const calendarEnd = dateTo && dateTo < monthEnd ? dateTo : monthEnd;
  const calendarRangeIsEmpty = calendarStart > calendarEnd;
  const calendarQuery = useMemo<ListReleasesParams>(() => ({
    search: search.trim() || undefined,
    type: type || undefined,
    status: status || undefined,
    dateFrom: calendarStart,
    dateTo: calendarEnd,
    sort: 'date_asc',
    page: 1,
    pageSize: 100,
  }), [search, type, status, calendarStart, calendarEnd]);
  const calendarFirstPage = useListReleases(calendarQuery, {
    query: {
      enabled: view === 'calendar' && !invalidDateRange && !calendarRangeIsEmpty,
      queryKey: getListReleasesQueryKey(calendarQuery),
    },
  });
  const calendarFirstPageData = calendarFirstPage.data;
  const calendarAdditionalPages = useQueries({
    queries: Array.from(
      { length: Math.max(0, (calendarFirstPageData?.totalPages ?? 1) - 1) },
      (_, index) => ({
        ...getListReleasesQueryOptions({ ...calendarQuery, page: index + 2 }),
        enabled: view === 'calendar' && !invalidDateRange && !calendarRangeIsEmpty,
      }),
    ),
  });
  const calendarReleases = [
    ...(calendarFirstPageData?.items ?? []),
    ...calendarAdditionalPages.flatMap((query) => query.data?.items ?? []),
  ];
  const calendarLoading = calendarFirstPage.isLoading || calendarAdditionalPages.some((query) => query.isLoading);
  const calendarFailed = calendarFirstPage.isError || calendarAdditionalPages.some((query) => query.isError);
  const calendarDays = useMemo(() => {
    const firstWeekday = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay();
    const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
    return Array.from({ length: cellCount }, (_, index) => {
      const day = index - firstWeekday + 1;
      return day > 0 && day <= daysInMonth ? new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day) : null;
    });
  }, [calendarMonth]);
  const releasesByDate = useMemo(() => {
    const grouped = new Map<string, Release[]>();
    for (const release of calendarReleases) {
      if (!release.releaseDate) continue;
      const scheduled = grouped.get(release.releaseDate) ?? [];
      scheduled.push(release);
      grouped.set(release.releaseDate, scheduled);
    }
    return grouped;
  }, [calendarReleases]);
  const releaseCount = releases.data?.total ?? 0;
  const totalPages = releases.data?.totalPages ?? 0;
  const firstResult = releaseCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastResult = Math.min(page * pageSize, releaseCount);
  const jumpToPage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const enteredPage = Number(pageInput);
    const validPage = Number.isFinite(enteredPage)
      ? Math.min(Math.max(Math.floor(enteredPage), 1), Math.max(totalPages, 1))
      : 1;
    setPageInput(String(validPage));
    setPage(validPage);
  };
  useEffect(() => {
    if (totalPages > 0 && page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const [formOpen, setFormOpen] = useState(false);
  const clearFilters = () => { setSearch(''); setType(''); setStatus(''); setDateFrom(''); setDateTo(''); };
  const filterQuery = releaseCatalogQuery({ search, type, status, dateFrom, dateTo, sort }, page, pageSize);
  useEffect(() => {
    const nextUrl = `${window.location.pathname}${filterQuery ? `?${filterQuery}` : ''}${window.location.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [filterQuery]);
  const saved = () => { setFormOpen(false); client.invalidateQueries({ queryKey: getListReleasesQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); client.invalidateQueries({ queryKey: getListCreativeAssetsQueryKey() }); };
  return <Shell title="Releases" kicker="The work, gathered into chapters">
    <div className="release-intro"><div><span className="intro-kicker"><Disc3 size={13} /> DISTRIBUTOR-NEUTRAL RECORDS</span><h2>Give the songs<br /><em>a shared cover.</em></h2><p>Singles, EPs, albums and compilations; held here without tying the archive to a platform.</p></div><span className="release-orbit"><Disc3 size={45} strokeWidth={1} /></span></div>
    <div className="catalog-toolbar release-toolbar"><div className="catalog-meta">{releases.isLoading ? 'GATHERING RELEASE RECORDS…' : `${releaseCount} ${hasFilters ? 'MATCHING ' : ''}RELEASE RECORDS`}<span> · CREATIVE ASSETS LINKED BY RECORD</span></div><button className="btn btn-copper" onClick={() => setFormOpen(true)} data-testid="button-new-release"><Plus size={15} /> New release</button></div>
    <div className="release-filters" role="search" aria-label="Filter release records">
      <div className="catalog-search release-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a release by title…" aria-label="Search releases by title" data-testid="input-search-releases" />{search && <button onClick={() => setSearch('')} aria-label="Clear release title search"><X size={14} /></button>}</div>
      <div className="select-wrap filter-select"><select value={type} onChange={(e) => setType(e.target.value as ReleaseType | '')} aria-label="Filter releases by format" data-testid="select-filter-release-format"><option value="">Every format</option>{RELEASE_TYPES.map((releaseType) => <option key={releaseType} value={releaseType}>{statusLabel(releaseType)}</option>)}</select><ChevronDown size={14} /></div>
      <div className="select-wrap filter-select"><select value={status} onChange={(e) => setStatus(e.target.value as ReleaseStatus | '')} aria-label="Filter releases by stage" data-testid="select-filter-release-stage"><option value="">Every stage</option>{RELEASE_STATUSES.map((releaseStatus) => <option key={releaseStatus} value={releaseStatus}>{statusLabel(releaseStatus)}</option>)}</select><ChevronDown size={14} /></div>
      <div className="select-wrap filter-select"><select value={sort} onChange={(e) => setSort(e.target.value as NonNullable<ListReleasesParams['sort']>)} aria-label="Sort releases" data-testid="select-sort-releases"><option value="recent">Recently updated</option><option value="title">Title A–Z</option><option value="date_asc">Date: earliest first</option><option value="date_desc">Date: latest first</option></select><ChevronDown size={14} /></div>
      <label className="release-date-filter"><span>RELEASE DATE FROM</span><input className="text-input" type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} aria-label="Release date from" data-testid="input-release-date-from" /></label>
      <label className="release-date-filter"><span>RELEASE DATE TO</span><input className="text-input" type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} aria-label="Release date to" data-testid="input-release-date-to" /></label>
      {hasFilters && <button className="btn btn-outline release-clear-filters" onClick={clearFilters} data-testid="button-clear-release-filters">Clear filters</button>}
    </div>
    <div className="release-view-switch" role="group" aria-label="Release catalog view">
      <button type="button" className={view === 'shelf' ? 'release-view-active' : ''} aria-pressed={view === 'shelf'} onClick={() => setView('shelf')} data-testid="button-release-shelf-view"><Disc3 size={14} /> Shelf</button>
      <button type="button" className={view === 'calendar' ? 'release-view-active' : ''} aria-pressed={view === 'calendar'} onClick={() => setView('calendar')} data-testid="button-release-calendar-view"><CalendarDays size={14} /> Calendar</button>
    </div>
    {invalidDateRange ? <EmptyState icon={CalendarDays} title="Choose a valid date range" text="The start date must be on or before the end date." action={<button className="btn btn-outline" onClick={clearFilters} data-testid="button-reset-release-date-range">Clear filters</button>} /> : view === 'calendar' ? <section className="release-calendar-panel" aria-label="Release calendar">
      <div className="release-calendar-toolbar">
        <div className="release-month-controls">
          <button type="button" className="icon-button" aria-label="Previous month" onClick={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} data-testid="button-release-calendar-previous"><ArrowLeft size={15} /></button>
          <h2 aria-live="polite" data-testid="release-calendar-month">{calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className="icon-button" aria-label="Next month" onClick={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} data-testid="button-release-calendar-next"><ArrowRight size={15} /></button>
          <button type="button" className="btn btn-outline release-calendar-today" onClick={() => { const now = new Date(); setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1)); }} data-testid="button-release-calendar-today">This month</button>
        </div>
        <span className="release-calendar-note">Undated releases remain on the shelf.</span>
      </div>
      {calendarLoading ? <div className="loading-surface"><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table" /></div> : calendarFailed ? <ErrorState onRetry={() => { void calendarFirstPage.refetch(); calendarAdditionalPages.forEach((query) => { void query.refetch(); }); }} message="Couldn’t read releases for this month." /> : calendarRangeIsEmpty ? <EmptyState icon={CalendarDays} title="This month is outside the selected date range" text="Choose another month or adjust the release date filters." /> : <div className="release-calendar-grid" data-testid="release-calendar-grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((weekday) => <span className="release-calendar-weekday" key={weekday}>{weekday}</span>)}
        {calendarDays.map((day, index) => {
          if (!day) return <div className="release-calendar-day release-calendar-day-empty" aria-hidden="true" key={`empty-${index}`} />;
          const dayKey = calendarDateKey(day);
          const dayReleases = releasesByDate.get(dayKey) ?? [];
          const isExpanded = expandedCalendarDates.has(dayKey);
          const visibleReleases = isExpanded ? dayReleases : dayReleases.slice(0, MAX_VISIBLE_CALENDAR_RELEASES);
          const hiddenReleaseCount = dayReleases.length - visibleReleases.length;
          return <article className={`release-calendar-day ${dayReleases.length ? 'release-calendar-day-scheduled' : ''}`} key={dayKey} aria-label={`${day.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}${dayReleases.length ? `, ${dayReleases.length} ${dayReleases.length === 1 ? 'release' : 'releases'}` : ''}`}>
            <span className="release-calendar-day-number">{day.getDate()}</span>
            <div className="release-calendar-events">
              <div className="release-calendar-event-list" id={`calendar-events-${dayKey}`}>
                {visibleReleases.map((release) => <Link href={`/releases/${release.id}${filterQuery ? `?${filterQuery}` : ''}`} className="release-calendar-event" key={release.id} title={`${release.title} · ${statusLabel(release.status)}`} data-testid={`calendar-release-${release.id}`}>
                  <b>{release.title}</b><small>{statusLabel(release.status)}</small>
                </Link>)}
              </div>
              {dayReleases.length > MAX_VISIBLE_CALENDAR_RELEASES && <button
                type="button"
                className="release-calendar-more"
                aria-expanded={isExpanded}
                aria-controls={`calendar-events-${dayKey}`}
                onClick={() => setExpandedCalendarDates((current) => {
                  const next = new Set(current);
                  if (next.has(dayKey)) next.delete(dayKey);
                  else next.add(dayKey);
                  return next;
                })}
                data-testid={`calendar-toggle-releases-${dayKey}`}
              >{isExpanded ? 'Show fewer' : `Show ${hiddenReleaseCount} more`}</button>}
            </div>
          </article>;
        })}
        {!calendarReleases.length && <p className="release-calendar-empty">No dated releases are scheduled for this month.</p>}
      </div>}
    </section> : releases.isLoading ? <div className="loading-surface"><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table" /></div> : releases.isError ? <ErrorState onRetry={() => releases.refetch()} message="Couldn’t read release records." /> : !releases.data?.items.length ? hasFilters ? <EmptyState icon={Disc3} title="No releases match these filters" text="Try a different title, format, stage, or date range." action={<button className="btn btn-outline" onClick={clearFilters} data-testid="button-reset-release-filters">Clear filters</button>} /> : <EmptyState icon={Disc3} title="No releases on the shelf" text="Start a release record when songs begin to gather around a shared idea." action={<button className="btn btn-copper" onClick={() => setFormOpen(true)}><Plus size={14} /> Create a release</button>} /> : <>
      <div className="release-grid">{releases.data.items.map((release) => <Link href={`/releases/${release.id}${filterQuery ? `?${filterQuery}` : ''}`} className="release-card" key={release.id} data-testid={`card-release-${release.id}`}><span className="release-card-index">IVC / REL / {String(release.id).padStart(3, '0')}</span><span className="release-card-disc"><Disc3 size={30} strokeWidth={1.1} /></span><span className="release-type">{statusLabel(release.type)} · {release.releaseDate ? new Date(`${release.releaseDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : 'DATE TBD'}</span><h3>{release.title}</h3><div className="release-card-bottom"><StatusPill status={release.status} /><span><Music2 size={13} /> {release.songCount} {release.songCount === 1 ? 'song' : 'songs'}</span><span><FileImage size={13} /> {release.creativeAssetCount} assets</span><ArrowRight size={15} /></div></Link>)}</div>
      <nav className="release-pagination" aria-label="Release pages">
        <span className="release-pagination-count">Showing {firstResult}–{lastResult} of {releaseCount} {hasFilters ? 'matching ' : ''}releases</span>
        <div className="release-pagination-controls">
          <label className="release-page-size"><span>Per page</span><select value={pageSize} onChange={(e) => { setPage(1); setPageSize(Number(e.target.value)); }} aria-label="Releases per page" data-testid="select-release-page-size"><option value={12}>12</option><option value={24}>24</option><option value={48}>48</option><option value={100}>100</option></select></label>
          <button className="btn btn-outline" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Previous release page" data-testid="button-previous-release-page"><ArrowLeft size={14} /> Previous</button>
          <form className="release-page-jump" onSubmit={jumpToPage} noValidate>
            <label htmlFor="release-page-number">Go to page</label>
            <input id="release-page-number" type="number" min={1} max={Math.max(totalPages, 1)} step={1} value={pageInput} onChange={(event) => setPageInput(event.target.value)} aria-label="Go to release page" data-testid="input-release-page" />
            <span>of {totalPages}</span>
            <button className="btn btn-outline" type="submit" data-testid="button-jump-to-release-page">Go</button>
          </form>
          <span className="release-pagination-page" aria-live="polite">Page {page} of {totalPages}</span>
          <button className="btn btn-outline" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages} aria-label="Next release page" data-testid="button-next-release-page">Next <ArrowRight size={14} /></button>
        </div>
      </nav>
    </>}
    {formOpen && <ReleaseForm onClose={() => setFormOpen(false)} onSaved={saved} />}
  </Shell>;
}

function ReleaseDetailPage() {
  const [, params] = useRoute('/releases/:releaseId');
  const releaseId = Number(params?.releaseId);
  const backQuery = releaseCatalogQuery(
    readReleaseFilters(window.location.search),
    readReleasePagination(window.location.search).page,
    readReleasePagination(window.location.search).pageSize,
  );
  const backHref = `/releases${backQuery ? `?${backQuery}` : ''}`;
  const client = useQueryClient();
  const query = useGetRelease(releaseId, { query: { enabled: Number.isFinite(releaseId) && releaseId > 0, queryKey: getGetReleaseQueryKey(releaseId) } });
  const [editing, setEditing] = useState(false);
  if (!Number.isFinite(releaseId) || releaseId <= 0) return <NotFound />;
  if (query.isLoading) return <Shell title="Release record" kicker="A chapter in the archive"><PageLoading /></Shell>;
  if (query.isError || !query.data) return <Shell title="Release record" kicker="A chapter in the archive"><ErrorState onRetry={() => query.refetch()} message="Couldn’t open this release record." /></Shell>;
  const { release, assets, tracks } = query.data;
  const saved = () => { setEditing(false); client.invalidateQueries({ queryKey: getGetReleaseQueryKey(releaseId) }); client.invalidateQueries({ queryKey: getListReleasesQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  return <Shell title="Release record" kicker="A chapter in the archive"><div className="back-link-row"><Link href={backHref} className="back-link"><ArrowLeft size={15} /> All releases</Link><button className="btn btn-outline" onClick={() => setEditing(true)}><Pencil size={14} /> Edit record</button></div><section className="release-detail-hero"><span className="release-detail-seal"><Disc3 size={34} strokeWidth={1.1} /></span><div><span className="detail-number">RELEASE NO. {String(release.id).padStart(3, '0')} · {statusLabel(release.type).toUpperCase()}</span><h2>{release.title}</h2><div className="detail-status-row"><StatusPill status={release.status} /><span>{release.releaseDate ? new Date(`${release.releaseDate}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'Release date not set'}</span></div></div></section><ReleaseTracklist releaseId={releaseId} tracks={tracks} /><div className="release-detail-grid"><section className="panel release-assets-panel"><SectionHeader eyebrow="ORIGINALS REMAIN IN DRIVE" title="Creative assets" trailing={<Link href={`/creative-assets?releaseId=${releaseId}`} className="text-link">Manage assets <ArrowRight size={14} /></Link>} />{assets.length ? <div className="creative-asset-list">{assets.map((asset) => <CreativeAssetRow key={asset.id} asset={asset} />)}</div> : <EmptyState icon={FileImage} title="No creative files linked" text="Add a Drive-linked asset from Creative assets and associate it with this release." action={<Link href="/creative-assets" className="btn btn-outline">Open creative assets <ArrowRight size={14} /></Link>} />}</section><aside className="panel release-notes"><span className="section-eyebrow">RELEASE NOTES</span><h3>Keep the<br /><em>context close.</em></h3><p>{release.notes || 'No notes have been added to this release.'}</p><div className="notes-footer"><CalendarDays size={13} /> UPDATED {new Date(release.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}</div></aside></div>{editing && <ReleaseForm initial={release} onClose={() => setEditing(false)} onSaved={saved} />}</Shell>;
}

function WebsitePage() {
  const releases = useListWebsiteReleases();
  return <Shell title="Website" kicker="The public face of the archive">
    <section className="website-intro enter"><div><span className="intro-kicker"><span className="live-dot" /> PUBLISHING DESK</span><h2>Choose what<br /><em>leaves the room.</em></h2><p>Shape the public story, one release and one line at a time.</p></div><div className="website-stamp"><Globe2 size={25} /><span>PUBLIC<br />EDITION</span><i /></div></section>
    <WebsiteContentEditor />
    <section className="website-release-section">
      <SectionHeader eyebrow="RELEASES · IN DISPLAY ORDER" title="Public release shelf" trailing={<span className="website-count">{releases.data?.length ?? 0} RECORDS</span>} />
      <p className="website-helper">Set the order number to control the public sequence. Lower numbers appear first.</p>
      {releases.isLoading ? <div className="loading-surface"><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table" /></div> : releases.isError ? <ErrorState onRetry={() => releases.refetch()} message="Couldn’t load the website release shelf." /> : !releases.data?.length ? <EmptyState icon={Globe2} title="The public shelf is empty" text="Release records will appear here when they are ready to be presented." /> : <div className="website-release-list">{[...releases.data].sort((a, b) => a.websiteOrder - b.websiteOrder || a.title.localeCompare(b.title)).map((release, index) => <WebsiteReleaseCard key={release.releaseId} release={release} index={index} />)}</div>}
    </section>
  </Shell>;
}

function WebsiteContentEditor() {
  const query = useGetWebsiteContent();
  const client = useQueryClient();
  const update = useUpdateWebsiteContent();
  const [homeText, setHomeText] = useState('');
  const [aboutText, setAboutText] = useState('');
  const [contactText, setContactText] = useState('');
  const [socialLinks, setSocialLinks] = useState<WebsiteSocialLink[]>([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!query.data) return;
    setHomeText(query.data.homeText); setAboutText(query.data.aboutText); setContactText(query.data.contactText); setSocialLinks(query.data.socialLinks || []);
  }, [query.data]);
  const save = (event: FormEvent) => {
    event.preventDefault(); setError(''); setSaved(false);
    update.mutate({ data: { homeText, aboutText, contactText, socialLinks: socialLinks.filter((link) => link.label.trim() && link.url.trim()) } }, {
      onSuccess: () => { client.invalidateQueries({ queryKey: getGetWebsiteContentQueryKey() }); setSaved(true); },
      onError: () => setError('These site details could not be saved. Your draft remains here.'),
    });
  };
  return <section className="panel website-content-panel">
    <SectionHeader eyebrow="SHARED SITE COPY" title="Words & connections" trailing={<span className="website-save-note"><span className="live-dot" /> HOME · ABOUT · CONTACT</span>} />
    {query.isLoading ? <div className="loading-surface"><div className="skeleton skeleton-table" /></div> : query.isError ? <ErrorState onRetry={() => query.refetch()} message="Couldn’t load website copy." /> : <form onSubmit={save} className="website-content-form">
      <div className="website-copy-grid">
        <label><span className="field-label">Home introduction</span><textarea className="text-input textarea" value={homeText} onChange={(e) => setHomeText(e.target.value)} maxLength={20000} placeholder="A short welcome for the front page…" data-testid="input-website-home" /></label>
        <label><span className="field-label">About the collective</span><textarea className="text-input textarea" value={aboutText} onChange={(e) => setAboutText(e.target.value)} maxLength={30000} placeholder="The story behind the work…" data-testid="input-website-about" /></label>
        <label><span className="field-label">Contact details</span><textarea className="text-input textarea" value={contactText} onChange={(e) => setContactText(e.target.value)} maxLength={20000} placeholder="How people can reach the collective…" data-testid="input-website-contact" /></label>
      </div>
      <div className="social-editor"><div className="social-editor-heading"><div><span className="section-eyebrow">OUTWARD SIGNALS</span><h3>Social links</h3></div><button className="btn btn-outline" type="button" onClick={() => setSocialLinks((links) => [...links, { label: '', url: '' }])} data-testid="button-add-social-link"><Plus size={14} /> Add link</button></div>
        {socialLinks.length ? socialLinks.map((link, index) => <div className="social-edit-row" key={`social-${index}`} data-testid={`social-link-row-${index}`}><input className="text-input" aria-label="Social platform label" placeholder="Label, e.g. Instagram" value={link.label} onChange={(e) => setSocialLinks((all) => all.map((item, i) => i === index ? { ...item, label: e.target.value } : item))} data-testid={`input-social-label-${index}`} /><input className="text-input" aria-label="Social URL" type="url" placeholder="https://" value={link.url} onChange={(e) => setSocialLinks((all) => all.map((item, i) => i === index ? { ...item, url: e.target.value } : item))} data-testid={`input-social-url-${index}`} /><button className="icon-button track-remove" type="button" aria-label="Remove social link" onClick={() => setSocialLinks((all) => all.filter((_, i) => i !== index))} data-testid={`button-remove-social-${index}`}><Trash2 size={14} /></button></div>) : <p className="social-empty">No social links listed. Add the channels you want to share publicly.</p>}
      </div>
      {error && <p className="form-error" role="alert" data-testid="status-website-content-error">{error}</p>}
      <div className="website-form-footer"><span className={saved ? 'save-feedback save-success' : 'save-feedback'} data-testid="status-website-content">{saved ? <><CheckCircle2 size={14} /> Site copy saved</> : 'Changes are saved only when you publish them here.'}</span><button type="submit" className="btn btn-copper" disabled={update.isPending} data-testid="button-save-website-content">{update.isPending ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />} Save site copy</button></div>
    </form>}
  </section>;
}

function WebsiteReleaseCard({ release, index }: { release: WebsiteReleaseAdmin; index: number }) {
  return <article className="website-release-card" data-testid={`website-release-${release.releaseId}`}><div className="website-release-card-top"><span className="website-index">{String(index + 1).padStart(2, '0')}</span><div className="website-release-title"><span className="section-eyebrow">RELEASE {String(release.releaseId).padStart(3, '0')}</span><h3>{release.title}</h3></div><span className={`publish-pill ${release.websitePublished ? 'is-published' : ''}`} data-testid={`status-published-${release.releaseId}`}><i />{release.websitePublished ? 'PUBLIC' : 'HIDDEN'}</span><Link href={`/releases/${release.releaseId}`} className="website-open-link" data-testid={`link-website-release-${release.releaseId}`} aria-label={`Open ${release.title} release`}><ArrowRight size={16} /></Link></div><WebsiteReleaseEditor releaseId={release.releaseId} compact /></article>;
}

function WebsiteReleaseEditor({ releaseId, compact = false }: { releaseId: number; compact?: boolean }) {
  const client = useQueryClient();
  const query = useGetWebsiteRelease(releaseId, { query: { enabled: Number.isFinite(releaseId) && releaseId > 0, queryKey: getGetWebsiteReleaseQueryKey(releaseId) } });
  const update = useUpdateWebsiteRelease();
  const [published, setPublished] = useState(false);
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [links, setLinks] = useState<WebsiteListeningLink[]>([]);
  const [order, setOrder] = useState('0');
  const [lyrics, setLyrics] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [publishWarning, setPublishWarning] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewLyrics = useQueries({
    queries: (previewOpen ? query.data?.tracks ?? [] : []).map((track) => getListSongLyricsQueryOptions(track.songId, {
      query: { enabled: track.hasCurrentLyrics, queryKey: getListSongLyricsQueryKey(track.songId) },
    })),
  });
  useEffect(() => {
    if (!query.data) return;
    const item = query.data;
    setPublished(item.websitePublished); setSlug(item.websiteSlug ?? ''); setDescription(item.websiteDescription); setImageUrl(item.websiteImageUrl ?? '');
    setLinks(item.websiteListeningLinks || []); setOrder(String(item.websiteOrder));
    setLyrics(item.tracks.filter((track) => track.websiteLyricsVisible && track.hasCurrentLyrics).map((track) => track.songId));
  }, [query.data]);
  const setLink = (index: number, patch: Partial<WebsiteListeningLink>) => { setPublishWarning(false); setLinks((all) => all.map((item, i) => i === index ? { ...item, ...patch } : item)); };
  const moveLink = (index: number, delta: number) => setLinks((all) => { const copy = [...all]; const target = index + delta; if (target < 0 || target >= copy.length) return all; [copy[index], copy[target]] = [copy[target], copy[index]]; return copy; });
  const save = (allowIncompletePublication = false) => {
    setError(''); setSaved(false);
    const websiteListeningLinks = links.filter((link) => link.platform.trim() && link.url.trim());
    const hasCoverImage = Boolean(imageUrl.trim());
    const hasListeningDestination = websiteListeningLinks.some((link) => /^https?:\/\//i.test(link.url.trim()));
    if (published && (!hasCoverImage || !hasListeningDestination) && !allowIncompletePublication) {
      setPublishWarning(true);
      return;
    }
    setPublishWarning(false);
    update.mutate({ releaseId, data: { websitePublished: published, allowIncompletePublication, websiteSlug: slug.trim() || null, websiteDescription: description, websiteImageUrl: imageUrl.trim() || null, websiteListeningLinks, websiteOrder: Math.max(0, Number(order) || 0), lyricVisibleSongIds: lyrics } }, {
      onSuccess: () => { client.invalidateQueries({ queryKey: getGetWebsiteReleaseQueryKey(releaseId) }); client.invalidateQueries({ queryKey: getListWebsiteReleasesQueryKey() }); setSaved(true); },
      onError: () => setError('Could not save these release settings. Your previous public version is unchanged.'),
    });
  };
  if (query.isLoading) return <div className="website-editor-loading"><span className="skeleton" /></div>;
  if (query.isError || !query.data) return <div className="website-editor-error"><span>Website settings could not be loaded.</span><button className="text-link" onClick={() => query.refetch()} data-testid={`button-retry-website-release-${releaseId}`}>Retry <ArrowRight size={13} /></button></div>;
  const current = query.data;
  const previewTracks = current.tracks.map((track, index) => ({
    title: track.title,
    lyrics: lyrics.includes(track.songId)
      ? previewLyrics[index]?.data?.find((version) => version.isCurrent)?.content ?? null
      : null,
    hasLyricsError: lyrics.includes(track.songId) && Boolean(previewLyrics[index]?.isError),
    lyricsLoading: lyrics.includes(track.songId) && Boolean(previewLyrics[index]?.isLoading),
  }));
  return <form className={`website-release-editor ${compact ? 'compact-editor' : ''}`} onSubmit={(event) => { event.preventDefault(); save(); }}>
    {!compact && <SectionHeader eyebrow="PUBLICATION SETTINGS" title="Website presentation" trailing={<span className={`publish-pill ${published ? 'is-published' : ''}`}><i />{published ? 'PUBLIC' : 'HIDDEN'}</span>} />}
    <div className="website-release-fields">
      <label className="website-publish-toggle"><input type="checkbox" checked={published} onChange={(e) => { setPublished(e.target.checked); setPublishWarning(false); }} data-testid={`toggle-website-published-${releaseId}`} /><span className="toggle-track"><i /></span><span><b>Publish this release</b><small>{published ? 'Visible on the public release shelf' : 'Kept private on the public site'}</small></span></label>
      <label><span className="field-label">Public slug</span><div className="slug-input"><span>/collectivemusic/</span><input className="text-input" value={slug} onChange={(e) => setSlug(e.target.value)} maxLength={80} placeholder="release-name" data-testid={`input-website-slug-${releaseId}`} /></div></label>
      <label><span className="field-label">Display order</span><input className="text-input" type="number" min="0" max="1000000" value={order} onChange={(e) => setOrder(e.target.value)} data-testid={`input-website-order-${releaseId}`} /></label>
      <label className="website-wide"><span className="field-label">Public description</span><textarea className="text-input textarea" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={10000} placeholder="The words visitors will read about this release…" data-testid={`input-website-description-${releaseId}`} /></label>
      <label className="website-wide"><span className="field-label">Cover image URL</span><input className="text-input" value={imageUrl} onChange={(e) => { setImageUrl(e.target.value); setPublishWarning(false); }} maxLength={2048} placeholder="/images/cover.jpg or https://…" data-testid={`input-website-image-${releaseId}`} /></label>
    </div>
    <div className="website-link-editor"><div className="website-subheading"><div><span className="section-eyebrow">LISTENING DESTINATIONS</span><h4>Platform links</h4></div><button className="btn btn-outline" type="button" onClick={() => { setPublishWarning(false); setLinks((all) => [...all, { platform: '', url: '' }]); }} disabled={links.length >= 20} data-testid={`button-add-listening-link-${releaseId}`}><Plus size={13} /> Add destination</button></div>
      {links.length ? links.map((link, index) => <div className="listening-edit-row" key={`listen-${index}`} data-testid={`listening-link-row-${releaseId}-${index}`}><span className="listening-position">{String(index + 1).padStart(2, '0')}</span><input className="text-input" aria-label="Listening platform" placeholder="Platform" value={link.platform} onChange={(e) => setLink(index, { platform: e.target.value })} data-testid={`input-listening-platform-${releaseId}-${index}`} /><input className="text-input" type="url" aria-label="Listening link URL" placeholder="https://" value={link.url} onChange={(e) => setLink(index, { url: e.target.value })} data-testid={`input-listening-url-${releaseId}-${index}`} /><div className="listening-actions"><button type="button" className="icon-button" aria-label="Move destination up" disabled={index === 0} onClick={() => moveLink(index, -1)} data-testid={`button-listening-up-${releaseId}-${index}`}><ChevronDown className="track-up-icon" size={14} /></button><button type="button" className="icon-button" aria-label="Move destination down" disabled={index === links.length - 1} onClick={() => moveLink(index, 1)} data-testid={`button-listening-down-${releaseId}-${index}`}><ChevronDown size={14} /></button><button type="button" className="icon-button track-remove" aria-label="Remove destination" onClick={() => { setPublishWarning(false); setLinks((all) => all.filter((_, i) => i !== index)); }} data-testid={`button-listening-remove-${releaseId}-${index}`}><Trash2 size={14} /></button></div></div>) : <p className="social-empty">No listening links yet. Add a platform and URL for visitors.</p>}
    </div>
    <div className="website-lyrics"><div className="website-subheading"><div><span className="section-eyebrow">LYRIC VISIBILITY</span><h4>Tracks on this release</h4></div><span className="website-count">{current.tracks.filter((track) => track.hasCurrentLyrics).length} WITH CURRENT LYRICS</span></div>
      {current.tracks.length ? <div className="website-track-list">{current.tracks.map((track) => { const checked = lyrics.includes(track.songId); return <label className={`website-track-option ${!track.hasCurrentLyrics ? 'lyrics-unavailable' : ''}`} key={track.songId} data-testid={`website-track-${releaseId}-${track.songId}`}><span className="website-track-icon">{checked ? <Eye size={14} /> : <EyeOff size={14} />}</span><span className="website-track-copy"><b>{track.title}</b><small>{track.hasCurrentLyrics ? (checked ? 'Current lyrics are public' : 'Current lyrics stay private') : 'No current lyrics available'}</small></span><input type="checkbox" checked={checked} disabled={!track.hasCurrentLyrics} onChange={(e) => setLyrics((ids) => e.target.checked ? [...ids, track.songId] : ids.filter((id) => id !== track.songId))} data-testid={`toggle-website-lyrics-${releaseId}-${track.songId}`} /></label>; })}</div> : <p className="social-empty">No linked tracks yet. Add songs to the release tracklist first.</p>}
    </div>
    {publishWarning && <div className="website-publish-warning" role="alert" data-testid={`warning-incomplete-publication-${releaseId}`}><div><b>This release is missing public information.</b><p>{!imageUrl.trim() && !links.some((link) => link.platform.trim() && /^https?:\/\//i.test(link.url.trim())) ? 'Add cover artwork and at least one valid listening destination.' : !imageUrl.trim() ? 'Add cover artwork before publishing.' : 'Add at least one valid listening destination before publishing.'} Visitors will see a placeholder for missing artwork and no listening buttons for missing links.</p></div><div className="website-warning-actions"><button type="button" className="btn btn-outline" onClick={() => setPublishWarning(false)} data-testid={`button-review-publication-${releaseId}`}>Review details</button><button type="button" className="btn btn-copper" onClick={() => save(true)} disabled={update.isPending} data-testid={`button-publish-incomplete-${releaseId}`}>Publish anyway</button></div></div>}
    <section className="website-preview-section">
      <div className="website-preview-toolbar">
        <div><span className="section-eyebrow">PRIVATE REVIEW</span><p>Check the public layout without publishing this release.</p></div>
        <button type="button" className="btn btn-outline" aria-expanded={previewOpen} aria-controls={`website-release-preview-${releaseId}`} onClick={() => setPreviewOpen((open) => !open)} data-testid={`button-preview-website-release-${releaseId}`}>
          <Eye size={14} /> {previewOpen ? 'Hide preview' : 'Preview release'}
        </button>
      </div>
      {previewOpen && <WebsiteReleasePreview
        id={`website-release-preview-${releaseId}`}
        title={current.title}
        description={description}
        imageUrl={imageUrl}
        links={links.filter((link) => link.platform.trim() && /^https?:\/\//i.test(link.url))}
        tracks={previewTracks}
      />}
    </section>
    {error && <p className="form-error" role="alert" data-testid={`status-website-release-error-${releaseId}`}>{error}</p>}
    <div className="website-form-footer"><span className={saved ? 'save-feedback save-success' : 'save-feedback'} data-testid={`status-website-release-${releaseId}`}>{saved ? <><CheckCircle2 size={14} /> Website settings saved</> : 'Publishing changes never alters the archive record.'}</span><button type="submit" className="btn btn-copper" disabled={update.isPending} data-testid={`button-save-website-release-${releaseId}`}>{update.isPending ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />} Save website settings</button></div>
  </form>;
}

function WebsiteReleasePreview({ id, title, description, imageUrl, links, tracks }: {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  links: WebsiteListeningLink[];
  tracks: { title: string; lyrics: string | null; hasLyricsError: boolean; lyricsLoading: boolean }[];
}) {
  const safeImageUrl = /^https?:\/\//i.test(imageUrl) || imageUrl.startsWith('/') ? imageUrl : '';
  return <div className="website-release-preview" id={id} data-testid={id}>
    <div className="website-preview-private-note"><EyeOff size={13} /> Preview only · this release is not being published</div>
    <div className="website-preview-page">
      <div className="website-preview-artwork">
        {safeImageUrl ? <img src={safeImageUrl} alt={`${title || 'Release'} artwork`} /> : <div className="website-preview-artwork-empty"><span>Infinite Vibes Collective</span><strong>{title || 'Release title'}</strong></div>}
      </div>
      <div className="website-preview-heading">
        <span className="section-eyebrow">COLLECTIVE MUSIC</span>
        <h3>{title || 'Release title'}</h3>
        {description && <p>{description}</p>}
        {links.length > 0 && <div className="website-preview-links" aria-label="Preview listening links">
          {links.map((link, index) => <a key={`${link.platform}-${link.url}-${index}`} href={link.url} target="_blank" rel="noreferrer">{link.platform}<span aria-hidden="true">↗</span></a>)}
        </div>}
      </div>
      <div className="website-preview-tracklist">
        <h4>Tracklist</h4>
        {tracks.length ? <ol>{tracks.map((track, index) => <li key={`${track.title}-${index}`}>
          <div><span>{String(index + 1).padStart(2, '0')}</span><b>{track.title}</b></div>
          {track.lyricsLoading && <small className="website-preview-lyrics-status">Loading current lyrics…</small>}
          {track.hasLyricsError && <small className="website-preview-lyrics-error">Could not load current lyrics.</small>}
          {track.lyrics && <details><summary>Lyrics</summary><pre>{track.lyrics}</pre></details>}
        </li>)}</ol> : <p>Track information will be available soon.</p>}
      </div>
    </div>
  </div>;
}

function ReleaseTracklist({ releaseId, tracks }: { releaseId: number; tracks: ReleaseTrack[] }) {
  const client = useQueryClient();
  const songs = useListSongs({ limit: 200 });
  const saveTracklist = useUpdateReleaseTracklist();
  const [selectedSongId, setSelectedSongId] = useState('');
  const [error, setError] = useState('');
  const pending = saveTracklist.isPending;
  const currentIds = tracks.map((track) => track.songId);
  const availableSongs = songs.data?.filter((song) => !currentIds.includes(song.id)) ?? [];

  const save = (songIds: number[]) => {
    setError('');
    saveTracklist.mutate(
      { releaseId, data: { songIds } },
      {
        onSuccess: () => {
          setSelectedSongId('');
          client.invalidateQueries({ queryKey: getGetReleaseQueryKey(releaseId) });
          client.invalidateQueries({ queryKey: getListReleasesQueryKey() });
        },
        onError: () => setError('Could not save the tracklist. Your previous order is still in place.'),
      },
    );
  };
  const move = (index: number, offset: number) => {
    const next = [...currentIds];
    const target = index + offset;
    [next[index], next[target]] = [next[target], next[index]];
    save(next);
  };

  return <><WebsiteReleaseEditor releaseId={releaseId} /><section className="panel release-tracklist-panel">
    <SectionHeader eyebrow="ORDERED SONGS" title="Tracklist" trailing={<span className="track-count">{tracks.length} {tracks.length === 1 ? 'TRACK' : 'TRACKS'}</span>} />
    {tracks.length ? <ol className="release-tracklist" aria-label="Release tracklist">
      {tracks.map((track, index) => <li className="release-track-row" key={track.songId} data-testid={`release-track-${track.songId}`}>
        <span className="track-position">{String(index + 1).padStart(2, '0')}</span>
        <Link href={`/songs/${track.songId}`} className="release-track-title">{track.songTitle}<small>{statusLabel(track.songStatus)}</small></Link>
        <div className="track-actions">
          <button className="icon-button" type="button" onClick={() => move(index, -1)} disabled={pending || index === 0} aria-label={`Move ${track.songTitle} up`}><ChevronDown className="track-up-icon" size={14} /></button>
          <button className="icon-button" type="button" onClick={() => move(index, 1)} disabled={pending || index === tracks.length - 1} aria-label={`Move ${track.songTitle} down`}><ChevronDown size={14} /></button>
          <button className="icon-button track-remove" type="button" onClick={() => save(currentIds.filter((id) => id !== track.songId))} disabled={pending} aria-label={`Remove ${track.songTitle}`}><X size={14} /></button>
        </div>
      </li>)}
    </ol> : <p className="tracklist-empty">No songs on this release yet. Choose catalog songs below to start the order.</p>}
    <div className="tracklist-add-row">
      <div className="select-wrap">
        <select className="text-input" aria-label="Choose a catalog song" value={selectedSongId} onChange={(event) => setSelectedSongId(event.target.value)} disabled={pending || songs.isLoading || !availableSongs.length}>
          <option value="">{songs.isLoading ? 'Loading catalog…' : availableSongs.length ? 'Choose a catalog song…' : 'No more songs available'}</option>
          {availableSongs.map((song) => <option key={song.id} value={song.id}>{song.title}</option>)}
        </select><ChevronDown size={14} />
      </div>
      <button className="btn btn-outline" type="button" onClick={() => selectedSongId && save([...currentIds, Number(selectedSongId)])} disabled={pending || !selectedSongId}><Plus size={14} /> Add track</button>
    </div>
    {songs.isError && <p className="form-error">Could not load catalog songs. Try refreshing this page.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section></>;
}

function CreativeAssetRow({ asset }: { asset: CreativeAsset }) {
  const Icon = asset.type.includes('video') || asset.type === 'visualizer' ? FileVideo2 : asset.type.includes('artwork') || asset.type === 'press_photo' ? FileImage : FileText;
  const relation = asset.songTitle || asset.releaseTitle || 'Unlinked record';
  return <div className="creative-row" data-testid={`row-creative-asset-${asset.id}`}><span className="file-icon file-image"><Icon size={16} /></span><div className="asset-main"><b>{asset.title}</b><small>{statusLabel(asset.type)} · {relation}</small></div><StatusPill status={asset.status} /><a className="asset-open" href={asset.driveUrl} target="_blank" rel="noreferrer" aria-label={`Open ${asset.title} in Drive`}><ExternalLink size={14} /></a></div>;
}

function CreativeAssetForm({ initial, onClose, onSaved }: { initial?: CreativeAsset; onClose: () => void; onSaved: () => void }) {
  const client = useQueryClient();
  const create = useCreateCreativeAsset();
  const update = useUpdateCreativeAsset();
  const songs = useListSongs({ limit: 200 });
  const firstReleasePage = useListReleases({ page: 1, pageSize: 100 });
  const additionalReleasePages = useQueries({
    queries: Array.from(
      { length: Math.max(0, (firstReleasePage.data?.totalPages ?? 1) - 1) },
      (_, index) => getListReleasesQueryOptions({ page: index + 2, pageSize: 100 }),
    ),
  });
  const allReleasesLoaded = !firstReleasePage.isLoading && additionalReleasePages.every((query) => query.isSuccess);
  const releaseLoadFailed = firstReleasePage.isError || additionalReleasePages.some((query) => query.isError);
  const releaseOptions = [
    ...(firstReleasePage.data?.items ?? []),
    ...additionalReleasePages.flatMap((query) => query.data?.items ?? []),
  ];
  const [title, setTitle] = useState(initial?.title ?? '');
  const [type, setType] = useState<CreativeAssetType>(initial?.type ?? 'song_artwork');
  const [status, setStatus] = useState<CreativeAssetStatus>(initial?.status ?? 'working');
  const [driveUrl, setDriveUrl] = useState(initial?.driveUrl ?? '');
  const [songId, setSongId] = useState(initial?.songId ? String(initial.songId) : '');
  const [releaseId, setReleaseId] = useState(initial?.releaseId ? String(initial.releaseId) : '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState('');
  const releases = {
    data: allReleasesLoaded ? releaseOptions : undefined,
  };
  const pending = create.isPending || update.isPending;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    let parsed: URL;
    try { parsed = new URL(driveUrl); } catch { setError('Enter a valid Google Drive file URL.'); return; }
    const fileId = parsed.pathname.match(/\/d\/([^/]+)/)?.[1] || parsed.searchParams.get('id');
    if (!['drive.google.com', 'docs.google.com'].includes(parsed.hostname) || !fileId) { setError('Use a Google Drive file link that contains a file ID.'); return; }
    if (!title.trim()) { setError('Give this asset a useful name.'); return; }
    const done = () => { setError(''); onSaved(); client.invalidateQueries({ queryKey: getListCreativeAssetsQueryKey() }); client.invalidateQueries({ queryKey: getListReleasesQueryKey() }); client.invalidateQueries({ queryKey: getListSongsQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
    if (initial) update.mutate({ assetId: initial.id, data: { title: title.trim(), type, status, songId: songId ? Number(songId) : null, releaseId: releaseId ? Number(releaseId) : null, notes: notes.trim() || null } }, { onSuccess: done, onError: () => setError('Could not update this creative asset.') });
    else create.mutate({ data: { title: title.trim(), type, driveUrl: parsed.toString(), songId: songId ? Number(songId) : null, releaseId: releaseId ? Number(releaseId) : null, notes: notes.trim() || null } }, { onSuccess: done, onError: () => setError('Could not add this Drive file. Check the link and try again.') });
  };
  return (
    <div className="modal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card wide-modal" role="dialog" aria-modal="true" aria-labelledby="creative-form-title">
        <div className="modal-top"><span className="modal-kicker">{initial ? 'EDIT CREATIVE RECORD' : 'LINK ONE DRIVE FILE'}</span><button className="icon-button" onClick={onClose} aria-label="Close asset form"><X size={17} /></button></div>
        <h2 id="creative-form-title">{initial ? 'Refine the asset record.' : 'Keep the original where it is.'}</h2>
        <p className="modal-description">Add one file link at a time. HQ stores the reference, never a copy of the file.</p>
        <form onSubmit={submit}>
          <label className="field-label">Asset title</label>
          <input className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={240} placeholder="A name you will recognize" autoFocus />
          <label className="field-label">Google Drive file URL</label>
          <input className="text-input" type="url" value={driveUrl} onChange={(e) => setDriveUrl(e.target.value)} placeholder="https://drive.google.com/file/d/…" disabled={Boolean(initial)} />
          <div className="field-grid">
            <div><label className="field-label">Asset kind</label><div className="select-wrap"><select className="text-input" value={type} onChange={(e) => setType(e.target.value as CreativeAssetType)}>{CREATIVE_TYPES.map((t) => <option key={t} value={t}>{statusLabel(t.replaceAll('_', ' '))}</option>)}</select><ChevronDown size={14} /></div></div>
            <div><label className="field-label">Record status</label><div className="select-wrap"><select className="text-input" value={status} onChange={(e) => setStatus(e.target.value as CreativeAssetStatus)}>{CREATIVE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={14} /></div></div>
          </div>
          <div className="field-grid">
            <div><label className="field-label">Song link <span>OPTIONAL</span></label><div className="select-wrap"><select className="text-input" value={songId} onChange={(e) => setSongId(e.target.value)}><option value="">No song linked</option>{songs.data?.map((song) => <option key={song.id} value={song.id}>{song.title}</option>)}</select><ChevronDown size={14} /></div></div>
            <div>
              <label className="field-label">Release link <span>OPTIONAL</span></label>
              <div className="select-wrap">
                <select className="text-input" value={releaseId} onChange={(e) => setReleaseId(e.target.value)} disabled={!allReleasesLoaded || releaseLoadFailed}>
                  <option value="">{releaseLoadFailed ? 'Release list unavailable' : allReleasesLoaded ? 'No release linked' : 'Loading releases…'}</option>
                  {releases.data?.map((release) => <option key={release.id} value={release.id}>{release.title}</option>)}
                </select>
                <ChevronDown size={14} />
              </div>
              {releaseLoadFailed && <p className="form-error" role="alert">Could not load the release catalog. Try again before linking a release.</p>}
            </div>
          </div>
          <label className="field-label">Notes <span>OPTIONAL</span></label>
          <textarea className="text-input textarea" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={10000} placeholder="Version, crop, usage, or anything worth remembering…" />
          {error && <p className="form-error">{error}</p>}
          <div className="drive-origin-note"><ShieldCheck size={14} /> File stays in Drive. This record stores its link and archive metadata only.</div>
          <div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-copper" disabled={pending || (initial && !driveUrl)}>{pending ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />}{initial ? 'Save changes' : 'Link Drive file'}</button></div>
        </form>
      </div>
    </div>
  );
}

function CreativeAssetsPage() {
  const [, setLocation] = useLocation();
  const client = useQueryClient();
  const linkedReleaseId = Number(new URLSearchParams(window.location.search).get('releaseId')) || undefined;
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CreativeAsset | undefined>();
  const [statusNotice, setStatusNotice] = useState('');
  const [reviewMode, setReviewMode] = useState(false);
  const params = useMemo(() => ({ search: search.trim() || undefined, type: type ? type as CreativeAssetType : undefined, status: status ? status as CreativeAssetStatus : undefined, releaseId: linkedReleaseId, limit: 500 }), [search, type, status, linkedReleaseId]);
  const query = useListCreativeAssets(params, { query: { enabled: !reviewMode, queryKey: getListCreativeAssetsQueryKey(params) } });
  const update = useUpdateCreativeAsset();
  const indexCoverArt = useIndexCoverArtFolder();
  const closeForm = () => { setFormOpen(false); setEditing(undefined); };
  const saved = () => { closeForm(); client.invalidateQueries({ queryKey: getListCreativeAssetsQueryKey() }); client.invalidateQueries({ queryKey: getListReleasesQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  const changeStatus = (asset: CreativeAsset, next: CreativeAssetStatus) => update.mutate({ assetId: asset.id, data: { status: next } }, { onSuccess: () => { setStatusNotice('Asset status updated.'); client.invalidateQueries({ queryKey: getListCreativeAssetsQueryKey() }); client.invalidateQueries({ queryKey: getListReleasesQueryKey() }); client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); }, onError: () => setStatusNotice('Could not update the asset status. Please try again.') });
  const indexCoverArtFolder = () => {
    setStatusNotice('');
    indexCoverArt.mutate({ data: {} }, {
      onSuccess: (result) => {
        setStatusNotice(`Indexed ${result.indexedFiles} new cover images; ${result.alreadyPresent} already in the library. Skipped ${result.skippedNonImageFiles} non-image files. Music videos are added individually.`);
        client.invalidateQueries({ queryKey: getListCreativeAssetsQueryKey() });
        client.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      },
      onError: () => setStatusNotice('Could not index the approved cover-art folder. Drive files were not changed.'),
    });
  };
  const reviewCandidate = (asset: CreativeAsset, suggestedType: 'song_artwork' | 'album_artwork') => {
    setEditing({ ...asset, type: suggestedType });
    setFormOpen(true);
  };
  return <Shell title="Creative assets" kicker="Originals stay in their own place"><div className="creative-intro"><div><span className="intro-kicker"><Link2 size={13} /> DRIVE-LINKED CREATIVE RECORDS</span><h2>Every visual has<br /><em>a way back.</em></h2><p>Cover images can be indexed for review. Music videos and other files are linked one at a time; originals stay in Drive.</p></div><div className="creative-stamp"><FileImage size={26} /><span>LINKED<br />NOT COPIED</span></div></div>
    {statusNotice && <div className={`inline-notice ${statusNotice.startsWith('Could not') ? 'notice-warn' : ''}`} role="status"><CheckCircle2 size={14} /> {statusNotice}<button className="icon-button" onClick={() => setStatusNotice('')} aria-label="Dismiss status message"><X size={13} /></button></div>}
    {reviewMode ? <CoverArtReviewQueue onBack={() => setReviewMode(false)} onEdit={reviewCandidate} onArchive={(asset) => changeStatus(asset, 'archived')} archivePending={update.isPending} /> : <>
      <div className="catalog-toolbar creative-toolbar"><div className="catalog-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search titles, notes, linked records…" aria-label="Search creative assets" />{search && <button onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}</div><div className="catalog-controls"><div className="select-wrap filter-select"><select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by creative asset type"><option value="">Every kind</option>{CREATIVE_TYPES.map((t) => <option key={t} value={t}>{statusLabel(t.replaceAll('_', ' '))}</option>)}</select><ChevronDown size={14} /></div><div className="select-wrap filter-select"><select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by asset status"><option value="">Every status</option>{CREATIVE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={14} /></div><button className="btn btn-outline" onClick={() => { setStatusNotice(''); setReviewMode(true); }} data-testid="button-review-cover-art"><FileImage size={14} /> Review cover art</button><button className="btn btn-outline" onClick={indexCoverArtFolder} disabled={indexCoverArt.isPending} data-testid="button-index-cover-art">{indexCoverArt.isPending ? <LoaderCircle className="spin" size={14} /> : <FolderSearch size={14} />} Index cover art</button><button className="btn btn-copper" onClick={() => setFormOpen(true)} data-testid="button-link-creative-asset"><Plus size={14} /> Link file</button></div></div>
      {linkedReleaseId && <div className="inline-notice"><Link2 size={15} /> Filtered to creative assets attached to release {linkedReleaseId}. <button className="text-link" onClick={() => setLocation('/creative-assets')}>Clear filter</button></div>}
      <div className="catalog-meta"><span>{query.isLoading ? 'READING CREATIVE RECORDS…' : `${query.data?.length ?? 0} ASSET RECORDS`}</span><span>ORIGINAL FILES REMAIN IN DRIVE</span></div>
      {query.isLoading ? <div className="loading-surface"><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table" /><div className="skeleton skeleton-table short" /></div> : query.isError ? <ErrorState onRetry={() => query.refetch()} message="Couldn’t read creative asset records." /> : !query.data?.length ? <EmptyState icon={FileImage} title={search || type || status ? 'No records match these filters' : 'A place for the visual side'} text={search || type || status ? 'Try another title, kind, or status.' : 'Link a Drive file one at a time. Artwork, press photos and video all stay in their original home.'} action={!search && !type && !status ? <button className="btn btn-copper" onClick={() => setFormOpen(true)}><Plus size={14} /> Link the first file</button> : undefined} /> : <div className="creative-library">{query.data.map((asset) => <article className="creative-card" key={asset.id} data-testid={`card-creative-asset-${asset.id}`}><div className={`creative-card-art creative-kind-${asset.type}`}><span>{asset.type.includes('video') || asset.type === 'visualizer' ? <FileVideo2 size={26} /> : <FileImage size={26} />}</span><small>{statusLabel(asset.type.replaceAll('_', ' '))}</small></div><div className="creative-card-body"><div className="creative-title-line"><h3>{asset.title}</h3><button className="icon-button" onClick={() => { setEditing(asset); setFormOpen(true); }} aria-label={`Edit ${asset.title}`}><Pencil size={14} /></button></div><div className="creative-relations">{asset.songId ? <Link href={`/songs/${asset.songId}`}><Music2 size={12} /> {asset.songTitle || 'Linked song'}</Link> : null}{asset.releaseId ? <Link href={`/releases/${asset.releaseId}`}><Disc3 size={12} /> {asset.releaseTitle || 'Linked release'}</Link> : null}{!asset.songId && !asset.releaseId && <span>Unlinked record</span>}</div><p className="creative-note">{asset.notes || 'No notes on this file.'}</p><div className="creative-card-footer"><div className="select-wrap status-select"><select value={asset.status} onChange={(e) => changeStatus(asset, e.target.value as CreativeAssetStatus)} aria-label={`Set ${asset.title} status`} disabled={update.isPending}>{CREATIVE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={12} /></div><a className="text-link" href={asset.driveUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open original</a></div></div></article>)}</div>}
    </>}
    {(formOpen || editing) && <CreativeAssetForm initial={editing} onClose={closeForm} onSaved={saved} />}
  </Shell>;
}

function DrivePage() {
  const queryClient = useQueryClient();
  const groupPass = useDriveGroupPass();
  const { user } = useUser();
  const introDismissed = isDriveIntroDismissed(user?.unsafeMetadata);
  const [introSaving, setIntroSaving] = useState(false);
  const [introError, setIntroError] = useState('');
  const refreshButtonRef = useRef<HTMLButtonElement>(null);
  const showIntroButtonRef = useRef<HTMLButtonElement>(null);
  const toggleIntro = async (dismissed: boolean) => {
    if (!user || introSaving || groupPass.saving) return;
    setIntroSaving(true);
    setIntroError('');
    try {
      await saveDriveIntroPreference(user, dismissed);
      if (dismissed) requestAnimationFrame(() => {
        if (!refreshButtonRef.current?.disabled) refreshButtonRef.current?.focus();
        else showIntroButtonRef.current?.focus();
      });
    } catch {
      setIntroError('Could not save this choice to your account. Please try again.');
    } finally {
      setIntroSaving(false);
    }
  };
  const [refreshing, setRefreshing] = useState(false);
  const [folderSearch, setFolderSearch] = useState('Tracks (All) - WAV Files');
  const [selectedFolder, setSelectedFolder] = useState<DriveFolder | null>(null);
  const [searchStarted, setSearchStarted] = useState(false);
  const [folderSearchKey, setFolderSearchKey] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [assetFilter, setAssetFilter] = useState<'all' | 'unassigned'>('all');
  const [assetSearch, setAssetSearch] = useState('');
  const isAllowedFolderName = folderSearchKey.trim().toLowerCase() === 'tracks (all) - wav files';
  const foldersQuery = useFindDriveFolders({ name: folderSearchKey }, { query: { enabled: Boolean(folderSearchKey) && isAllowedFolderName, queryKey: getFindDriveFoldersQueryKey({ name: folderSearchKey }) } });
  const indexer = useIndexDriveFolder();
  const importGroup = useImportDriveGroup();
  const [bulkImporting, setBulkImporting] = useState(false);
  const assetsQuery = useListDriveAssets({ search: assetSearch.trim() || undefined, unassigned: assetFilter === 'unassigned' ? true : undefined, limit: 500 });
  const groupsQuery = useListDriveGroups({ query: { enabled: true, queryKey: getListDriveGroupsQueryKey() } });
  const [expandedReviewGroups, setExpandedReviewGroups] = useState<Set<string>>(() => new Set());
  const [selectedReviewGroups, setSelectedReviewGroups] = useState<Set<string>>(() => new Set());
  const visibleReviewGroups = useMemo(() => visibleDriveGroups(groupsQuery.data, groupPass.keys), [groupsQuery.data, groupPass.keys]);
  const reviewRows = useMemo(() => driveReviewRows(groupsQuery.data, groupPass.keys, groupPass.notices), [groupsQuery.data, groupPass.keys, groupPass.notices]);
  const reviewGroupKeys = visibleReviewGroups?.map((group) => group.key) ?? [];
  const allReviewExpanded = allReviewGroupsExpanded(reviewGroupKeys, expandedReviewGroups);
  const reviewFiles = useMemo(() => visibleReviewGroups?.flatMap((group) => group.files), [visibleReviewGroups]);
  const reviewAudio = useDriveReviewAudio(reviewFiles);
  const songsQuery = useListSongs({ limit: 200 });
  const assign = useAssignDriveAsset();
  const refreshDrivePage = async () => {
    if (bulkImporting) return;
    setRefreshing(true);
    setStatusMessage('');
    try {
      const { folder, result } = await refreshDrive({
        selectedFolder,
        findFolders: () => queryClient.fetchQuery({
          ...getFindDriveFoldersQueryOptions({ name: 'Tracks (All) - WAV Files' }),
          staleTime: 0,
        }),
        indexFolder: (folderId) => indexer.mutateAsync({ data: { folderId } }),
        reload: async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: getListDriveAssetsQueryKey() }, { throwOnError: true }),
            queryClient.invalidateQueries({ queryKey: getListDriveGroupsQueryKey() }, { throwOnError: true }),
            queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }),
            queryClient.invalidateQueries({ queryKey: getListSongsQueryKey() }, { throwOnError: true }),
            queryClient.invalidateQueries({ predicate: (query) => typeof query.queryKey[0] === 'string' && /^\/api\/songs\/\d+$/.test(query.queryKey[0]) }),
          ]);
        },
      });
      setSelectedFolder(folder);
      setStatusMessage(`Refresh complete: ${result.indexedFiles} files across ${result.foldersVisited} folders. Drive renames and removals are now reflected in the index. Song records and Drive originals were not changed.`);
    } catch (error) {
      setStatusMessage(`Could not complete refresh. ${error instanceof Error && (error.message.includes('approved WAV folder') || error.message.includes('WAV folder was not found')) ? error.message : 'Please try again. Drive originals were not changed.'}`);
    } finally {
      setRefreshing(false);
    }
  };
  const searchFolders = (event: FormEvent) => { event.preventDefault(); setSelectedFolder(null); setStatusMessage(''); setSearchStarted(true); setFolderSearchKey(folderSearch.trim()); };
  const doImport = (group: DriveGroup) => importGroup.mutate({ groupKey: group.key, data: { title: group.title } }, {
    onSuccess: () => {
      setStatusMessage(`“${group.title}” was added to the song catalog.`);
      queryClient.invalidateQueries({ queryKey: getListDriveGroupsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListDriveAssetsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListSongsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
    },
    onError: () => setStatusMessage(`Could not import “${group.title}”. Please try again.`),
  });
  const assignToSong = (assetId: string, songId: string) => {
    if (!songId || bulkImporting) return;
    assign.mutate({ assetId, data: { songId: Number(songId) } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDriveAssetsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListSongsQueryKey() });
        setStatusMessage('File linked to the selected song. The Drive original was not changed.');
      },
      onError: () => setStatusMessage('That file could not be linked. Please try again.'),
    });
  };
  return <Shell title="Drive index" kicker="Read-only by design">
    <div className="overview-actions"><button ref={refreshButtonRef} type="button" className="btn btn-outline" onClick={() => void refreshDrivePage()} disabled={bulkImporting || refreshing || indexer.isPending || importGroup.isPending || assign.isPending} aria-busy={refreshing} title="Update renamed files and remove index entries for files no longer in the approved folder. Song records and Drive originals are kept." data-testid="button-refresh-drive">{refreshing ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />}{refreshing ? 'Refreshing…' : 'Refresh from Drive'}</button>{introDismissed && <button ref={showIntroButtonRef} type="button" className="text-link" disabled={introSaving || !user} aria-busy={introSaving} onClick={() => void toggleIntro(false)} data-testid="button-show-drive-intro">{introSaving ? 'Saving…' : 'Show introduction'}</button>}</div>
    {introError && <p className="form-error" role="alert" data-testid="error-drive-intro-preference">{introError}</p>}
    {!introDismissed && <div className="drive-intro drive-intro-dismissible" data-testid="drive-introduction"><button type="button" className="icon-button drive-intro-dismiss" disabled={introSaving || !user} aria-busy={introSaving} onClick={() => void toggleIntro(true)} aria-label={introSaving ? 'Saving introduction preference' : 'Dismiss Drive introduction'} data-testid="button-dismiss-drive-intro">{introSaving ? <LoaderCircle size={18} className="spin" /> : <X size={18} />}</button><div><span className="intro-kicker"><ShieldCheck size={13} /> DRIVE FILES ARE NEVER MODIFIED</span><h2>Find the right<br /><em>folder, not a shortcut.</em></h2><p>Index a named folder, review suggested song groups, then bring records into the catalog one at a time.</p></div><div className="drive-stamp"><FolderSearch size={24} /><span>SAFE<br />INDEXING</span></div></div>}
    {statusMessage && <div className={`inline-notice ${statusMessage.startsWith('Could not') || statusMessage.startsWith('Indexing could') ? 'notice-warn' : ''}`} role="status" data-testid="status-drive-message"><CheckCircle2 size={16} /><span>{statusMessage}</span><button onClick={() => setStatusMessage('')} aria-label="Dismiss message"><X size={14} /></button></div>}
    <section className="drive-step-panel">
      <div className="step-heading"><span className="step-number">01</span><div><span className="section-eyebrow">CHOOSE A SOURCE</span><h2>Find the named folder</h2></div></div>
      <form className="folder-search-form" onSubmit={searchFolders}><div className="folder-search-input"><Search size={16} /><input value={folderSearch} onChange={(e) => setFolderSearch(e.target.value)} placeholder="Type an exact folder name…" aria-label="Drive folder name" data-testid="input-drive-folder-search" /></div><button type="submit" className="btn btn-copper" disabled={!folderSearch.trim()} data-testid="button-search-folders"><FolderSearch size={15} /> Find folder</button></form>
      {foldersQuery.isFetching && <div className="inline-loading"><span className="loading-dot" /> Looking for folders named “{folderSearchKey}”</div>}
      {searchStarted && !isAllowedFolderName && <div className="folder-empty">This stage only searches <b>Tracks (All) - WAV Files</b> inside the approved Infinite Vibes Collective archive.</div>}
      {searchStarted && isAllowedFolderName && !foldersQuery.isFetching && foldersQuery.isError && <ErrorState onRetry={() => foldersQuery.refetch()} message="Couldn’t search Drive folders. Check the integration and try again." />}
      {searchStarted && isAllowedFolderName && !foldersQuery.isFetching && !foldersQuery.isError && foldersQuery.data?.length === 0 && <div className="folder-empty">No <b>Tracks (All) - WAV Files</b> folder was found under <b>Infinite Vibes Collective / Tracks (All)</b> in this Drive account.</div>}
      {foldersQuery.data && foldersQuery.data.length > 0 && <div className="folder-results"><div className="result-label">{foldersQuery.data.length} MATCHING {foldersQuery.data.length === 1 ? 'FOLDER' : 'FOLDERS'}</div>{foldersQuery.data.map((folder) => <div className={`folder-result-wrap ${selectedFolder?.id === folder.id ? 'folder-selected' : ''}`} key={folder.id}><button className="folder-result-button" onClick={() => { setSelectedFolder(folder); setStatusMessage(''); }} data-testid={`button-select-folder-${folder.id}`}><span className="folder-icon"><Folder size={17} /></span><span className="folder-result-copy"><b>{folder.name}</b><small>Infinite Vibes Collective / Tracks (All){folder.modifiedTime ? ` · Changed ${new Date(folder.modifiedTime).toLocaleDateString()}` : ''}</small></span>{selectedFolder?.id === folder.id && <CheckCircle2 size={17} className="selected-check" />}</button><a href={folder.webViewLink} target="_blank" rel="noreferrer" className="folder-open" aria-label={`Open ${folder.name} in Drive`} data-testid={`link-folder-${folder.id}`}><ArrowRight size={14} /></a></div>)}</div>}
      {selectedFolder && <div className="selected-folder-summary"><div><span className="section-eyebrow">SELECTED SOURCE</span><strong><Folder size={16} /> {selectedFolder.name}</strong><small>Within Infinite Vibes Collective / Tracks (All). Use Refresh from Drive to update the index.</small></div></div>}
    </section>
    <section className="drive-step-panel review-panel">
      <div className="step-heading"><span className="step-number">02</span><div><span className="section-eyebrow">REVIEW BEFORE IMPORT</span><h2>Suggested song groups</h2><p>Each import creates one app-side song record and links its files. Originals stay put.</p></div><span className="read-only-seal"><ShieldCheck size={13} /> READ ONLY</span></div>
      <div className="overview-actions drive-review-toolbar"><button type="button" className="btn btn-outline" disabled={groupsQuery.isLoading || groupsQuery.isError || !reviewGroupKeys.length} aria-expanded={allReviewExpanded} aria-controls="drive-review-groups" onClick={() => setExpandedReviewGroups((current) => toggleAllReviewGroups(reviewGroupKeys, current))} data-testid="button-toggle-all-review-groups"><ChevronDown className={allReviewExpanded ? 'rotate' : ''} size={14} />{allReviewExpanded ? 'Collapse all' : 'Expand all'}</button><DriveImportAll groups={visibleReviewGroups ?? []} disabled={groupsQuery.isLoading || groupsQuery.isError || importGroup.isPending || groupPass.saving || introSaving || refreshing || assign.isPending} onBusyChange={setBulkImporting} />
      <DriveGroupingControls groups={visibleReviewGroups ?? []} selected={selectedReviewGroups} setSelected={setSelectedReviewGroups}
        blocked={bulkImporting || groupPass.saving || introSaving || refreshing || importGroup.isPending || assign.isPending || groupsQuery.isLoading || groupsQuery.isError}
        onCombined={(group) => {
          setExpandedReviewGroups((current) => new Set([...current, group.key]));
          setStatusMessage(`“${group.title}” was saved as one review group. No song was imported.`);
          queryClient.invalidateQueries({ queryKey: getListDriveGroupsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListDriveAssetsQueryKey() });
        }} />
      </div>
      <DriveReviewAudio player={reviewAudio} />
      {groupPass.error && <p className="form-error" role="alert" data-testid="error-pass-drive-group">{groupPass.error}</p>}
      {groupsQuery.isLoading ? <div className="group-skeleton"><div /><div /></div> : groupsQuery.isError ? <ErrorState onRetry={() => groupsQuery.refetch()} message="Couldn’t load suggested groups. Index a folder or try again." /> : !reviewRows?.length ? <EmptyState icon={AudioLines} title="No groups to review" text={groupsQuery.data?.length ? 'All current suggestions have been passed. The files remain in the index below.' : 'Once a folder is indexed, likely song groupings will appear here for careful review.'} /> : <div className="group-list" id="drive-review-groups">{reviewRows.map(({ group, undo: notice }) => notice
        ? <div className="group-card inline-notice pass-undo-notice" role="status" key={group.key} data-testid={`notice-passed-group-${notice.key}`}><span>Passed “{notice.title}”.</span><button ref={groupPass.notices.at(-1)?.key === notice.key ? groupPass.undoButtonRef : undefined} type="button" className="text-link" disabled={groupPass.saving || introSaving} onClick={() => void groupPass.undo(notice.key, notice.title)} aria-label={`Undo passing ${notice.title}`} data-testid={`button-undo-pass-${notice.key}`}>Undo</button></div>
        : <DriveGroupCard key={group.key} group={group}
        selected={selectedReviewGroups.has(group.key)} onSelect={() => setSelectedReviewGroups((current) => { const next = new Set(current); if (next.has(group.key)) next.delete(group.key); else next.add(group.key); return next; })}
        expanded={expandedReviewGroups.has(group.key)} onToggle={() => setExpandedReviewGroups((current) => toggleReviewGroup(reviewGroupKeys, current, group.key))} pending={importGroup.isPending} actionsDisabled={bulkImporting || groupPass.saving || introSaving || refreshing} passing={groupPass.savingKey === group.key} onPass={() => void groupPass.pass(group.key, group.title)} onImport={() => doImport(group)} onPlay={reviewAudio.play} activeTrackId={reviewAudio.state.track?.id} playing={reviewAudio.state.playing} loading={reviewAudio.state.loading} />)}</div>}
    </section>
    <section className="drive-step-panel asset-browser">
      <div className="step-heading"><span className="step-number">03</span><div><span className="section-eyebrow">INDEXED ORIGINALS</span><h2>Browse files & link records</h2></div></div>
      <div className="asset-browser-tools"><div className="catalog-search"><Search size={15} /><input value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} placeholder="Search indexed files…" aria-label="Search indexed files" data-testid="input-search-drive-assets" /></div><div className="segmented"><button className={assetFilter === 'all' ? 'segment-active' : ''} onClick={() => setAssetFilter('all')} data-testid="button-filter-all-assets">All files</button><button className={assetFilter === 'unassigned' ? 'segment-active' : ''} onClick={() => setAssetFilter('unassigned')} data-testid="button-filter-unassigned">Unlinked</button></div></div>
      {assetsQuery.isLoading ? <div className="skeleton skeleton-table" /> : assetsQuery.isError ? <ErrorState onRetry={() => assetsQuery.refetch()} /> : !assetsQuery.data?.length ? <EmptyState icon={HardDrive} title="No indexed files yet" text="Files appear after a Drive folder has been indexed." /> : <div className="drive-asset-list">{assetsQuery.data.map((asset) => <div className="drive-asset-row" key={asset.id}><AssetRow asset={asset} />{!asset.assignedSongId && <div className="asset-assign"><label htmlFor={`assign-${asset.id}`}>LINK TO CATALOG</label><div className="select-wrap"><select id={`assign-${asset.id}`} value="" onChange={(e) => assignToSong(asset.id, e.target.value)} disabled={bulkImporting || assign.isPending || !songsQuery.data?.length} data-testid={`select-asset-song-${asset.id}`}><option value="">{songsQuery.data?.length ? 'Choose a song…' : 'No songs available'}</option>{songsQuery.data?.map((song) => <option key={song.id} value={song.id}>{song.title}</option>)}</select><ChevronDown size={13} /></div></div>}</div>)}</div>}
    </section>
  </Shell>;
}

function SettingsPage() {
  const { user, isLoaded } = useUser();
  const { accent, setAccent } = useAccentTheme();
  const health = useHealthCheck();
  const { signOut } = useClerk();
  const healthValue = health.data?.status || 'Unknown';
  const [accentSaveError, setAccentSaveError] = useState(false);
  const chooseAccent = (nextAccent: AccentId) => setAccentSaveError(!setAccent(nextAccent));
  return <Shell title="Settings" kicker="The studio infrastructure">
    <div className="settings-intro"><span className="intro-kicker">A SMALL ROOM, KEPT WELL</span><h2>Everything connected.<br /><em>Nothing complicated.</em></h2><p>Account and integration details for the person keeping the archive.</p></div>
    <div className="settings-grid">
      <section className="panel settings-panel"><SectionHeader eyebrow="YOUR ACCOUNT" title="Studio administrator" /><div className="account-card"><span className="account-avatar">{user?.firstName?.[0] ?? 'I'}{user?.lastName?.[0] ?? 'V'}</span><div><b data-testid="text-account-name">{isLoaded ? user?.fullName || 'Studio administrator' : 'Loading account…'}</b><span data-testid="text-account-email">{user?.primaryEmailAddress?.emailAddress || 'Account email'}</span></div><span className="account-verified"><Check size={12} /> VERIFIED</span></div><div className="settings-row"><span>Access level</span><b>Administrator</b></div><div className="settings-row"><span>Workspace</span><b>Infinite Vibes Collective</b></div><button className="btn btn-outline settings-signout" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-settings-sign-out"><LogOut size={14} /> Sign out of the studio</button></section>
      <section className="panel settings-panel"><SectionHeader eyebrow="CONNECTED SERVICES" title="Integration status" /><div className="integration-row"><span className="integration-icon"><HardDrive size={18} /></span><div><b>Google Drive</b><small>Folder search is available on demand · originals remain in Drive</small></div><span className="integration-state drive-on-demand">ON DEMAND</span></div><div className="integration-row"><span className="integration-icon health-icon"><Activity size={18} /></span><div><b>HQ service</b><small>{health.isLoading ? 'Checking availability…' : health.isError ? 'Could not confirm service status' : `Service status: ${healthValue}`}</small></div><button className={`service-state ${health.isError ? 'service-error' : ''}`} onClick={() => health.refetch()} data-testid="button-refresh-health">{health.isLoading ? <LoaderCircle size={13} className="spin" /> : <><i /> {health.isError ? 'Retry' : 'Available'}</>}</button></div><div className="integration-footnote"><ShieldCheck size={14} /><p>Drive actions in HQ read file metadata and create catalog links only. We do not reorganize your Drive.</p></div></section>
      <section className="panel settings-panel"><SectionHeader eyebrow="YOUR WORKSPACE" title="HQ accent color" /><p className="accent-description">Choose the highlight color used by shared buttons, links, and page details.</p><div className="accent-options" role="radiogroup" aria-label="HQ accent color">{ACCENT_OPTIONS.map((option, index) => <button key={option.id} type="button" role="radio" aria-checked={accent === option.id} tabIndex={accent === option.id ? 0 : -1} className={`accent-option ${accent === option.id ? 'accent-option-selected' : ''}`} onClick={() => chooseAccent(option.id)} onKeyDown={(event) => { if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1; const next = ACCENT_OPTIONS[(index + direction + ACCENT_OPTIONS.length) % ACCENT_OPTIONS.length]; chooseAccent(next.id); document.querySelector<HTMLButtonElement>(`[data-testid="button-accent-${next.id}"]`)?.focus(); } }} data-testid={`button-accent-${option.id}`}><span className="accent-swatch" style={{ backgroundColor: option.color }} aria-hidden="true">{accent === option.id && <Check size={15} />}</span><span>{option.name}</span></button>)}</div>{accentSaveError && <p className="accent-save-error" role="status">The color is active, but this browser could not save it for reloads.</p>}</section>
    </div>
    <div className="settings-foot">NO EXTRA LAYERS. NO SURPRISES. <span>IVC / HQ</span></div>
  </Shell>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ProtectedShellPage({ children }: { children: ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}

function Router() {
  return <>
    <ClerkCacheSync />
    <RoutedErrorBoundary><Switch>
      <Route path="/" component={HomeRedirect} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/dashboard"><ProtectedShellPage><DashboardPage /></ProtectedShellPage></Route>
      <Route path="/songs"><ProtectedShellPage><SongsPage /></ProtectedShellPage></Route>
      <Route path="/songs/:songId"><ProtectedShellPage><SongDetailPage /></ProtectedShellPage></Route>
      <Route path="/releases"><ProtectedShellPage><ReleasesPage /></ProtectedShellPage></Route>
      <Route path="/releases/:releaseId"><ProtectedShellPage><ReleaseDetailPage /></ProtectedShellPage></Route>
      <Route path="/website"><ProtectedShellPage><WebsitePage /></ProtectedShellPage></Route>
      <Route path="/creative-assets"><ProtectedShellPage><CreativeAssetsPage /></ProtectedShellPage></Route>
      <Route path="/drive"><ProtectedShellPage><DrivePage /></ProtectedShellPage></Route>
      <Route path="/settings"><ProtectedShellPage><SettingsPage /></ProtectedShellPage></Route>
      <Route component={NotFound} />
    </Switch></RoutedErrorBoundary>
  </>;
}

function ClerkRoutes() {
  const [, setLocation] = useLocation();
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={appearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to return to your studio archive' } }, signUp: { start: { title: 'Join the collective', subtitle: 'Create your studio archive account' } } }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}>
    <QueryClientProvider client={queryClient}><TooltipProvider><Router /><Toaster /></TooltipProvider></QueryClientProvider>
  </ClerkProvider>;
}

function App() {
  if (import.meta.env.MODE === 'test') {
    return <AccentTheme><WouterRouter base={basePath}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/sign-in/*?" component={() => <TestAuthPage mode="sign-in" />} />
        <Route path="/sign-up/*?" component={() => <TestAuthPage mode="sign-up" />} />
        <Route path="/dashboard" component={TestHQShell} />
        <Route path="/songs" component={TestHQShell} />
        <Route path="/releases" component={TestHQShell} />
        <Route path="/creative-assets" component={TestHQShell} />
        <Route path="/drive" component={TestHQShell} />
        <Route path="/settings" component={TestHQShell} />
        <Route path="/__test/hq-shell" component={TestHQShell} />
        <Route component={TestHQShell} />
      </Switch>
    </WouterRouter></AccentTheme>;
  }
  return <AccentTheme><WouterRouter base={basePath}><ClerkRoutes /></WouterRouter></AccentTheme>;
}

export default App;
