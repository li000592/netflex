import React, { useEffect, useRef, useState } from 'react';
import ePub, { Book as EpubBook, Rendition, NavItem } from 'epubjs';
import {
  X,
  ChevronLeft,
  ChevronRight,
  List,
  Download,
  Loader2,
  AlertCircle,
  Minus,
  Plus,
  BookOpen,
} from 'lucide-react';
import { ZlibBook, ZlibSession } from '../types';
import { fetchZlibBookBlob, getBookProgress, saveBookProgress } from '../services/zlib';

interface BookReaderModalProps {
  book: ZlibBook | null;
  session: ZlibSession | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onProgressUpdated?: () => void;
}

type ReaderTheme = 'dark' | 'sepia' | 'light';

const THEME_STYLES: Record<ReaderTheme, { bg: string; fg: string; label: string; swatch: string }> = {
  dark: { bg: '#141414', fg: '#e5e5e5', label: '深色', swatch: 'bg-[#141414] border-white/30' },
  sepia: { bg: '#f5eedc', fg: '#3b2f23', label: '护眼', swatch: 'bg-[#f5eedc] border-amber-700/40' },
  light: { bg: '#ffffff', fg: '#1a1a1a', label: '浅色', swatch: 'bg-white border-gray-400' },
};

export const BookReaderModal: React.FC<BookReaderModalProps> = ({
  book,
  session,
  onClose,
  onRequireAuth,
  onProgressUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authNeeded, setAuthNeeded] = useState(false);

  const [fileExt, setFileExt] = useState<string>('');
  const [blobData, setBlobData] = useState<{ blob: Blob; filename: string } | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [txtContent, setTxtContent] = useState<string>('');

  const [theme, setTheme] = useState<ReaderTheme>('dark');
  const [fontSize, setFontSize] = useState<number>(17);
  const [tocOpen, setTocOpen] = useState(false);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [progressPct, setProgressPct] = useState<number>(0);

  const epubContainerRef = useRef<HTMLDivElement>(null);
  const epubBookRef = useRef<EpubBook | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const txtContainerRef = useRef<HTMLDivElement>(null);

  // Lock body scroll while reader is open
  useEffect(() => {
    if (!book) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [book]);

  // Load book file from Z-Library proxy
  useEffect(() => {
    if (!book) return;
    let cancelled = false;
    let objectUrl: string | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      setAuthNeeded(false);
      setPdfUrl(null);
      setTxtContent('');
      setToc([]);
      setBlobData(null);

      try {
        const { blob, filename, contentType } = await fetchZlibBookBlob(book.id, book.hash, false, session);
        if (cancelled) return;

        const extFromName = filename.split('.').pop()?.toLowerCase() || '';
        const ext = (book.extension || extFromName || '').toLowerCase();
        setFileExt(ext);
        setBlobData({ blob, filename });

        if (ext === 'pdf' || contentType.includes('pdf')) {
          objectUrl = URL.createObjectURL(blob);
          setPdfUrl(objectUrl);
          saveBookProgress({
            id: book.id,
            hash: book.hash,
            title: book.title,
            author: book.author,
            cover: book.cover,
            extension: 'pdf',
            percentage: getBookProgress(book.id)?.percentage || 5,
            updatedAt: Date.now(),
          });
          onProgressUpdated?.();
          setLoading(false);
        } else if (ext === 'txt' || contentType.includes('text/plain')) {
          const buf = await blob.arrayBuffer();
          let text = new TextDecoder('utf-8').decode(buf);
          // Fallback to gb18030 if UTF-8 decoding produced replacement characters
          if (text.includes('\uFFFD')) {
            try {
              text = new TextDecoder('gb18030').decode(buf);
            } catch {
              // keep utf-8
            }
          }
          if (!cancelled) {
            setTxtContent(text);
            setLoading(false);
          }
        } else if (ext === 'epub' || contentType.includes('epub')) {
          const arrayBuf = await blob.arrayBuffer();
          if (cancelled || !epubContainerRef.current) return;

          const epubBook = ePub(arrayBuf);
          epubBookRef.current = epubBook;

          const rendition = epubBook.renderTo(epubContainerRef.current, {
            width: '100%',
            height: '100%',
            spread: 'none',
            flow: 'paginated',
          });
          renditionRef.current = rendition;

          const saved = getBookProgress(book.id);
          await rendition.display(saved?.cfi || undefined);

          const nav = await epubBook.loaded.navigation;
          if (!cancelled && nav?.toc) {
            setToc(nav.toc);
          }

          // Generate locations in background for percentage calculation
          epubBook.ready.then(() => {
            try {
              return epubBook.locations.generate(1200);
            } catch {
              return null;
            }
          });

          rendition.on('relocated', (location: { start?: { cfi?: string; percentage?: number } }) => {
            const cfi = location?.start?.cfi;
            let pct = 0;
            if (cfi && epubBook.locations?.length()) {
              pct = Math.round(epubBook.locations.percentageFromCfi(cfi) * 100);
            } else if (typeof location?.start?.percentage === 'number') {
              pct = Math.round(location.start.percentage * 100);
            }
            setProgressPct(pct);
            saveBookProgress({
              id: book.id,
              hash: book.hash,
              title: book.title,
              author: book.author,
              cover: book.cover,
              extension: 'epub',
              cfi,
              percentage: pct,
              updatedAt: Date.now(),
            });
            onProgressUpdated?.();
          });

          if (!cancelled) setLoading(false);
        } else {
          // Unsupported inline format (mobi, azw3, fb2...)
          setLoading(false);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '加载书籍失败';
        setError(msg);
        if (msg.includes('sign in') || msg.includes('登录') || msg.includes('401')) {
          setAuthNeeded(true);
        }
        setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (epubBookRef.current) {
        try {
          epubBookRef.current.destroy();
        } catch {
          // ignore
        }
        epubBookRef.current = null;
        renditionRef.current = null;
      }
    };
  }, [book, session]);

  // Apply theme & font size to EPUB rendition
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    const t = THEME_STYLES[theme];
    rendition.themes.default({
      body: {
        background: `${t.bg} !important`,
        color: `${t.fg} !important`,
        'font-size': `${fontSize}px !important`,
        'line-height': '1.75 !important',
        padding: '16px 24px !important',
      },
      'p, div, span, li': {
        color: `${t.fg} !important`,
      },
      a: {
        color: theme === 'dark' ? '#f87171 !important' : '#dc2626 !important',
      },
    });
  }, [theme, fontSize, loading]);

  // Restore TXT scroll position
  useEffect(() => {
    if (!book || !txtContent || !txtContainerRef.current) return;
    const saved = getBookProgress(book.id);
    if (saved?.scrollRatio) {
      const el = txtContainerRef.current;
      el.scrollTop = saved.scrollRatio * (el.scrollHeight - el.clientHeight);
      setProgressPct(Math.round(saved.scrollRatio * 100));
    }
  }, [book, txtContent]);

  // Keyboard navigation for EPUB
  useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && renditionRef.current) {
        renditionRef.current.next();
      } else if (e.key === 'ArrowLeft' && renditionRef.current) {
        renditionRef.current.prev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book, onClose]);

  if (!book) return null;

  const handleDownload = () => {
    if (!blobData) return;
    const url = URL.createObjectURL(blobData.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = blobData.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleTxtScroll = () => {
    const el = txtContainerRef.current;
    if (!el || !book) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const ratio = maxScroll > 0 ? el.scrollTop / maxScroll : 0;
    const pct = Math.round(ratio * 100);
    setProgressPct(pct);
    saveBookProgress({
      id: book.id,
      hash: book.hash,
      title: book.title,
      author: book.author,
      cover: book.cover,
      extension: 'txt',
      scrollRatio: ratio,
      percentage: pct,
      updatedAt: Date.now(),
    });
  };

  const activeTheme = THEME_STYLES[theme];
  const isEpub = fileExt === 'epub' && !pdfUrl && !txtContent;
  const isUnsupported = !loading && !error && !pdfUrl && !txtContent && fileExt !== 'epub';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#141414] text-white select-none">
      {/* Top Reader Toolbar */}
      <div className="h-14 px-4 sm:px-6 bg-[#181818] border-b border-white/10 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center space-x-3 min-w-0">
          {isEpub && toc.length > 0 && (
            <button
              onClick={() => setTocOpen(!tocOpen)}
              className="p-2 rounded-lg hover:bg-white/10 text-gray-300 hover:text-white transition-colors"
              title="目录"
            >
              <List className="w-5 h-5" />
            </button>
          )}
          <BookOpen className="w-5 h-5 text-[#E50914] flex-shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">{book.title}</h3>
            <p className="text-[11px] text-gray-400 truncate">
              {book.author || 'Z-Library'} {progressPct > 0 ? `· ${progressPct}%` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* Font & Theme controls for EPUB / TXT */}
          {(isEpub || txtContent) && !loading && !error && (
            <>
              <div className="hidden sm:flex items-center space-x-1 bg-black/40 rounded-lg px-2 py-1 border border-white/10">
                <button
                  onClick={() => setFontSize((s) => Math.max(13, s - 1))}
                  className="p-1 text-gray-300 hover:text-white"
                  title="减小字号"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono w-8 text-center text-gray-300">{fontSize}</span>
                <button
                  onClick={() => setFontSize((s) => Math.min(26, s + 1))}
                  className="p-1 text-gray-300 hover:text-white"
                  title="增大字号"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center space-x-1.5">
                {(['dark', 'sepia', 'light'] as ReaderTheme[]).map((tKey) => (
                  <button
                    key={tKey}
                    onClick={() => setTheme(tKey)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${THEME_STYLES[tKey].swatch} ${
                      theme === tKey ? 'scale-110 ring-2 ring-[#E50914]' : 'opacity-70 hover:opacity-100'
                    }`}
                    title={THEME_STYLES[tKey].label}
                  />
                ))}
              </div>
            </>
          )}

          {blobData && (
            <button
              onClick={handleDownload}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
              title="下载电子书"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">下载</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-[#E50914] text-white transition-colors"
            aria-label="Close reader"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Reader Body */}
      <div className="relative flex-1 flex overflow-hidden" style={{ backgroundColor: activeTheme.bg }}>
        {/* EPUB TOC Drawer */}
        {tocOpen && toc.length > 0 && (
          <div className="w-72 max-w-[80vw] bg-[#1b1b1b] border-r border-white/10 overflow-y-auto z-20 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">目录 / Contents</h4>
            <div className="space-y-1">
              {toc.map((item, idx) => (
                <button
                  key={`${item.id || idx}-${item.href}`}
                  onClick={() => {
                    renditionRef.current?.display(item.href);
                    setTocOpen(false);
                  }}
                  className="w-full text-left text-sm text-gray-300 hover:text-white hover:bg-white/10 px-3 py-2 rounded-lg transition-colors truncate"
                >
                  {item.label?.trim() || `Chapter ${idx + 1}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#141414] space-y-4 px-4 text-center">
            <Loader2 className="w-10 h-10 animate-spin text-[#E50914]" />
            <div>
              <p className="text-base font-bold text-white">正在从 Z-Library 加载书籍...</p>
              <p className="text-xs text-gray-400 mt-1">{book.title}</p>
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {error && !loading && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#141414] px-6 text-center space-y-4">
            <AlertCircle className="w-12 h-12 text-[#E50914]" />
            <div className="max-w-md space-y-2">
              <h4 className="text-lg font-bold text-white">无法打开书籍</h4>
              <p className="text-sm text-gray-400">{error}</p>
            </div>
            <div className="flex items-center space-x-3">
              {authNeeded && (
                <button
                  onClick={() => {
                    onClose();
                    onRequireAuth();
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#E50914] hover:bg-[#b80710] text-white text-sm font-bold transition-colors"
                >
                  登录 Z-Library 账号
                </button>
              )}
              <button
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-colors"
              >
                返回
              </button>
            </div>
          </div>
        )}

        {/* Unsupported inline format fallback */}
        {isUnsupported && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#141414] px-6 text-center space-y-4">
            <BookOpen className="w-12 h-12 text-amber-400" />
            <div className="max-w-md space-y-2">
              <h4 className="text-lg font-bold text-white">
                暂不支持在线预览 .{fileExt.toUpperCase()} 格式
              </h4>
              <p className="text-sm text-gray-400">
                在线阅读器目前原生支持 EPUB、PDF 和 TXT。您可以直接下载原文件到本地阅读器（如 Kindle、Apple Books）。
              </p>
            </div>
            <button
              onClick={handleDownload}
              className="flex items-center space-x-2 px-6 py-3 rounded-lg bg-[#E50914] hover:bg-[#b80710] text-white text-sm font-bold transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>下载 {fileExt.toUpperCase()} 文件</span>
            </button>
          </div>
        )}

        {/* PDF Viewer */}
        {pdfUrl && (
          <iframe
            src={pdfUrl}
            title={book.title}
            className="w-full h-full border-0 bg-neutral-900"
          />
        )}

        {/* TXT Viewer */}
        {txtContent && (
          <div
            ref={txtContainerRef}
            onScroll={handleTxtScroll}
            className="w-full h-full overflow-y-auto px-5 sm:px-12 py-8 select-text"
            style={{ backgroundColor: activeTheme.bg, color: activeTheme.fg }}
          >
            <div
              className="max-w-3xl mx-auto whitespace-pre-wrap leading-relaxed font-serif"
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.85 }}
            >
              {txtContent}
            </div>
          </div>
        )}

        {/* EPUB Viewer */}
        <div
          className={`relative flex-1 h-full ${isEpub && !error ? 'block' : 'hidden'}`}
          style={{ backgroundColor: activeTheme.bg }}
        >
          <div ref={epubContainerRef} className="w-full h-full max-w-4xl mx-auto" />

          {/* Prev / Next Page Floating Controls */}
          {!loading && !error && (
            <>
              <button
                onClick={() => renditionRef.current?.prev()}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-sm transition-all"
                title="上一页 (←)"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={() => renditionRef.current?.next()}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/40 hover:bg-black/70 text-white backdrop-blur-sm transition-all"
                title="下一页 (→)"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
