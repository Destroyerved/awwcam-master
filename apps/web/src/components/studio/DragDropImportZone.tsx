import { useRef, useState, type ChangeEvent, type DragEvent, type FC } from 'react';
import { importImageFiles, type ImportPhotosResult } from '../../utils/photoImporter';

export interface DragDropImportZoneProps {
  activeAlbumId?: string | null;
  filmProfileId?: string;
  onImported?: (result: ImportPhotosResult) => void;
  className?: string;
}

export const DragDropImportZone: FC<DragDropImportZoneProps> = ({
  activeAlbumId,
  filmProfileId,
  onImported,
  className = '',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [rejectedMsg, setRejectedMsg] = useState<string | null>(null);

  const handleFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsImporting(true);
    setStatusMsg(null);
    setRejectedMsg(null);

    try {
      const res = await importImageFiles(files, {
        albumId: activeAlbumId || undefined,
        filmProfileId,
      });

      if (res.imported.length > 0) {
        setStatusMsg(`Imported ${res.imported.length} photo(s) into Darkroom.`);
      }
      if (res.rejected.length > 0) {
        setRejectedMsg(res.rejected.map((r) => `${r.filename}: ${r.reason}`).join(' | '));
      }
      onImported?.(res);
    } finally {
      setIsImporting(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer?.files?.length) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      void handleFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <div
      data-testid="studio-drop-zone"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`p-3 border border-dashed transition-colors text-center space-y-2 ${
        isDragOver
          ? 'border-[#E8492A] bg-[#E8492A]/10'
          : 'border-white/15 bg-black/40 hover:border-white/30'
      } ${className}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.dng,.cr2,.cr3,.nef,.arw,.raf"
        multiple
        className="hidden"
        onChange={handleFileChange}
        data-testid="studio-import-file-input"
      />

      <p className="font-mono text-[9.5px] uppercase tracking-wider text-gray-300 font-bold">
        {isImporting ? 'IMPORTING FILES…' : 'DROP PHOTOS OR CLICK TO IMPORT'}
      </p>
      <p className="font-mono text-[8px] text-gray-500 leading-snug">
        JPEG, PNG, WebP supported. Camera RAW (.CR2/.NEF/.ARW/.DNG) shows honest conversion guidance.
      </p>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isImporting}
        data-testid="studio-import-browse-btn"
        className="px-3 py-1 bg-white/10 hover:bg-white/20 border border-white/15 font-mono text-[9px] uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
      >
        BROWSE LIBRARY
      </button>

      {statusMsg && (
        <p data-testid="studio-import-success" className="font-mono text-[9px] text-emerald-300">
          {statusMsg}
        </p>
      )}
      {rejectedMsg && (
        <p
          data-testid="studio-import-warning"
          className="font-mono text-[8.5px] text-amber-300 leading-relaxed text-left bg-amber-950/30 border border-amber-700/40 p-2"
        >
          {rejectedMsg}
        </p>
      )}
    </div>
  );
};
