import { useListCreativeAssets, getListCreativeAssetsQueryKey } from '@workspace/api-client-react';
import type { CreativeAsset } from '@workspace/api-client-react';
import { ArrowLeft, ArrowRight, Archive, Check, CircleHelp, ExternalLink, FileImage, Link2, LoaderCircle, Music2, Disc3 } from 'lucide-react';
import './cover-art-review.css';

type ArtworkType = 'song_artwork' | 'album_artwork';

export interface CoverArtReviewQueueProps {
  onBack: () => void;
  onEdit: (asset: CreativeAsset, suggestedType: ArtworkType) => void;
  onArchive: (asset: CreativeAsset) => void;
  archivePending: boolean;
}

const queueParams = { type: 'cover_art_candidate', status: 'working', limit: 500 } as const;

function statusName(status: string) {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function CoverArtReviewQueue({
  onBack,
  onEdit,
  onArchive,
  archivePending,
}: CoverArtReviewQueueProps) {
  const { data, isLoading, isError, refetch } = useListCreativeAssets(queueParams, {
    query: { queryKey: getListCreativeAssetsQueryKey(queueParams) },
  });
  const assets = data ?? [];

  return (
    <section className="cover-review" aria-labelledby="cover-review-title" data-testid="cover-review-queue">
      <div className="cover-review-heading">
        <button type="button" className="cover-review-back" onClick={onBack} data-testid="button-cover-review-back">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to creative assets
        </button>
        <div className="cover-review-title-row">
          <div>
            <span className="cover-review-kicker"><span /> ARTWORK INBOX</span>
            <h2 id="cover-review-title">Cover art to review</h2>
            <p className="cover-review-intro">Choose where a candidate belongs, or archive it. Originals stay in Drive.</p>
          </div>
          <div className="cover-review-count" aria-live="polite" data-testid="text-cover-review-remaining">
            <strong>{isLoading || isError ? '—' : assets.length}</strong>
            <span>REMAINING</span>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="cover-review-skeleton" aria-label="Loading cover art candidates" data-testid="cover-review-loading">
          {[0, 1, 2, 3].map((item) => <div className="cover-review-skeleton-row" key={item}><i /><span /><b /></div>)}
        </div>
      ) : isError ? (
        <div className="cover-review-state cover-review-error" role="alert" data-testid="cover-review-error">
          <span className="cover-review-state-icon"><CircleHelp size={19} /></span>
          <h3>The queue could not load</h3>
          <p>Your archive is unchanged. Try again when the connection is ready.</p>
          <button type="button" className="cover-review-button cover-review-secondary" onClick={() => refetch()} data-testid="button-cover-review-retry">
            Try again <ArrowRight size={14} />
          </button>
        </div>
      ) : assets.length === 0 ? (
        <div className="cover-review-state cover-review-empty" data-testid="cover-review-empty">
          <span className="cover-review-state-icon"><Check size={19} /></span>
          <h3>Nothing waiting for a decision</h3>
          <p>Working cover art candidates will appear here. They remain in the queue until classified or archived.</p>
        </div>
      ) : (
        <div className="cover-review-list" role="list" aria-label="Working cover art candidates" data-testid="cover-review-list">
          {assets.map((asset, index) => (
            <article className="cover-review-record" role="listitem" key={asset.id} data-testid={`row-cover-candidate-${asset.id}`}>
              <div className="cover-review-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</div>
              <div className="cover-review-record-main">
                <div className="cover-review-record-title">
                  <FileImage size={16} aria-hidden="true" />
                  <h3 data-testid={`text-cover-title-${asset.id}`}>{asset.title}</h3>
                  <span className="cover-review-status" data-testid={`status-cover-${asset.id}`}><i />{statusName(asset.status)}</span>
                </div>
                <div className="cover-review-links">
                  {asset.songId && asset.songTitle ? (
                    <span className="cover-review-association" data-testid={`link-song-${asset.id}`}>
                      <Music2 size={13} aria-hidden="true" /><span>Song</span><b>{asset.songTitle}</b>
                    </span>
                  ) : null}
                  {asset.releaseId && asset.releaseTitle ? (
                    <span className="cover-review-association" data-testid={`link-release-${asset.id}`}>
                      <Disc3 size={13} aria-hidden="true" /><span>Release</span><b>{asset.releaseTitle}</b>
                    </span>
                  ) : null}
                  {!asset.songId && !asset.releaseId && (
                    <span className="cover-review-unlinked" data-testid={`text-unlinked-${asset.id}`}><Link2 size={13} aria-hidden="true" /> Not linked to a song or release</span>
                  )}
                </div>
              </div>
              <div className="cover-review-actions">
                <a className="cover-review-drive" href={asset.driveUrl} target="_blank" rel="noreferrer" aria-label={`Open original Drive file for ${asset.title} in a new tab`} data-testid={`link-drive-cover-${asset.id}`}>
                  Open in Drive <ExternalLink size={13} aria-hidden="true" />
                </a>
                <div className="cover-review-classify" role="group" aria-label={`Classify ${asset.title}`}>
                  <button type="button" className="cover-review-button cover-review-song" onClick={() => onEdit(asset, 'song_artwork')} disabled={archivePending} data-testid={`button-classify-song-${asset.id}`}>
                    <Music2 size={14} aria-hidden="true" /> Song artwork
                  </button>
                  <button type="button" className="cover-review-button cover-review-album" onClick={() => onEdit(asset, 'album_artwork')} disabled={archivePending} data-testid={`button-classify-album-${asset.id}`}>
                    <Disc3 size={14} aria-hidden="true" /> Album artwork
                  </button>
                </div>
                <button type="button" className="cover-review-archive" onClick={() => onArchive(asset)} disabled={archivePending} aria-label={`Archive ${asset.title}`} data-testid={`button-archive-cover-${asset.id}`}>
                  {archivePending ? <LoaderCircle size={14} className="cover-review-spin" aria-hidden="true" /> : <Archive size={14} aria-hidden="true" />}
                  Archive
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {archivePending && (
        <p className="cover-review-pending" role="status" aria-live="polite" data-testid="cover-review-archive-pending">
          <LoaderCircle size={14} className="cover-review-spin" aria-hidden="true" /> Archiving candidate…
        </p>
      )}
    </section>
  );
}
