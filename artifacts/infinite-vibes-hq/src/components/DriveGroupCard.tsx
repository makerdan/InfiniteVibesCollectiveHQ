import { ArrowRight, AudioLines, ChevronDown, FileAudio2, FileImage, FileText, FileVideo2, LoaderCircle, Pause, Play, Plus, SkipForward } from 'lucide-react';
import type { DriveAsset, DriveGroup } from '@workspace/api-client-react';

type Props = {
  group: DriveGroup; pending: boolean; onImport: () => void;
  onPlay: (file: DriveAsset) => void; activeTrackId?: string;
  playing: boolean; loading: boolean;
  expanded: boolean; onToggle: () => void;
  onPass: () => void;
  actionsDisabled?: boolean; passing?: boolean;
  selected: boolean; onSelect: () => void;
};
export function DriveGroupCard({ group, pending, onImport, onPlay, activeTrackId, playing, loading, expanded, onToggle, onPass, actionsDisabled = false, passing = false, selected, onSelect }: Props) {
  return <article className="group-card" data-testid={`card-drive-group-${group.key}`}>
    <div className="group-card-main">
      <input type="checkbox" className="drive-group-checkbox" checked={selected} onChange={onSelect} disabled={pending || actionsDisabled} aria-label={`Select ${group.title} for grouping`} data-testid={`checkbox-group-${group.key}`} />
      <span className="group-wave"><AudioLines size={19} /></span>
      <div className="group-copy"><span className="group-kicker">SUGGESTED SONG GROUP</span><h3>{group.title}</h3>
        <div className="group-counts">
          <span>{group.fileCount} {group.fileCount === 1 ? 'file' : 'files'}</span>
          {group.audioCount > 0 && <span><AudioLines size={12} /> {group.audioCount} audio</span>}
          {group.videoCount > 0 && <span><FileVideo2 size={12} /> {group.videoCount} video</span>}
          {group.imageCount > 0 && <span><FileImage size={12} /> {group.imageCount} image</span>}
          {group.otherCount > 0 && <span>{group.otherCount} other</span>}
        </div>
      </div>
      <div className="group-actions">
        <button type="button" className="btn btn-quiet" onClick={onPass} disabled={pending || actionsDisabled} aria-busy={passing} aria-label={`Pass on ${group.title}`} data-testid={`button-pass-group-${group.key}`}>{passing ? <LoaderCircle size={14} className="spin" /> : <SkipForward size={14} />}{passing ? 'Passing…' : 'Pass'}</button>
        <button type="button" className="btn btn-quiet" onClick={onToggle} aria-expanded={expanded} data-testid={`button-review-group-${group.key}`}>{expanded ? 'Hide files' : group.fileCount === 1 ? 'Review File' : 'Review files'} <ChevronDown className={expanded ? 'rotate' : ''} size={14} /></button>
        <button type="button" className="btn btn-copper" onClick={onImport} disabled={pending || actionsDisabled} data-testid={`button-import-group-${group.key}`}>{pending ? <LoaderCircle className="spin" size={14} /> : <Plus size={14} />} {group.fileCount === 1 ? 'Import File' : 'Import group'}</button>
      </div>
    </div>
    {expanded && <div className="group-files">{group.files.map((file) => {
      const isAudio = file.kind === 'audio' && file.mimeType.startsWith('audio/');
      const active = file.id === activeTrackId;
      const label = active && playing ? 'Pause' : 'Play';
      return <div className="group-file" key={file.id} data-testid={`review-file-${file.id}`}>
        <span className={`file-icon file-${file.kind}`}>{isAudio ? <FileAudio2 size={14} /> : <FileText size={14} />}</span>
        <span title={file.name}>{file.name}</span>
        <div className="review-file-actions">
          {isAudio && <button type="button" className="btn btn-outline review-file-play" onClick={() => onPlay(file)} aria-label={`${label} ${file.name}`} aria-pressed={active && playing} data-testid={`button-play-drive-${file.id}`}>
            {active && loading ? <LoaderCircle className="spin" size={14} /> : active && playing ? <Pause size={14} /> : <Play size={14} />} {label}
          </button>}
          {file.parentFolderUrl
            ? <a href={file.parentFolderUrl} target="_blank" rel="noreferrer" aria-label={`Open Drive folder and select ${file.name}`} title="Open containing Drive folder and select this file" data-testid={`link-review-folder-${file.id}`}><ArrowRight size={16} /></a>
            : <button type="button" className="icon-button" disabled aria-label={`Containing folder unavailable for ${file.name}; refresh the Drive index`} title="Refresh the Drive index to locate this file's folder"><ArrowRight size={16} /></button>}
        </div>
      </div>;
    })}</div>}
  </article>;
}
