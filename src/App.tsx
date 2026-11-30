import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { NavTab, MediaItem, Episode, User, UserProfile } from './types';
import { Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { MovieRow } from './components/MovieRow';
import { AuthModal } from './components/AuthModal';
import { ProfileModal } from './components/ProfileModal';
import { SettingsModal } from './components/SettingsModal';
import { NetflixHomeSkeleton, NetflixRowSkeleton } from './components/NetflixSkeleton';
import { useI18n, LanguageSelector } from './i18n';
import { TranslationKey } from './i18n/translations';
import {
  fetchDoubanCatalog,
  fetchBangumiCalendar,
  fetchHuakaiCatalog,
  getWatchlist,
  getWatchHistory,
  toggleWatchlist,
  searchVideos,
  fetchVideoDetail,
  syncCloudData,
  getLocalHomeCache,
  saveLocalHomeCache,
  getAnimeSchedule,
  saveWatchHistory,
} from './services/api';
import {
  getCurrentUser,
  getCurrentProfile,
  logout,
  switchProfile,
  completeGoogleAccessToken,
  completeSupabaseAccessToken,
} from './services/auth';
import { getSupabase } from './services/supabase';

const SearchPage = lazy(() => import('./components/SearchPage').then((m) => ({ default: m.SearchPage })));
const MyListPage = lazy(() => import('./components/MyListPage').then((m) => ({ default: m.MyListPage })));
const HuakaiPage = lazy(() => import('./components/HuakaiPage').then((m) => ({ default: m.HuakaiPage })));
const BooksPage = lazy(() => import('./components/BooksPage').then((m) => ({ default: m.BooksPage })));
const NetflixPage = lazy(() => import('./components/NetflixPage').then((m) => ({ default: m.NetflixPage })));
const AnimePage = lazy(() => import('./components/AnimePage').then((m) => ({ default: m.AnimePage })));
const InfiniteCatalogView = lazy(() =>
  import('./components/InfiniteCatalogView').then((m) => ({ default: m.InfiniteCatalogView }))
);
const DetailModal = lazy(() => import('./components/DetailModal').then((m) => ({ default: m.DetailModal })));
const PlayerModal = lazy(() => import('./components/PlayerModal').then((m) => ({ default: m.PlayerModal })));

const PageFallback = () => (
  <div className="py-24 flex justify-center">
    <Loader2 className="w-8 h-8 animate-spin text-white" />
  </div>
);

interface ExtraRowDef {
  id: string;
  titleKey: TranslationKey;
  type: 'movie' | 'tv';
  tag: string;
  tab: NavTab;
}

const HOME_EXTRA_ROW_CONFIGS: ExtraRowDef[] = [
  { id: 'scifi', titleKey: 'rowSciFi', type: 'movie', tag: '科幻', tab: 'movies' },
  { id: 'action', titleKey: 'rowAction', type: 'movie', tag: '动作', tab: 'movies' },
  { id: 'ustv', titleKey: 'rowUsTv', type: 'tv', tag: '美剧', tab: 'tv' },
  { id: 'koreatv', titleKey: 'rowKoreaTv', type: 'tv', tag: '韩剧', tab: 'tv' },
  { id: 'comedy', titleKey: 'rowComedy', type: 'movie', tag: '喜剧', tab: 'movies' },
  { id: 'suspense', titleKey: 'rowSuspense', type: 'movie', tag: '悬疑', tab: 'movies' },
  { id: 'romance', titleKey: 'rowRomance', type: 'movie', tag: '爱情', tab: 'movies' },
  { id: 'animation', titleKey: 'rowAnimation', type: 'movie', tag: '动画', tab: 'movies' },
];

export const App: React.FC = () => {
  const { t } = useI18n();

  const movieTags = useMemo(
    () => [
      { id: '热门', label: t('tagAllHot') },
      { id: '最新', label: t('tagLatest') },
      { id: '经典', label: t('tagTopRated') },
      { id: '华语', label: t('tagChinese') },
      { id: '欧美', label: t('tagWestern') },
      { id: '动作', label: t('tagAction') },
      { id: '喜剧', label: t('tagComedy') },
      { id: '科幻', label: t('tagSciFi') },
      { id: '悬疑', label: t('tagSuspense') },
      { id: '恐怖', label: t('tagHorror') },
      { id: '动画', label: t('tagAnimation') },
    ],
    [t]
  );

  const tvTags = useMemo(
    () => [
      { id: '热门', label: t('tagAllHot') },
      { id: '国产剧', label: t('tagDomesticTv') },
      { id: '美剧', label: t('tagUsTv') },
      { id: '韩剧', label: t('tagKoreaTv') },
      { id: '日剧', label: t('tagJapanTv') },
      { id: '悬疑', label: t('tagCrime') },
      { id: '动作', label: t('tagAdventure') },
      { id: '科幻', label: t('tagSciFiTv') },
      { id: '喜剧', label: t('tagLightComedy') },
    ],
    [t]
  );

  const varietyTags = useMemo(
    () => [
      { id: '综艺', label: t('tagAllVariety') },
      { id: '热门', label: t('tagTrending') },
      { id: '国内综艺', label: t('tagDomesticVariety') },
      { id: '国外综艺', label: t('tagOverseasVariety') },
      { id: '脱口秀', label: t('tagTalkShow') },
    ],
    [t]
  );

  const animeTags = useMemo(
    () => [
      { id: '日本动画', label: t('tagAllAnime') },
      { id: '热门', label: t('tagSeasonTrend') },
      { id: '剧场版', label: t('tagTheatrical') },
      { id: '经典', label: t('tagClassics') },
      { id: '奇幻', label: t('tagIsekai') },
      { id: '动作', label: t('tagBattle') },
      { id: '搞笑', label: t('tagMoe') },
    ],
    [t]
  );
  const [currentTab, setCurrentTab] = useState<NavTab>('home');
  const [searchQuery, setSearchQuery] = useState('');

  // User & Auth State
  const [currentUser, setCurrentUser] = useState<User | null>(() => getCurrentUser());
  const [currentProfile, setCurrentProfile] = useState<UserProfile | null>(() => getCurrentProfile());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Huakai Mode (Default: false / OFF)
  const [huakaiEnabled, setHuakaiEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('netflex_huakai_enabled') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleHuakai = (enabled: boolean) => {
    setHuakaiEnabled(enabled);
    try {
      localStorage.setItem('netflex_huakai_enabled', enabled ? 'true' : 'false');
    } catch {}
    if (!enabled) {
      if (currentTab === 'huakai') {
        setCurrentTab('home');
      }
    } else {
      if (huakaiMovies.length === 0) {
        fetchHuakaiCatalog(1)
          .then((res) => {
            if (res && res.items.length > 0) {
              setHuakaiMovies(res.items.slice(0, 18));
            }
          })
          .catch(() => {});
      }
    }
  };

  // Row Data State - Instant Startup via Local Storage Cache
  const initialCache = getLocalHomeCache();

  const [heroMovies, setHeroMovies] = useState<MediaItem[]>(() => initialCache?.movies?.slice(0, 6) || []);
  const [heroMovie, setHeroMovie] = useState<MediaItem | null>(() => initialCache?.movies?.[0] || null);
  const [hotMovies, setHotMovies] = useState<MediaItem[]>(() => initialCache?.movies?.slice(1, 16) || []);
  const [hotTv, setHotTv] = useState<MediaItem[]>(() => initialCache?.tv || []);
  const [top10, setTop10] = useState<MediaItem[]>(() => initialCache?.movies?.slice(0, 10) || []);
  const [animeRows, setAnimeRows] = useState<{ day: string; items: MediaItem[] }[]>(() => initialCache?.bangumi || []);
  const [varietyShows, setVarietyShows] = useState<MediaItem[]>(() => initialCache?.variety || []);
  const [huakaiMovies, setHuakaiMovies] = useState<MediaItem[]>(() => initialCache?.huakai || []);
  const [loading, setLoading] = useState<boolean>(() => !initialCache || !initialCache.movies?.length);

  // Home Page Infinite Rows State
  const [homeExtraRows, setHomeExtraRows] = useState<{ id: string; titleKey: TranslationKey; movies: MediaItem[]; tab: NavTab }[]>([]);
  const [loadingHomeRow, setLoadingHomeRow] = useState(false);
  const homeSentinelRef = useRef<HTMLDivElement | null>(null);

  // Watchlist State
  const [watchlistIds, setWatchlistIds] = useState<Set<string>>(new Set());

  // Modal State
  const [detailMovie, setDetailMovie] = useState<MediaItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [playerMovie, setPlayerMovie] = useState<MediaItem | null>(null);
  const [playerEpisode, setPlayerEpisode] = useState<Episode | null>(null);
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);

  // Reload Watchlist IDs whenever active user or profile changes
  const reloadWatchlist = () => {
    const list = getWatchlist();
    setWatchlistIds(new Set(list.map((w) => w.id)));
  };

  // One sync loop for the signed-in profile. Paused while the tab is hidden.
  useEffect(() => {
    reloadWatchlist();
    if (!currentUser || currentUser.id === 'user_guest_demo') return;

    let last = 0;
    const doSync = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - last < 20000) return;
      last = now;
      syncCloudData().then(() => reloadWatchlist());
    };

    doSync();
    const interval = window.setInterval(doSync, 120000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') doSync();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentUser, currentProfile]);

  useEffect(() => {
    const onExpired = () => {
      logout();
      setCurrentUser(null);
      setCurrentProfile(null);
    };
    window.addEventListener('netflex-auth-expired', onExpired);
    return () => window.removeEventListener('netflex-auth-expired', onExpired);
  }, []);

  const handleToggleFavorite = (movie: MediaItem) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    const isAnime =
      movie.category === '动漫' ||
      movie.sourceCategory === 'anime' ||
      movie.id?.startsWith('bangumi_') ||
      Boolean(movie.airDay);

    const sched = isAnime
      ? getAnimeSchedule(movie.title, movie.airDay, movie.airWeekday, movie.remarks)
      : null;

    toggleWatchlist({
      id: movie.id,
      title: movie.title,
      cover: movie.cover,
      rate: movie.rate,
      remarks: movie.remarks,
      addedAt: Date.now(),
      sourceUrl: movie.sourceUrl,
      vod_id: movie.vod_id,
      category: movie.category,
      sourceCategory: movie.sourceCategory,
      airDay: sched?.airDay || movie.airDay,
      airWeekday: sched?.airWeekday || movie.airWeekday,
      airTime: sched?.airTime || movie.airTime,
      isAnime,
    });
    reloadWatchlist();
  };

  const handleAuthSuccess = (user: User) => {
    setCurrentUser(user);
    setCurrentProfile(getCurrentProfile(user));
    reloadWatchlist();
    syncCloudData().then(() => reloadWatchlist());
  };

  // Check for Google OAuth redirect access_token in URL hash
  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes('access_token=')) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const token = params.get('access_token');
      if (token) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        completeGoogleAccessToken(token).then((result) => {
          if (result.success && result.user) {
            handleAuthSuccess(result.user);
          }
        });
      }
    }
  }, []);
  // Listen for Supabase OAuth Redirects (if custom Supabase is configured)
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    const seen = new Set<string>();
    const adopt = (accessToken?: string | null) => {
      if (!accessToken || seen.has(accessToken)) return;
      seen.add(accessToken);
      completeSupabaseAccessToken(accessToken).then((result) => {
        if (result.success && result.user) handleAuthSuccess(result.user);
      });
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      adopt(session?.access_token);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.access_token && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
        adopt(session.access_token);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const handleLogout = () => {
    logout();
    setCurrentUser(null);
    setCurrentProfile(null);
    if (currentTab === 'mylist') {
      setCurrentTab('home');
    }
    reloadWatchlist();
  };

  const handleSwitchProfile = (profileId: string) => {
    const updated = switchProfile(profileId);
    if (updated) {
      setCurrentUser({ ...updated });
      setCurrentProfile(getCurrentProfile(updated));
      reloadWatchlist();
    }
  };

  // Initial Content Fetching (Fully parallelized with Stale-While-Revalidate caching)
  useEffect(() => {
    const loadContent = async () => {
      // If we don't have cached data yet, show the Netflix skeleton placeholder
      if (!initialCache || !initialCache.movies?.length) {
        setLoading(true);
      }
      try {
        const [moviesRes, tvRes, bangumiRes, huakaiRes, varietyRes] = await Promise.all([
          fetchDoubanCatalog('movie', '热门', 24),
          fetchDoubanCatalog('tv', '热门', 24),
          fetchBangumiCalendar(),
          huakaiEnabled
            ? fetchHuakaiCatalog(1).catch(() => ({ page: 1, pagecount: 1, total: 0, items: [] }))
            : Promise.resolve({ page: 1, pagecount: 1, total: 0, items: [] }),
          fetchDoubanCatalog('tv', '综艺', 16),
        ]);

        if (moviesRes.length > 0) {
          setHeroMovie(moviesRes[0]);
          setHeroMovies(moviesRes.slice(0, 6));
          setHotMovies(moviesRes.slice(1, 16));
          setTop10(moviesRes.slice(0, 10));
        }

        if (tvRes.length > 0) {
          setHotTv(tvRes);
        }

        if (bangumiRes.length > 0) {
          setAnimeRows(bangumiRes);
        }

        if (varietyRes.length > 0) {
          setVarietyShows(varietyRes);
        }

        const huakaiList = huakaiRes && huakaiRes.items.length > 0 ? huakaiRes.items.slice(0, 18) : [];
        if (huakaiList.length > 0) {
          setHuakaiMovies(huakaiList);
        }

        // Persist to local cache for instant 0ms startup on next refresh / PWA launch
        if (moviesRes.length > 0) {
          saveLocalHomeCache({
            movies: moviesRes,
            tv: tvRes,
            bangumi: bangumiRes,
            variety: varietyRes,
            huakai: huakaiList,
          });
        }
      } catch (err) {
        console.error('Failed to load initial catalog:', err);
      } finally {
        setLoading(false);
      }
    };

    loadContent();
  }, [huakaiEnabled]);

  // Home Page Lazy Infinite Row Loader
  const loadMoreHomeRow = useCallback(async () => {
    if (loadingHomeRow || currentTab !== 'home' || searchQuery.trim()) return;
    const nextIdx = homeExtraRows.length;
    if (nextIdx >= HOME_EXTRA_ROW_CONFIGS.length) return;
    setLoadingHomeRow(true);
    const def = HOME_EXTRA_ROW_CONFIGS[nextIdx];
    try {
      const res = await fetchDoubanCatalog(def.type, def.tag, 16);
      if (res.length > 0) {
        setHomeExtraRows((prev) => [...prev, { id: def.id, titleKey: def.titleKey, movies: res, tab: def.tab }]);
      }
    } catch (e) {
      console.error('Failed to load extra home row:', e);
    } finally {
      setLoadingHomeRow(false);
    }
  }, [loadingHomeRow, currentTab, searchQuery, homeExtraRows.length]);

  useEffect(() => {
    const sentinel = homeSentinelRef.current;
    if (!sentinel || currentTab !== 'home') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMoreHomeRow();
        }
      },
      { rootMargin: '600px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMoreHomeRow, currentTab]);

  // Handler for direct play click
  const handleDirectPlay = async (movie: MediaItem) => {
    // Check if user previously watched an episode of this title
    const historyList = getWatchHistory();
    const movieTitle = movie.title?.trim().toLowerCase();
    const existing = historyList.find(
      (h) => h.id === movie.id || (movieTitle && h.title?.trim().toLowerCase() === movieTitle)
    );

    // 1. If movie already has pre-parsed groups
    if (movie.groups && movie.groups.length > 0 && movie.groups[0].episodes.length > 0) {
      setPlayerMovie(movie);
      let targetEp = movie.groups[0].episodes[0];
      if (existing) {
        for (const grp of movie.groups) {
          const found = grp.episodes.find(
            (ep) => ep.url === existing.episodeUrl || ep.name === existing.episodeName
          );
          if (found) {
            targetEp = found;
            break;
          }
        }
      }
      setPlayerEpisode(targetEp);
      setIsPlayerOpen(true);
      return;
    }

    if (movie.sourceUrl && movie.vod_id) {
      const detail = await fetchVideoDetail(movie.sourceUrl, movie.vod_id);
      if (detail && detail.groups.length > 0 && detail.groups[0].episodes.length > 0) {
        setPlayerMovie({ ...movie, groups: detail.groups });
        let targetEp = detail.groups[0].episodes[0];
        if (existing) {
          for (const grp of detail.groups) {
            const found = grp.episodes.find(
              (ep) => ep.url === existing.episodeUrl || ep.name === existing.episodeName
            );
            if (found) {
              targetEp = found;
              break;
            }
          }
        }
        setPlayerEpisode(targetEp);
        setIsPlayerOpen(true);
        return;
      }
    }

    const results = await searchVideos(movie.title, undefined, undefined, huakaiEnabled);
    if (results.length > 0) {
      const best = results[0];
      const groups = best.groups || [];
      if (groups.length > 0 && groups[0].episodes.length > 0) {
        setPlayerMovie(best);
        let targetEp = groups[0].episodes[0];
        if (existing) {
          for (const grp of groups) {
            const found = grp.episodes.find(
              (ep) => ep.url === existing.episodeUrl || ep.name === existing.episodeName
            );
            if (found) {
              targetEp = found;
              break;
            }
          }
        }
        setPlayerEpisode(targetEp);
        setIsPlayerOpen(true);
        return;
      }

      if (best.sourceUrl && best.vod_id) {
        const detail = await fetchVideoDetail(best.sourceUrl, best.vod_id);
        if (detail && detail.groups.length > 0 && detail.groups[0].episodes.length > 0) {
          setPlayerMovie({ ...best, groups: detail.groups });
          let targetEp = detail.groups[0].episodes[0];
          if (existing) {
            for (const grp of detail.groups) {
              const found = grp.episodes.find(
                (ep) => ep.url === existing.episodeUrl || ep.name === existing.episodeName
              );
              if (found) {
                targetEp = found;
                break;
              }
            }
          }
          setPlayerEpisode(targetEp);
          setIsPlayerOpen(true);
          return;
        }
      }
    }

    setDetailMovie(movie);
    setIsDetailOpen(true);
  };

  const handleOpenDetail = (movie: MediaItem) => {
    setDetailMovie(movie);
    setIsDetailOpen(true);
  };

  const handlePlayEpisode = (
    movie: MediaItem,
    episode: Episode,
    _groupIndex: number,
    _episodeIndex: number,
    startFromBeginning?: boolean
  ) => {
    setIsDetailOpen(false);
    setPlayerMovie(movie);
    setPlayerEpisode(episode);
    if (startFromBeginning) {
      saveWatchHistory({
        id: movie.id,
        title: movie.title,
        cover: movie.cover,
        sourceUrl: movie.sourceUrl || '',
        vodId: movie.vod_id || '',
        episodeIndex: _episodeIndex || 0,
        episodeName: episode.name,
        episodeUrl: episode.url,
        currentTime: 0,
        duration: 0,
        updatedAt: Date.now(),
      });
    }
    setIsPlayerOpen(true);
  };

  return (
    <div className="min-h-[100dvh] bg-[#141414] text-white flex flex-col overflow-x-clip">
      {/* Sticky Header */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          if (tab !== 'search') {
            setSearchQuery('');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSearch={(query) => {
          setSearchQuery(query);
        }}
        searchQuery={searchQuery}
        currentUser={currentUser}
        currentProfile={currentProfile}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onLogout={handleLogout}
        onSwitchProfile={handleSwitchProfile}
        huakaiEnabled={huakaiEnabled}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        <Suspense fallback={<PageFallback />}>
        {currentTab === 'search' || searchQuery.trim() ? (
          /* Search Results View */
          <SearchPage
            initialQuery={searchQuery}
            onQueryChange={(q) => setSearchQuery(q)}
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
            huakaiEnabled={huakaiEnabled}
          />
        ) : currentTab === 'netflix' ? (
          /* Official Netflix Top 10 Portal */
          <NetflixPage
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : currentTab === 'mylist' ? (
          /* My List & History View */
          <MyListPage
            currentUser={currentUser}
            currentProfile={currentProfile}
            onOpenAuth={() => setAuthModalOpen(true)}
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
            onPlayEpisode={handlePlayEpisode}
          />
        ) : currentTab === 'anime' ? (
          /* Kazumi-Inspired Netflix Anime Portal (Multi-Row, Timeline, Seasons, Theatrical, Genres) */
          <AnimePage
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : currentTab === 'movies' ? (
          /* Movies Tab with Infinite Scroll Catalog */
          <InfiniteCatalogView
            type="movie"
            initialTag="热门"
            tags={movieTags}
            title={t('moviesPageTitle')}
            subtitle={t('moviesPageSub')}
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : currentTab === 'tv' ? (
          /* TV Shows Tab with Infinite Scroll Catalog */
          <InfiniteCatalogView
            type="tv"
            initialTag="热门"
            tags={tvTags}
            title={t('tvPageTitle')}
            subtitle={t('tvPageSub')}
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : currentTab === 'huakai' && huakaiEnabled ? (
          /* Dedicated Huakai Special Zone (Infinite Scrolling) */
          <HuakaiPage
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : currentTab === 'books' ? (
          <BooksPage />
        ) : currentTab === 'variety' ? (
          /* Variety Shows Tab with Infinite Scroll Catalog */
          <InfiniteCatalogView
            type="tv"
            initialTag="综艺"
            tags={varietyTags}
            title={t('varietyPageTitle')}
            subtitle={t('varietyPageSub')}
            onPlay={handleDirectPlay}
            onOpenDetail={handleOpenDetail}
            watchlistIds={watchlistIds}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : (
          /* Home Netflix Stream */
          loading && !heroMovie ? (
            <NetflixHomeSkeleton />
          ) : (
            <>
              {/* Billboard Hero Banner */}
              <HeroBanner
                movies={heroMovies}
                movie={heroMovie}
                onPlay={handleDirectPlay}
                onOpenDetail={handleOpenDetail}
                watchlistIds={watchlistIds}
                onToggleFavorite={handleToggleFavorite}
              />

            {/* Netflix Rows */}
            <div className="relative -mt-16 sm:-mt-24 z-20 space-y-2 sm:space-y-4 pb-20">
              <MovieRow
                title={t('top10Today')}
                movies={top10}
                isTop10
                onPlay={handleDirectPlay}
                onOpenDetail={handleOpenDetail}
                watchlistIds={watchlistIds}
                onToggleFavorite={handleToggleFavorite}
                onExplore={() => {
                  setCurrentTab('movies');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />

              <MovieRow
                title={t('trendingMovies')}
                movies={hotMovies}
                onPlay={handleDirectPlay}
                onOpenDetail={handleOpenDetail}
                watchlistIds={watchlistIds}
                onToggleFavorite={handleToggleFavorite}
                onExplore={() => {
                  setCurrentTab('movies');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />

              <MovieRow
                title={t('popularTV')}
                movies={hotTv}
                onPlay={handleDirectPlay}
                onOpenDetail={handleOpenDetail}
                watchlistIds={watchlistIds}
                onToggleFavorite={handleToggleFavorite}
                onExplore={() => {
                  setCurrentTab('tv');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />

              {animeRows.length > 0 && (
                <MovieRow
                  title={t('animeWeekly')}
                  movies={animeRows[0]?.items || []}
                  onPlay={handleDirectPlay}
                  onOpenDetail={handleOpenDetail}
                  watchlistIds={watchlistIds}
                  onToggleFavorite={handleToggleFavorite}
                  onExplore={() => {
                    setCurrentTab('anime');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {varietyShows.length > 0 && (
                <MovieRow
                  title={t('varietyShows')}
                  movies={varietyShows}
                  onPlay={handleDirectPlay}
                  onOpenDetail={handleOpenDetail}
                  watchlistIds={watchlistIds}
                  onToggleFavorite={handleToggleFavorite}
                  onExplore={() => {
                    setCurrentTab('variety');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {huakaiEnabled && huakaiMovies.length > 0 && (
                <MovieRow
                  title={t('huakaiPortalTitle')}
                  movies={huakaiMovies}
                  onPlay={handleDirectPlay}
                  onOpenDetail={handleOpenDetail}
                  watchlistIds={watchlistIds}
                  onToggleFavorite={handleToggleFavorite}
                  onExplore={() => {
                    setCurrentTab('huakai');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {/* Lazy-Loaded Infinite Recommended Rows on Home */}
              {homeExtraRows.map((extra) => (
                <MovieRow
                  key={extra.id}
                  title={t(extra.titleKey)}
                  movies={extra.movies}
                  onPlay={handleDirectPlay}
                  onOpenDetail={handleOpenDetail}
                  watchlistIds={watchlistIds}
                  onToggleFavorite={handleToggleFavorite}
                  onExplore={() => {
                    setCurrentTab(extra.tab);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              ))}

              {/* Home Page Infinite Scroll Sentinel */}
              <div ref={homeSentinelRef} className="py-8 flex justify-center items-center text-gray-500 text-xs">
                {loadingHomeRow ? (
                  <div className="w-full">
                    <NetflixRowSkeleton />
                  </div>
                ) : homeExtraRows.length < HOME_EXTRA_ROW_CONFIGS.length ? (
                  <span className="opacity-40">{t('scrollForMore')}</span>
                ) : (
                  <span className="opacity-40">{t('allContentLoaded')}</span>
                )}
              </div>
            </div>
          </>
          )
        )}
        </Suspense>
      </main>

      {/* Detail Dialog Modal */}
      {isDetailOpen && (
      <Suspense fallback={null}>
      <DetailModal
        movie={detailMovie}
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        onPlayEpisode={handlePlayEpisode}
        isFavorite={detailMovie ? watchlistIds.has(detailMovie.id) : false}
        onToggleFavorite={handleToggleFavorite}
        huakaiEnabled={huakaiEnabled}
        onSelectMovie={handleOpenDetail}
      />
      </Suspense>
      )}

      {/* Cinema Player Modal */}
      {isPlayerOpen && (
      <Suspense fallback={null}>
      <PlayerModal
        movie={playerMovie}
        episode={playerEpisode}
        isOpen={isPlayerOpen}
        onClose={() => {
          setIsPlayerOpen(false);
          reloadWatchlist();
        }}
      />
      </Suspense>
      )}

      {/* Netflix Auth Modal (Sign In / Sign Up) */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Netflix Profile Switcher Modal ("Who's watching?") */}
      <ProfileModal
        user={currentUser}
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onSelectProfile={(p) => handleSwitchProfile(p.id)}
      />

      {/* Settings Modal (Huakai Mode, Preferences) */}
      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        huakaiEnabled={huakaiEnabled}
        onToggleHuakai={handleToggleHuakai}
      />

      {/* Netflix Footer with Language Selector */}
      <footer className="border-t border-white/10 py-12 px-4 sm:px-6 lg:px-8 bg-black/60 text-gray-500 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col space-y-6">
          <div className="flex items-center space-x-2">
            <span className="text-[#E50914] font-black text-lg">NETFLEX</span>
          </div>
          <div>
            <LanguageSelector />
          </div>
          <p>{t('copyright')}</p>
        </div>
      </footer>
    </div>
  );
};
