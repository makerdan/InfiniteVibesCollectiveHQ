export const YT = "https://music.youtube.com/channel/UCRFh8K-OwkN5c_tnD1VuewQ";
export const TT = "https://www.tiktok.com/@infinitevibescollective";
export function SocialIcons() {
  return (
    <nav className="social">
      <a href={YT} target="_blank" rel="noreferrer" aria-label="YouTube" data-testid="link-youtube">
        <svg viewBox="0 0 24 24"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z"/></svg>
      </a>
      <a href={TT} target="_blank" rel="noreferrer" aria-label="TikTok" data-testid="link-tiktok">
        <svg viewBox="0 0 24 24"><path d="M19.6 6.7a4.8 4.8 0 0 1-3.8-4.2V2h-3.4v13.4a2.9 2.9 0 1 1-2-2.7V9.2a6.3 6.3 0 1 0 5.4 6.2V8.6a8.2 8.2 0 0 0 4.8 1.5V6.7h-1z"/></svg>
      </a>
    </nav>
  );
}
