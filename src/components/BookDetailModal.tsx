import React, { useEffect, useState } from 'react';
import {
  X,
  BookOpen,
  Download,
  Bookmark,
  Check,
  Loader2,
  FileText,
  Globe,
  Calendar,
  Building2,
  Hash,
} from 'lucide-react';
import { ZlibBook, ZlibSession } from '../types';
import { fetchZlibBookBlob, fetchZlibBookDetail } from '../services/zlib';

interface BookDetailModalProps {
  book: ZlibBook | null;
  session: ZlibSession | null;
  isInShelf: boolean;
  onClose: () => void;
  onRead: (book: ZlibBook) => void;
  onToggleShelf: (book: ZlibBook) => void;
  onRequireAuth: () => void;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = ({
  book,
  session,
  isInShelf,
  onClose,
  onRead,
  onToggleShelf,
  onRequireAuth,
}) => {
  const [detail, setDetail] = useState<ZlibBook | null>(book);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(book);
    setDownloadError(null);
    if (!book || !book.id || !book.hash) return;

    let cancelled = false;
    setLoadingDetail(true);
    fetchZlibBookDetail(book.id, book.hash, session)
      .then((full) => {
        if (!cancelled) setDetail({ ...book, ...full });
      })
      .catch(() => {
        // Keep partial card metadata if detail fetch fails
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [book, session]);

  if (!book) return null;
  const active = detail || book;

  const handleDownload = async () => {
    if (!session?.userid || !session?.userkey) {
      onRequireAuth();
      return;
    }
    setDownloading(true);
    setDownloadError(null);
    try {
      const { blob, filename } = await fetchZlibBookBlob(active.id, active.hash, true, session);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setDownloadError(err instanceof Error ? err.message : '下载失败');
    } finally {
      setDownloading(false);
    }
  };

  const ext = (active.extension || '').toUpperCase();
  const canReadOnline = !ext || ['EPUB', 'PDF', 'TXT'].includes(ext);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
      />

      <div className="relative z-10 w-full max-w-2xl bg-[#181818] border border-white/10 rounded-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/60 hover:bg-[#E50914] text-white transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 flex flex-col sm:flex-row gap-6">
          {/* Book Cover */}
          <div className="w-36 sm:w-44 flex-shrink-0 mx-auto sm:mx-0">
            <div className="aspect-[2/3] rounded-xl overflow-hidden bg-[#262626] border border-white/10 shadow-xl relative">
              {active.cover ? (
                <img
                  src={active.cover}
                  alt={active.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-500 p-4 text-center text-xs">
                  {active.title}
                </div>
              )}
              {ext && (
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#E50914] text-white text-[10px] font-bold tracking-wider">
                  {ext}
                </span>
              )}
            </div>
          </div>

          {/* Metadata & Actions */}
          <div className="flex-1 min-w-0 flex flex-col justify-between">
            <div>
              <div className="flex items-center space-x-2 text-xs text-[#E50914] font-semibold uppercase tracking-wider mb-1">
                <span>Z-Library</span>
                {loadingDetail && <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" />}
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                {active.title}
              </h2>

              {active.author && (
                <p className="text-sm text-gray-300 mt-1.5 font-medium">{active.author}</p>
              )}

              {/* Badges Grid */}
              <div className="flex flex-wrap gap-2 mt-4 text-xs text-gray-300">
                {ext && (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
                    <FileText className="w-3.5 h-3.5 text-gray-400" />
                    <span>
                      {ext}
                      {active.filesizeString ? ` · ${active.filesizeString}` : ''}
                    </span>
                  </span>
                )}
                {active.year && active.year !== '0' && (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    <span>{active.year}</span>
                  </span>
                )}
                {active.language && (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
                    <Globe className="w-3.5 h-3.5 text-gray-400" />
                    <span>{active.language}</span>
                  </span>
                )}
                {active.pages ? (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
                    <span>{active.pages} 页</span>
                  </span>
                ) : null}
              </div>

              {(active.publisher || active.isbn) && (
                <div className="mt-3 space-y-1 text-xs text-gray-400">
                  {active.publisher && (
                    <div className="flex items-center space-x-1.5">
                      <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{active.publisher}</span>
                    </div>
                  )}
                  {active.isbn && (
                    <div className="flex items-center space-x-1.5">
                      <Hash className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>ISBN: {active.isbn}</span>
                    </div>
                  )}
                </div>
              )}

              {active.description && (
                <p className="mt-4 text-xs sm:text-sm text-gray-300 leading-relaxed line-clamp-5">
                  {active.description.replace(/<[^>]+>/g, '')}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="mt-6 space-y-3">
              {downloadError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  {downloadError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    if (!session?.userid || !session?.userkey) {
                      onRequireAuth();
                      return;
                    }
                    onRead(active);
                  }}
                  className="flex items-center space-x-2 px-5 py-2.5 rounded-lg bg-white hover:bg-gray-200 text-black font-bold text-sm transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{canReadOnline ? '在线阅读' : '打开 / 下载'}</span>
                </button>

                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="flex items-center space-x-2 px-4 py-2.5 rounded-lg bg-[#2a2a2a] hover:bg-[#3a3a3a] text-white font-semibold text-sm border border-white/10 transition-colors disabled:opacity-60"
                >
                  {downloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{downloading ? '下载中...' : '下载电子书'}</span>
                </button>

                <button
                  onClick={() => onToggleShelf(active)}
                  className={`flex items-center space-x-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
                    isInShelf
                      ? 'bg-[#E50914]/20 border-[#E50914]/50 text-white'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300'
                  }`}
                >
                  {isInShelf ? <Check className="w-4 h-4 text-[#E50914]" /> : <Bookmark className="w-4 h-4" />}
                  <span>{isInShelf ? '已在书架' : '加入书架'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
