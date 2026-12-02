import React, { useEffect, useState, useCallback } from 'react';
import {
  BookOpen,
  Search,
  Loader2,
  LogIn,
  LogOut,
  Bookmark,
  Clock,
  Sparkles,
  KeyRound,
  Globe,
  X,
  AlertCircle,
} from 'lucide-react';
import { BookReadingProgress, ZlibBook, ZlibSession } from '../types';
import {
  fetchZlibPopular,
  getAllReadingProgress,
  getBookshelf,
  getZlibSession,
  loginZlib,
  saveZlibSession,
  searchZlibBooks,
  toggleBookshelf,
  verifyZlibCookie,
} from '../services/zlib';
import { BookDetailModal } from './BookDetailModal';
import { BookReaderModal } from './BookReaderModal';

const FORMAT_FILTERS = [
  { id: '', label: '全部格式' },
  { id: 'epub', label: 'EPUB' },
  { id: 'pdf', label: 'PDF' },
  { id: 'txt', label: 'TXT' },
  { id: 'mobi', label: 'MOBI' },
];

const LANG_FILTERS = [
  { id: '', label: '全部语言' },
  { id: 'chinese', label: '中文' },
  { id: 'english', label: 'English' },
];

export const BooksPage: React.FC = () => {
  const [session, setSession] = useState<ZlibSession | null>(() => getZlibSession());
  const [popularBooks, setPopularBooks] = useState<ZlibBook[]>([]);
  const [searchResults, setSearchResults] = useState<ZlibBook[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loadingPopular, setLoadingPopular] = useState(true);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [shelf, setShelf] = useState<ZlibBook[]>(() => getBookshelf());
  const [readingProgress, setReadingProgress] = useState<BookReadingProgress[]>(() =>
    getAllReadingProgress()
  );

  const [selectedBook, setSelectedBook] = useState<ZlibBook | null>(null);
  const [readingBook, setReadingBook] = useState<ZlibBook | null>(null);

  // Z-Library Auth Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'password' | 'cookie'>('password');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [domainInput, setDomainInput] = useState(session?.domain || 'https://zh.z-lib.gd');
  const [useridInput, setUseridInput] = useState(session?.userid || '');
  const [userkeyInput, setUserkeyInput] = useState(session?.userkey || '');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadPopular = useCallback(async (activeSession: ZlibSession | null) => {
    setLoadingPopular(true);
    setErrorMsg(null);
    try {
      const res = await fetchZlibPopular(activeSession);
      setPopularBooks(res.books);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '加载 Z-Library 书单失败');
    } finally {
      setLoadingPopular(false);
    }
  }, []);

  useEffect(() => {
    loadPopular(session);
  }, [loadPopular, session]);

  const executeSearch = useCallback(
    async (q: string, targetPage = 1, ext = formatFilter, lang = langFilter, append = false) => {
      const trimmed = q.trim();
      if (!trimmed) {
        setActiveSearchQuery('');
        setSearchResults([]);
        return;
      }
      setLoadingSearch(true);
      setErrorMsg(null);
      setActiveSearchQuery(trimmed);
      try {
        const res = await searchZlibBooks(
          trimmed,
          {
            page: targetPage,
            limit: 24,
            extensions: ext || undefined,
            languages: lang || undefined,
          },
          session
        );
        setSearchResults((prev) => (append ? [...prev, ...res.books] : res.books));
        setPage(res.pagination?.current || targetPage);
        setTotalPages(res.pagination?.total_pages || 1);
      } catch (err: unknown) {
        const e = err as Error & { authRequired?: boolean };
        setErrorMsg(e.message || '搜索失败');
        if (e.authRequired) {
          setAuthModalOpen(true);
        }
      } finally {
        setLoadingSearch(false);
      }
    },
    [formatFilter, langFilter, session]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn && searchQuery.trim()) {
      setAuthError(null);
      setAuthModalOpen(true);
      return;
    }
    executeSearch(searchQuery, 1, formatFilter, langFilter, false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (authMode === 'password') {
        const nextSession = await loginZlib(emailInput, passwordInput, domainInput);
        setSession(nextSession);
        setAuthModalOpen(false);
        setPasswordInput('');
      } else {
        if (!useridInput.trim() || !userkeyInput.trim()) {
          throw new Error('请填写 remix_userid 和 remix_userkey');
        }
        const nextSession = await verifyZlibCookie(useridInput, userkeyInput, domainInput);
        setSession(nextSession);
        setAuthModalOpen(false);
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogoutZlib = () => {
    saveZlibSession(null);
    setSession(null);
  };

  const handleToggleShelf = (book: ZlibBook) => {
    const { list } = toggleBookshelf(book);
    setShelf(list);
  };

  const refreshProgress = () => {
    setReadingProgress(getAllReadingProgress());
  };

  const displayedBooks = activeSearchQuery ? searchResults : popularBooks;
  const isLoggedIn = Boolean(session?.userid && session?.userkey);

  return (
    <div className="min-h-screen bg-[#141414] pt-24 pb-20 px-4 sm:px-8 lg:px-12 max-w-[1920px] mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center space-x-2.5">
            <BookOpen className="w-7 h-7 text-[#E50914]" />
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              NETFLEX 读书
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E50914]/20 text-[#ff6b6b] border border-[#E50914]/40">
              Z-Library 书源
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-400 mt-1.5">
            支持 EPUB / PDF / TXT 在线阅读与原文件下载 · 镜像源：{session?.domain || 'https://zh.z-lib.gd'}
          </p>
        </div>

        {/* Z-Library Account Status */}
        <div className="flex items-center space-x-3">
          {isLoggedIn ? (
            <div className="flex items-center space-x-3 bg-[#1f1f1f] border border-white/10 rounded-xl px-4 py-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400" />
              <div className="text-xs">
                <p className="text-white font-semibold">
                  {session?.name || session?.email || `ID: ${session?.userid}`}
                </p>
                <p className="text-gray-400 text-[11px]">Z-Library 已连接</p>
              </div>
              <button
                onClick={handleLogoutZlib}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                title="断开 Z-Library 账号"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white text-xs sm:text-sm font-bold transition-colors shadow-lg shadow-[#E50914]/20"
            >
              <LogIn className="w-4 h-4" />
              <span>连接 Z-Library 账号（解锁搜索与阅读）</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <form onSubmit={handleSearchSubmit} className="mb-8 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书名、作者、ISBN（例如：三体、人类简史、Python）..."
              className="w-full pl-12 pr-10 py-3.5 rounded-xl bg-[#1f1f1f] border border-white/10 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-[#E50914] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveSearchQuery('');
                  setSearchResults([]);
                  setErrorMsg(null);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loadingSearch}
            className="px-6 py-3.5 rounded-xl bg-white hover:bg-gray-200 text-black font-bold text-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-60"
          >
            {loadingSearch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>搜索书籍</span>
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-1.5 mr-3">
            {FORMAT_FILTERS.map((f) => (
              <button
                key={f.id || 'all-fmt'}
                type="button"
                onClick={() => {
                  setFormatFilter(f.id);
                  if (activeSearchQuery) executeSearch(activeSearchQuery, 1, f.id, langFilter, false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  formatFilter === f.id
                    ? 'bg-[#E50914] text-white'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-1.5">
            {LANG_FILTERS.map((l) => (
              <button
                key={l.id || 'all-lang'}
                type="button"
                onClick={() => {
                  setLangFilter(l.id);
                  if (activeSearchQuery) executeSearch(activeSearchQuery, 1, formatFilter, l.id, false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  langFilter === l.id
                    ? 'bg-white text-black font-bold'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Error Notice */}
      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3 text-sm text-red-300">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {!isLoggedIn && (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-bold flex-shrink-0"
            >
              立即登录
            </button>
          )}
        </div>
      )}

      {/* Continue Reading Row (only when not searching) */}
      {!activeSearchQuery && readingProgress.length > 0 && (
        <section className="mb-10">
          <div className="flex items-center space-x-2 mb-4">
            <Clock className="w-5 h-5 text-[#E50914]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">继续阅读</h2>
          </div>
          <div className="flex space-x-4 overflow-x-auto pb-3 scrollbar-hide">
            {readingProgress.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  if (!isLoggedIn) {
                    setAuthModalOpen(true);
                    return;
                  }
                  setReadingBook({
                    id: item.id,
                    hash: item.hash,
                    title: item.title,
                    author: item.author,
                    cover: item.cover,
                    extension: item.extension,
                  });
                }}
                className="w-32 sm:w-36 flex-shrink-0 cursor-pointer group"
              >
                <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#222] border border-white/10 group-hover:border-white/40 transition-all">
                  {item.cover ? (
                    <img
                      src={item.cover}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2 text-xs text-gray-400 text-center">
                      {item.title}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60">
                    <div
                      className="h-full bg-[#E50914]"
                      style={{ width: `${Math.max(5, item.percentage || 0)}%` }}
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs font-semibold text-white truncate">{item.title}</p>
                <p className="text-[11px] text-gray-400">
                  {item.percentage ? `已读 ${item.percentage}%` : '点击继续'}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* My Bookshelf Row (only when not searching) */}
      {!activeSearchQuery && shelf.length > 0 && (
        <section className="mb-10">
          <div className="flex items-center space-x-2 mb-4">
            <Bookmark className="w-5 h-5 text-[#E50914]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">我的书架 ({shelf.length})</h2>
          </div>
          <div className="flex space-x-4 overflow-x-auto pb-3 scrollbar-hide">
            {shelf.map((book) => (
              <div
                key={book.id}
                onClick={() => setSelectedBook(book)}
                className="w-32 sm:w-36 flex-shrink-0 cursor-pointer group"
              >
                <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#222] border border-white/10 group-hover:border-white/40 transition-all">
                  {book.cover ? (
                    <img
                      src={book.cover}
                      alt={book.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-2 text-xs text-gray-400 text-center">
                      {book.title}
                    </div>
                  )}
                  {book.extension && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white uppercase">
                      {book.extension}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs font-semibold text-white truncate">{book.title}</p>
                <p className="text-[11px] text-gray-400 truncate">{book.author || '未知作者'}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Book Grid: Search Results or Popular */}
      <section>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-5 h-5 text-[#E50914]" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              {activeSearchQuery ? `“${activeSearchQuery}” 的搜索结果` : 'Z-Library 热门榜单'}
            </h2>
          </div>
          {activeSearchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setActiveSearchQuery('');
                setSearchResults([]);
              }}
              className="text-xs text-gray-400 hover:text-white underline"
            >
              返回热门榜单
            </button>
          )}
        </div>

        {(loadingPopular && !activeSearchQuery) || (loadingSearch && searchResults.length === 0) ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#E50914]" />
            <p className="text-sm text-gray-400">正在连接 Z-Library 书库...</p>
          </div>
        ) : displayedBooks.length === 0 ? (
          <div className="py-20 text-center text-gray-400 text-sm">
            {activeSearchQuery ? '未找到相关书籍，请尝试更换关键词或格式筛选' : '暂无书籍数据'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
              {displayedBooks.map((book) => (
                <div
                  key={`${book.id}-${book.hash}`}
                  onClick={() => setSelectedBook(book)}
                  className="group cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#1e1e1e] border border-white/10 group-hover:border-white/40 group-hover:scale-[1.02] transition-all duration-200 shadow-lg">
                    {book.cover ? (
                      <img
                        src={book.cover}
                        alt={book.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-3 text-center text-xs text-gray-400">
                        {book.title}
                      </div>
                    )}

                    {/* Top badges */}
                    <div className="absolute top-2 left-2 flex items-center space-x-1">
                      {book.extension && (
                        <span className="px-1.5 py-0.5 rounded bg-[#E50914] text-white text-[10px] font-bold uppercase shadow">
                          {book.extension}
                        </span>
                      )}
                      {book.filesizeString && (
                        <span className="px-1.5 py-0.5 rounded bg-black/75 text-gray-200 text-[10px] backdrop-blur-sm">
                          {book.filesizeString}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-2.5 text-sm font-semibold text-white line-clamp-2 group-hover:text-[#ff6b6b] transition-colors">
                    {book.title}
                  </h3>
                  <p className="text-xs text-gray-400 truncate mt-0.5">
                    {book.author || '未知作者'}
                    {book.year && book.year !== '0' ? ` · ${book.year}` : ''}
                  </p>
                </div>
              ))}
            </div>

            {activeSearchQuery && page < totalPages && (
              <div className="mt-8 flex justify-center">
                <button
                  onClick={() => executeSearch(activeSearchQuery, page + 1, formatFilter, langFilter, true)}
                  disabled={loadingSearch}
                  className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors flex items-center space-x-2"
                >
                  {loadingSearch && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>加载更多 ({page}/{totalPages})</span>
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Book Detail Modal */}
      <BookDetailModal
        book={selectedBook}
        session={session}
        isInShelf={Boolean(selectedBook && shelf.some((b) => b.id === selectedBook.id))}
        onClose={() => setSelectedBook(null)}
        onRead={(b) => {
          setSelectedBook(null);
          setReadingBook(b);
        }}
        onToggleShelf={handleToggleShelf}
        onRequireAuth={() => setAuthModalOpen(true)}
      />

      {/* Online Reader Modal */}
      <BookReaderModal
        book={readingBook}
        session={session}
        onClose={() => setReadingBook(null)}
        onRequireAuth={() => setAuthModalOpen(true)}
        onProgressUpdated={refreshProgress}
      />

      {/* Z-Library Login / Mirror Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setAuthModalOpen(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />
          <div className="relative z-10 w-full max-w-md bg-[#181818] border border-white/10 rounded-2xl p-6 shadow-2xl">
            <button
              onClick={() => setAuthModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-2.5 mb-5">
              <KeyRound className="w-6 h-6 text-[#E50914]" />
              <div>
                <h3 className="text-lg font-bold text-white">连接 Z-Library 账号</h3>
                <p className="text-xs text-gray-400">凭证仅保存在本地浏览器，用于检索与下载书籍</p>
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="flex bg-black/40 p-1 rounded-xl border border-white/10 mb-4">
              <button
                type="button"
                onClick={() => setAuthMode('password')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  authMode === 'password' ? 'bg-[#E50914] text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                邮箱密码登录
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('cookie')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  authMode === 'cookie' ? 'bg-[#E50914] text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                Cookie (userid / key)
              </button>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs text-gray-400 mb-1 flex items-center space-x-1">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Z-Library 镜像域名</span>
                </label>
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="https://zh.z-lib.gd"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#222] border border-white/10 text-white text-sm focus:outline-none focus:border-[#E50914]"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {['https://zh.z-lib.gd', 'https://z-lib.gd', 'https://z-library.ec'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDomainInput(preset)}
                      className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                        domainInput === preset
                          ? 'bg-[#E50914]/20 border-[#E50914]/60 text-white'
                          : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                      }`}
                    >
                      {preset.replace('https://', '')}
                    </button>
                  ))}
                </div>
              </div>

              {authMode === 'password' ? (
                <>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Z-Library 邮箱</label>
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="your@email.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#222] border border-white/10 text-white text-sm focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">密码</label>
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#222] border border-white/10 text-white text-sm focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">remix_userid</label>
                    <input
                      type="text"
                      required
                      value={useridInput}
                      onChange={(e) => setUseridInput(e.target.value)}
                      placeholder="例如：12345678"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#222] border border-white/10 text-white text-sm focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">remix_userkey</label>
                    <input
                      type="text"
                      required
                      value={userkeyInput}
                      onChange={(e) => setUserkeyInput(e.target.value)}
                      placeholder="32位密钥字符串"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#222] border border-white/10 text-white text-sm focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 leading-relaxed bg-white/5 border border-white/10 rounded-lg p-2.5">
                    获取方式：在浏览器登录 Z-Library（如 <span className="text-gray-200">zh.z-lib.gd</span> 或 <span className="text-gray-200">z-library.ec</span>），按 <span className="text-gray-200 font-mono">F12 → Application → Cookies</span> 复制 <span className="text-gray-200 font-mono">remix_userid</span> 与 <span className="text-gray-200 font-mono">remix_userkey</span>。
                  </p>
                </>
              )}

              {authError && (
                <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 space-y-1.5">
                  <p>{authError}</p>
                  {authMode === 'password' && (
                    <p className="text-[11px] text-gray-300">
                      提示：若你使用 Google 快捷登录过 Z-Library，或账号未设置独立密码，可切换上方{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('cookie');
                          setAuthError(null);
                        }}
                        className="text-[#ff6b6b] underline font-semibold"
                      >
                        Cookie (userid / key)
                      </button>{' '}
                      模式直接连接。
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl bg-[#E50914] hover:bg-[#b80710] text-white font-bold text-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-60"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{authLoading ? '正在验证...' : '保存并连接'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
