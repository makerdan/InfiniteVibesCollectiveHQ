import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, Show, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, AudioLines, Check, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Disc3, FileAudio2, FileImage, FileText, FileVideo2,
  Folder, FolderSearch, HardDrive, LayoutDashboard, Link2, LoaderCircle,
  LogOut, Music2, Pencil, Plus, Search, Settings2, ShieldCheck,
  X,
} from 'lucide-react';
import { Link, Redirect, Route, Switch, Router as WouterRouter, useLocation, useRoute } from 'wouter';
import {
  getFindDriveFoldersQueryKey, getGetAdminStatusQueryKey, getGetDashboardQueryKey, getGetSongQueryKey, getListDriveAssetsQueryKey,
  getListDriveGroupsQueryKey, getListSongsQueryKey, useAssignDriveAsset,
  useCreateSong, useFindDriveFolders, useGetAdminStatus, useGetDashboard, useGetSong, useHealthCheck,
  useImportDriveGroup, useIndexDriveFolder, useListDriveAssets, useListDriveGroups,
  useListSongs, useUpdateSong,
} from '@workspace/api-client-react';
import type { DriveAsset, DriveFolder, DriveGroup, Song, SongStatus } from '@workspace/api-client-react';
import NotFound from '@/pages/not-found';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import './index.css';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const SONG_STATUSES: SongStatus[] = ['idea', 'writing', 'demo', 'production', 'mixing', 'mastering', 'approved', 'released'];

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#9d583c',
    colorForeground: '#26363c',
    colorMutedForeground: '#68777a',
    colorDanger: '#a13e37',
    colorBackground: '#f8f5ed',
    colorInput: '#f8f5ed',
    colorInputForeground: '#26363c',
    colorNeutral: '#26363c',
    fontFamily: 'DM Sans',
    borderRadius: '12px',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#f8f5ed] rounded-2xl w-[440px] max-w-full overflow-hidden border border-[#d7d0c1]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#26363c] font-semibold',
    headerSubtitle: 'text-[#68777a]',
    socialButtonsBlockButtonText: 'text-[#26363c] font-medium',
    formFieldLabel: 'text-[#26363c] font-medium',
    footerActionLink: 'text-[#9d583c] font-semibold',
    footerActionText: 'text-[#68777a]',
    dividerText: 'text-[#68777a]',
    identityPreviewEditButton: 'text-[#9d583c]',
    formFieldSuccessText: 'text-[#397264]',
    alertText: 'text-[#26363c]',
    logoBox: 'mb-3',
    logoImage: 'max-h-9',
    socialButtonsBlockButton: 'border border-[#d7d0c1] bg-[#f5f1e7] rounded-xl hover:bg-[#eee8da]',
    formButtonPrimary: 'bg-[#9d583c] hover:bg-[#82452f] text-[#fffaf1] rounded-xl shadow-none',
    formFieldInput: 'border-[#d7d0c1] bg-[#f8f5ed] text-[#26363c] rounded-xl',
    footerAction: 'border-t border-[#e5dfd2]',
    dividerLine: 'bg-[#d7d0c1]',
    alert: 'bg-[#f1e6db] border border-[#d7d0c1]',
    otpCodeFieldInput: 'border-[#d7d0c1] bg-[#f8f5ed] text-[#26363c]',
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
  return <div className="auth-backdrop"><BrandStamp /><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div>;
}
function SignUpPage() {
  return <div className="auth-backdrop"><BrandStamp /><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div>;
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
          <div className="art-disc"><div className="disc-label"><span>IVC</span><small>VOL. 01<br />ARCHIVE</small></div></div>
          <div className="art-note art-note-one">SIDE A <span>◇</span></div>
          <div className="art-note art-note-two"><AudioLines size={18} /><span>IN THE MAKING</span></div>
          <span className="art-index">FIG. 001 — COLLECTIVE SOUND</span>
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
  { href: '/drive', label: 'Drive index', icon: HardDrive },
  { href: '/settings', label: 'Settings', icon: Settings2 },
];

function Shell({ children, title, kicker }: { children: ReactNode; title: string; kicker: string }) {
  const [location] = useLocation();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [mobileOpen, setMobileOpen] = useState(false);
  const initials = `${user?.firstName?.[0] ?? 'I'}${user?.lastName?.[0] ?? 'V'}`;
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <Link href="/dashboard" className="brand-lockup" data-testid="link-brand-home"><BrandMark /><span><b>Infinite Vibes</b><small>COLLECTIVE HQ</small></span></Link>
        <div className="side-label">THE WORKROOM</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = location === href || (href === '/songs' && location.startsWith('/songs/'));
            return <Link key={href} href={href} className={`nav-link ${active ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)} data-testid={`link-nav-${label.toLowerCase().replace(' ', '-')}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{active && <span className="nav-active-dot" />}</Link>;
          })}
        </nav>
        <div className="sidebar-lower">
          <div className="archive-prompt"><div className="prompt-mark"><AudioLines size={17} /></div><p>Keep the signal.<br /><em>Lose the clutter.</em></p><span>ONE ARCHIVE, ALL THE WAY THROUGH.</span></div>
          <button className="profile-row" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-sign-out">
            <span className="avatar">{initials}</span><span className="profile-copy"><b>{user?.fullName || user?.primaryEmailAddress?.emailAddress || 'Studio admin'}</b><small>Studio administrator</small></span><LogOut size={15} />
          </button>
        </div>
      </aside>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <div className="work-area">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen((v) => !v)}><span /><span /></button>
          <div className="breadcrumb"><span>HQ</span><span className="crumb-slash">/</span><b>{title}</b></div>
          <div className="topbar-right"><span className="system-state"><i /> PRIVATE ARCHIVE</span><span className="topbar-divider" /><span className="today-stamp">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></div>
        </header>
        <main className="page-content">
          <div className="page-heading"><div><p className="eyebrow">{kicker}</p><h1>{title}</h1></div><div className="heading-mark">IVC <span>·</span> 01</div></div>
          {children}
        </main>
        <footer className="shell-footer"><span>INFINITE VIBES COLLECTIVE</span><span>STUDIO ARCHIVE <b>·</b> 01</span></footer>
      </div>
    </div>
  );
}

function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><span /><span /><span /><span /></span>;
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
function Metric({ label, value, detail, icon: Icon, tone = '' }: { label: string; value: string | number; detail: string; icon: typeof Music2; tone?: string }) {
  return <article className={`metric ${tone}`}><div className="metric-top"><span>{label}</span><Icon size={16} strokeWidth={1.7} /></div><strong>{value}</strong><small>{detail}</small></article>;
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
  if (isLoading) return <Shell title="Overview" kicker="The collection, at a glance"><PageLoading /></Shell>;
  if (isError || !data) return <Shell title="Overview" kicker="The collection, at a glance"><ErrorState onRetry={() => refetch()} /></Shell>;
  const bytes = data.totalDriveBytes >= 1_000_000_000 ? `${(data.totalDriveBytes / 1_000_000_000).toFixed(1)} GB` : data.totalDriveBytes >= 1_000_000 ? `${(data.totalDriveBytes / 1_000_000).toFixed(1)} MB` : `${(data.totalDriveBytes / 1000).toFixed(0)} KB`;
  return (
    <Shell title="Overview" kicker="The collection, at a glance">
      <section className="dashboard-intro enter">
        <div><span className="intro-kicker"><span className="live-dot" /> YOUR STUDIO, IN ORDER</span><h2>A good place to<br /><em>find the thread.</em></h2><p>Everything in the archive, held in one clear view.</p></div>
        <div className="intro-art"><div className="intro-orbit orbit-one" /><div className="intro-orbit orbit-two" /><div className="intro-core"><AudioLines size={27} /></div><span className="intro-art-caption">COLLECTIVE<br />FREQUENCY</span></div>
      </section>
      <section className="metrics-grid enter-delay">
        <Metric label="SONGS IN CATALOG" value={data.totalSongs} detail={`${data.releasedSongs} released · ${data.inProgressSongs} in progress`} icon={Disc3} />
        <Metric label="INDEXED DRIVE FILES" value={data.indexedFiles} detail={`${bytes} held in the archive`} icon={Folder} tone="metric-sage" />
        <Metric label="NEED A SONG" value={data.unassignedFiles} detail="Unlinked files to review" icon={Link2} tone="metric-copper" />
      </section>
      <section className="dashboard-lower">
        <div className="panel recent-panel">
          <SectionHeader eyebrow="LATEST IN THE ARCHIVE" title="Recently indexed" trailing={<Link href="/drive" className="text-link" data-testid="link-open-drive">Open Drive index <ArrowRight size={14} /></Link>} />
          {data.recentAssets.length === 0 ? <EmptyState icon={FolderSearch} title="The archive is quiet" text="Indexed Drive assets will show here when a folder has been reviewed." action={<Link href="/drive" className="btn btn-outline" data-testid="link-index-drive">Set up Drive index <ArrowRight size={14} /></Link>} /> : <div className="asset-list">{data.recentAssets.slice(0, 6).map((asset) => <AssetRow key={asset.id} asset={asset} />)}</div>}
        </div>
        <div className="dashboard-side">
          <div className="panel workflow-panel"><div className="workflow-symbol"><AudioLines size={21} /></div><span className="section-eyebrow">THE KEEPING SYSTEM</span><h3>Files stay where<br /><em>they belong.</em></h3><p>Drive indexing is read-only. Importing builds a catalog record and links the original files without changing them.</p><Link href="/drive" className="text-link" data-testid="link-review-drive">Review your index <ArrowRight size={14} /></Link></div>
          <div className="tiny-note"><span className="tiny-line" /><p>GOOD WORK HAS A WAY<br />OF FINDING ITS WAY BACK.</p><span>IVC · EST. IN SOUND</span></div>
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
  const [error, setError] = useState('');
  const isPending = create.isPending || update.isPending;
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError('Give this song a title before saving.'); return; }
    const input = { title: title.trim(), status, notes: notes.trim() || undefined };
    if (initial) update.mutate({ songId: initial.id, data: input }, { onSuccess: onSaved, onError: () => setError('Could not save these changes. Please try again.') });
    else create.mutate({ data: input }, { onSuccess: onSaved, onError: () => setError('Could not create this song. Please try again.') });
  };
  return <div className="modal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="song-form-title"><div className="modal-top"><span className="modal-kicker">{initial ? 'EDIT CATALOG RECORD' : 'NEW CATALOG RECORD'}</span><button className="icon-button" onClick={onClose} aria-label="Close" data-testid="button-close-song-modal"><X size={17} /></button></div><h2 id="song-form-title">{initial ? 'Refine the record.' : 'Start with a title.'}</h2><p className="modal-description">Keep the details useful. The music is the important part.</p><form onSubmit={save}><label className="field-label" htmlFor="song-title">Song title</label><input id="song-title" className="text-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={240} placeholder="Untitled session" autoFocus data-testid="input-song-title" /><label className="field-label" htmlFor="song-status">Current stage</label><div className="select-wrap"><select id="song-status" className="text-input" value={status} onChange={(e) => setStatus(e.target.value as SongStatus)} data-testid="select-song-status">{SONG_STATUSES.map((s) => <option value={s} key={s}>{statusLabel(s)}</option>)}</select><ChevronDown size={15} /></div><label className="field-label" htmlFor="song-notes">Working notes <span>OPTIONAL</span></label><textarea id="song-notes" className="text-input textarea" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={10000} placeholder="A thought worth keeping…" data-testid="input-song-notes" />{error && <p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={onClose} data-testid="button-cancel-song">Cancel</button><button type="submit" className="btn btn-copper" disabled={isPending} data-testid="button-save-song">{isPending ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}{initial ? 'Save changes' : 'Create song'}</button></div></form></div></div>;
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
      <div className="detail-badge"><Disc3 size={26} /><span>{String(assets.length).padStart(2, '0')}</span><small>LINKED<br />FILES</small></div>
    </section>
    <div className="detail-columns">
      <section className="panel detail-assets"><SectionHeader eyebrow="ORIGINALS IN DRIVE" title="Linked assets" trailing={<span className="asset-count-badge">{assets.length} FILES</span>} />
        {assets.length ? <div className="asset-list">{assets.map((asset) => <AssetRow key={asset.id} asset={asset} />)}</div> : <EmptyState icon={Link2} title="No files linked yet" text="Linking happens from the Drive index. Your original files remain untouched." action={<Link href="/drive" className="btn btn-outline" data-testid="link-detail-drive">Go to Drive index <ArrowRight size={14} /></Link>} />}
      </section>
      <aside className="panel notes-panel"><span className="section-eyebrow">STUDIO NOTES</span><h3>A note to<br /><em>future you.</em></h3>{song.notes ? <p className="song-notes">{song.notes}</p> : <p className="muted-copy">Nothing written down yet. Add a note while the thought is still fresh.</p>}<div className="notes-footer"><Clock3 size={13} /> UPDATED {new Date(song.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}</div></aside>
    </div>
    {editing && <SongModal initial={song} onClose={() => setEditing(false)} onSaved={save} />}
  </Shell>;
}

function DrivePage() {
  const queryClient = useQueryClient();
  const [folderSearch, setFolderSearch] = useState('Tracks (All) - WAV Files');
  const [selectedFolder, setSelectedFolder] = useState<DriveFolder | null>(null);
  const [searchStarted, setSearchStarted] = useState(false);
  const [folderSearchKey, setFolderSearchKey] = useState('');
  const [confirmFolder, setConfirmFolder] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [assetFilter, setAssetFilter] = useState<'all' | 'unassigned'>('all');
  const [assetSearch, setAssetSearch] = useState('');
  const isAllowedFolderName = folderSearchKey.trim().toLowerCase() === 'tracks (all) - wav files';
  const foldersQuery = useFindDriveFolders({ name: folderSearchKey }, { query: { enabled: Boolean(folderSearchKey) && isAllowedFolderName, queryKey: getFindDriveFoldersQueryKey({ name: folderSearchKey }) } });
  const indexer = useIndexDriveFolder();
  const importGroup = useImportDriveGroup();
  const assetsQuery = useListDriveAssets({ search: assetSearch.trim() || undefined, unassigned: assetFilter === 'unassigned' ? true : undefined, limit: 500 });
  const groupsQuery = useListDriveGroups({ query: { enabled: true, queryKey: getListDriveGroupsQueryKey() } });
  const songsQuery = useListSongs({ limit: 200 });
  const assign = useAssignDriveAsset();
  const searchFolders = (event: FormEvent) => { event.preventDefault(); setSelectedFolder(null); setStatusMessage(''); setSearchStarted(true); setFolderSearchKey(folderSearch.trim()); };
  const startIndex = () => {
    if (!selectedFolder) return;
    indexer.mutate({ data: { folderId: selectedFolder.id } }, {
      onSuccess: (result) => {
        setConfirmFolder(false);
        setStatusMessage(`${result.indexedFiles} files indexed across ${result.foldersVisited} folders.`);
        queryClient.invalidateQueries({ queryKey: getListDriveAssetsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListDriveGroupsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      },
      onError: () => { setConfirmFolder(false); setStatusMessage('Indexing could not be completed. Your Drive files were not changed. Try again.'); },
    });
  };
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
    if (!songId) return;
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
    <div className="drive-intro"><div><span className="intro-kicker"><ShieldCheck size={13} /> DRIVE FILES ARE NEVER MODIFIED</span><h2>Find the right<br /><em>folder, not a shortcut.</em></h2><p>Index a named folder, review suggested song groups, then bring records into the catalog one at a time.</p></div><div className="drive-stamp"><FolderSearch size={24} /><span>SAFE<br />INDEXING</span></div></div>
    {statusMessage && <div className={`inline-notice ${statusMessage.startsWith('Could not') || statusMessage.startsWith('Indexing could') ? 'notice-warn' : ''}`} role="status" data-testid="status-drive-message"><CheckCircle2 size={16} /><span>{statusMessage}</span><button onClick={() => setStatusMessage('')} aria-label="Dismiss message"><X size={14} /></button></div>}
    <section className="drive-step-panel">
      <div className="step-heading"><span className="step-number">01</span><div><span className="section-eyebrow">CHOOSE A SOURCE</span><h2>Find the named folder</h2></div></div>
      <form className="folder-search-form" onSubmit={searchFolders}><div className="folder-search-input"><Search size={16} /><input value={folderSearch} onChange={(e) => setFolderSearch(e.target.value)} placeholder="Type an exact folder name…" aria-label="Drive folder name" data-testid="input-drive-folder-search" /></div><button type="submit" className="btn btn-copper" disabled={!folderSearch.trim()} data-testid="button-search-folders"><FolderSearch size={15} /> Find folder</button></form>
      {foldersQuery.isFetching && <div className="inline-loading"><span className="loading-dot" /> Looking for folders named “{folderSearchKey}”</div>}
      {searchStarted && !isAllowedFolderName && <div className="folder-empty">This stage only searches <b>Tracks (All) - WAV Files</b> inside the approved Infinite Vibes Collective archive.</div>}
      {searchStarted && isAllowedFolderName && !foldersQuery.isFetching && foldersQuery.isError && <ErrorState onRetry={() => foldersQuery.refetch()} message="Couldn’t search Drive folders. Check the integration and try again." />}
      {searchStarted && isAllowedFolderName && !foldersQuery.isFetching && !foldersQuery.isError && foldersQuery.data?.length === 0 && <div className="folder-empty">No <b>Tracks (All) - WAV Files</b> folder was found under <b>Infinite Vibes Collective / Tracks (All)</b> in this Drive account.</div>}
      {foldersQuery.data && foldersQuery.data.length > 0 && <div className="folder-results"><div className="result-label">{foldersQuery.data.length} MATCHING {foldersQuery.data.length === 1 ? 'FOLDER' : 'FOLDERS'}</div>{foldersQuery.data.map((folder) => <div className={`folder-result-wrap ${selectedFolder?.id === folder.id ? 'folder-selected' : ''}`} key={folder.id}><button className="folder-result-button" onClick={() => { setSelectedFolder(folder); setStatusMessage(''); }} data-testid={`button-select-folder-${folder.id}`}><span className="folder-icon"><Folder size={17} /></span><span className="folder-result-copy"><b>{folder.name}</b><small>Infinite Vibes Collective / Tracks (All){folder.modifiedTime ? ` · Changed ${new Date(folder.modifiedTime).toLocaleDateString()}` : ''}</small></span>{selectedFolder?.id === folder.id && <CheckCircle2 size={17} className="selected-check" />}</button><a href={folder.webViewLink} target="_blank" rel="noreferrer" className="folder-open" aria-label={`Open ${folder.name} in Drive`} data-testid={`link-folder-${folder.id}`}><ArrowRight size={14} /></a></div>)}</div>}
      {selectedFolder && <div className="selected-folder-summary"><div><span className="section-eyebrow">SELECTED SOURCE</span><strong><Folder size={16} /> {selectedFolder.name}</strong><small>Within Infinite Vibes Collective / Tracks (All). Indexing reads file metadata only and never moves, renames, or removes Drive files.</small></div><button className="btn btn-copper" onClick={() => setConfirmFolder(true)} disabled={indexer.isPending} data-testid="button-index-folder">{indexer.isPending ? <LoaderCircle className="spin" size={15} /> : <Activity size={15} />} Index this folder <ArrowRight size={14} /></button></div>}
    </section>
    <section className="drive-step-panel review-panel">
      <div className="step-heading"><span className="step-number">02</span><div><span className="section-eyebrow">REVIEW BEFORE IMPORT</span><h2>Suggested song groups</h2><p>Each import creates one app-side song record and links its files. Originals stay put.</p></div><span className="read-only-seal"><ShieldCheck size={13} /> READ ONLY</span></div>
      {groupsQuery.isLoading ? <div className="group-skeleton"><div /><div /></div> : groupsQuery.isError ? <ErrorState onRetry={() => groupsQuery.refetch()} message="Couldn’t load suggested groups. Index a folder or try again." /> : !groupsQuery.data?.length ? <EmptyState icon={AudioLines} title="No groups to review" text="Once a folder is indexed, likely song groupings will appear here for careful review." /> : <div className="group-list">{groupsQuery.data.map((group) => <DriveGroupCard key={group.key} group={group} pending={importGroup.isPending} onImport={() => doImport(group)} />)}</div>}
    </section>
    <section className="drive-step-panel asset-browser">
      <div className="step-heading"><span className="step-number">03</span><div><span className="section-eyebrow">INDEXED ORIGINALS</span><h2>Browse files & link records</h2></div></div>
      <div className="asset-browser-tools"><div className="catalog-search"><Search size={15} /><input value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} placeholder="Search indexed files…" aria-label="Search indexed files" data-testid="input-search-drive-assets" /></div><div className="segmented"><button className={assetFilter === 'all' ? 'segment-active' : ''} onClick={() => setAssetFilter('all')} data-testid="button-filter-all-assets">All files</button><button className={assetFilter === 'unassigned' ? 'segment-active' : ''} onClick={() => setAssetFilter('unassigned')} data-testid="button-filter-unassigned">Unlinked</button></div></div>
      {assetsQuery.isLoading ? <div className="skeleton skeleton-table" /> : assetsQuery.isError ? <ErrorState onRetry={() => assetsQuery.refetch()} /> : !assetsQuery.data?.length ? <EmptyState icon={HardDrive} title="No indexed files yet" text="Files appear after a Drive folder has been indexed." /> : <div className="drive-asset-list">{assetsQuery.data.map((asset) => <div className="drive-asset-row" key={asset.id}><AssetRow asset={asset} />{!asset.assignedSongId && <div className="asset-assign"><label htmlFor={`assign-${asset.id}`}>LINK TO CATALOG</label><div className="select-wrap"><select id={`assign-${asset.id}`} value="" onChange={(e) => assignToSong(asset.id, e.target.value)} disabled={assign.isPending || !songsQuery.data?.length} data-testid={`select-asset-song-${asset.id}`}><option value="">{songsQuery.data?.length ? 'Choose a song…' : 'No songs available'}</option>{songsQuery.data?.map((song) => <option key={song.id} value={song.id}>{song.title}</option>)}</select><ChevronDown size={13} /></div></div>}</div>)}</div>}
    </section>
      {confirmFolder && selectedFolder && <div className="modal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setConfirmFolder(false); }}><div className="modal-card confirm-card" role="dialog" aria-modal="true" aria-labelledby="index-confirm-title"><div className="modal-top"><span className="modal-kicker">SAFE INDEXING</span><button className="icon-button" onClick={() => setConfirmFolder(false)} aria-label="Close" data-testid="button-close-index-confirm"><X size={17} /></button></div><span className="confirm-icon"><ShieldCheck size={22} /></span><h2 id="index-confirm-title">Read, never rearrange.</h2><p className="modal-description">Index <b>Infinite Vibes Collective / Tracks (All) / {selectedFolder.name}</b> and its nested folders? This reads filenames and file details only. Your Drive originals will not be moved, renamed, or deleted.</p><div className="modal-actions"><button className="btn btn-quiet" onClick={() => setConfirmFolder(false)} data-testid="button-cancel-index">Not now</button><button className="btn btn-copper" onClick={startIndex} disabled={indexer.isPending} data-testid="button-confirm-index">{indexer.isPending ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} Index safely</button></div></div></div>}
  </Shell>;
}

function DriveGroupCard({ group, pending, onImport }: { group: DriveGroup; pending: boolean; onImport: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return <article className="group-card" data-testid={`card-drive-group-${group.key}`}><div className="group-card-main"><span className="group-wave"><AudioLines size={19} /></span><div className="group-copy"><span className="group-kicker">SUGGESTED SONG GROUP</span><h3>{group.title}</h3><div className="group-counts"><span>{group.fileCount} {group.fileCount === 1 ? 'file' : 'files'}</span>{group.audioCount > 0 && <span><AudioLines size={12} /> {group.audioCount} audio</span>}{group.videoCount > 0 && <span><FileVideo2 size={12} /> {group.videoCount} video</span>}{group.imageCount > 0 && <span><FileImage size={12} /> {group.imageCount} image</span>}{group.otherCount > 0 && <span>{group.otherCount} other</span>}</div></div><div className="group-actions"><button className="btn btn-quiet" onClick={() => setExpanded((v) => !v)} data-testid={`button-review-group-${group.key}`}>{expanded ? 'Hide files' : 'Review files'} <ChevronDown className={expanded ? 'rotate' : ''} size={14} /></button><button className="btn btn-copper" onClick={onImport} disabled={pending} data-testid={`button-import-group-${group.key}`}>{pending ? <LoaderCircle className="spin" size={14} /> : <Plus size={14} />} Import group</button></div></div>{expanded && <div className="group-files">{group.files.map((file) => <div className="group-file" key={file.id}><span className={`file-icon file-${file.kind}`}><FileText size={14} /></span><span>{file.name}</span><a href={file.webViewLink} target="_blank" rel="noreferrer" aria-label={`Open ${file.name}`}><ArrowRight size={13} /></a></div>)}</div>}</article>;
}

function SettingsPage() {
  const { user, isLoaded } = useUser();
  const health = useHealthCheck();
  const { signOut } = useClerk();
  const healthValue = health.data?.status || 'Unknown';
  return <Shell title="Settings" kicker="The studio infrastructure">
    <div className="settings-intro"><span className="intro-kicker">A SMALL ROOM, KEPT WELL</span><h2>Everything connected.<br /><em>Nothing complicated.</em></h2><p>Account and integration details for the person keeping the archive.</p></div>
    <div className="settings-grid">
      <section className="panel settings-panel"><SectionHeader eyebrow="YOUR ACCOUNT" title="Studio administrator" /><div className="account-card"><span className="account-avatar">{user?.firstName?.[0] ?? 'I'}{user?.lastName?.[0] ?? 'V'}</span><div><b data-testid="text-account-name">{isLoaded ? user?.fullName || 'Studio administrator' : 'Loading account…'}</b><span data-testid="text-account-email">{user?.primaryEmailAddress?.emailAddress || 'Account email'}</span></div><span className="account-verified"><Check size={12} /> VERIFIED</span></div><div className="settings-row"><span>Access level</span><b>Administrator</b></div><div className="settings-row"><span>Workspace</span><b>Infinite Vibes Collective</b></div><button className="btn btn-outline settings-signout" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-settings-sign-out"><LogOut size={14} /> Sign out of the studio</button></section>
      <section className="panel settings-panel"><SectionHeader eyebrow="CONNECTED SERVICES" title="Integration status" /><div className="integration-row"><span className="integration-icon"><HardDrive size={18} /></span><div><b>Google Drive</b><small>Folder search is available on demand · originals remain in Drive</small></div><span className="integration-state drive-on-demand">ON DEMAND</span></div><div className="integration-row"><span className="integration-icon health-icon"><Activity size={18} /></span><div><b>HQ service</b><small>{health.isLoading ? 'Checking availability…' : health.isError ? 'Could not confirm service status' : `Service status: ${healthValue}`}</small></div><button className={`service-state ${health.isError ? 'service-error' : ''}`} onClick={() => health.refetch()} data-testid="button-refresh-health">{health.isLoading ? <LoaderCircle size={13} className="spin" /> : <><i /> {health.isError ? 'Retry' : 'Available'}</>}</button></div><div className="integration-footnote"><ShieldCheck size={14} /><p>Drive actions in HQ read file metadata and create catalog links only. We do not reorganize your Drive.</p></div></section>
    </div>
    <div className="settings-foot">NO EXTRA LAYERS. NO SURPRISES. <span>IVC / HQ / 01</span></div>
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
  return <WouterRouter base={basePath}><ClerkRoutes /></WouterRouter>;
}

export default App;
