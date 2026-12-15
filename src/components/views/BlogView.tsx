import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { EFerzBlogPost } from '../../data/eferzSiteData';
import { fetchLiveWordPressPosts, stripHtml } from '../../services/wpBlogService';

export interface BlogTranslationAr {
  titleAr?: string;
  categoryAr?: string;
  readTimeAr?: string;
  dateAr?: string;
  authorAr?: string;
  authorRoleAr?: string;
  excerptAr?: string;
  sectionsAr?: Array<{
    heading: string;
    paragraphs: string[];
    bullets?: string[];
    isFaq?: boolean;
  }>;
}

export interface WheelRailItem {
  id: string;
  label: string;
  labelAr?: string;
  accentColor?: string;
}

export interface BlogViewProps {
  lang: string;
  isRTL: boolean;
  fallbackPosts: EFerzBlogPost[];
  translationsAr?: Record<string, BlogTranslationAr>;
  onSelectShape?: (shape: string, colorKey: string) => void;
  onStartProject?: () => void;
  WheelRail: React.ComponentType<{
    items: WheelRailItem[];
    activeIndex: number;
    onSelect: (index: number) => void;
    defaultAccent?: string;
    includeIntro?: boolean;
  }>;
  resolveAsset: (path: string) => string;
  onPlayTick?: () => void;
  onPlayChapter?: (index: number) => void;
}

function getColorKey(hex?: string): string {
  if (hex === '#38bdf8' || hex === '#a855f7') return 'cyan';
  if (hex === '#10b981') return 'emerald';
  if (hex === '#f59e0b') return 'amber';
  return 'red';
}

export const BlogView: React.FC<BlogViewProps> = ({
  lang,
  isRTL,
  fallbackPosts,
  translationsAr = {},
  onSelectShape,
  onStartProject,
  WheelRail,
  resolveAsset,
  onPlayTick,
  onPlayChapter,
}) => {
  const isAr = lang === 'ar';
  const [posts, setPosts] = useState<EFerzBlogPost[]>(fallbackPosts);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSlug, setActiveSlug] = useState<string>(fallbackPosts[0]?.slug || '');
  const [readerPost, setReaderPost] = useState<EFerzBlogPost | null>(null);
  const [scrollTargetIndex, setScrollTargetIndex] = useState<number | null>(null);
  const [readProgress, setReadProgress] = useState<number>(0);
  const [copiedSlug, setCopiedSlug] = useState<boolean>(false);

  const readerOverlayRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchLiveWordPressPosts()
      .then((live) => {
        if (!mounted || !live || live.length === 0) return;
        const seen = new Set(live.map((p) => p.slug));
        const merged = [...live, ...fallbackPosts.filter((p) => !seen.has(p.slug))];
        setPosts(merged);
        setActiveSlug((prev) => (merged.some((p) => p.slug === prev) ? prev : merged[0].slug));
      })
      .catch(() => {
        // Keep static fallback posts silently on offline/preview failures
      });
    return () => {
      mounted = false;
    };
  }, [fallbackPosts]);

  // Unique category filters
  const categories = useMemo(() => {
    const map = new Map<string, number>();
    posts.forEach((p) => {
      const cat = stripHtml(p.category || 'Engineering & AI');
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return ['ALL', ...Array.from(map.keys())];
  }, [posts]);

  // Filtered post list
  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      const cat = stripHtml(p.category || '');
      if (selectedCategory !== 'ALL' && cat !== selectedCategory) return false;
      if (!q) return true;
      const tr = isAr ? translationsAr[p.id] : undefined;
      const hay = `${stripHtml(tr?.titleAr || p.title)} ${stripHtml(tr?.excerptAr || p.excerpt)} ${cat}`.toLowerCase();
      return hay.includes(q);
    });
  }, [posts, selectedCategory, searchQuery, isAr, translationsAr]);

  const activeIndex = useMemo(() => {
    const idx = filteredPosts.findIndex((p) => p.slug === activeSlug);
    return idx >= 0 ? idx : 0;
  }, [filteredPosts, activeSlug]);

  const activePost = filteredPosts[activeIndex] || posts[0] || fallbackPosts[0];

  // Sync particle morph & color
  useEffect(() => {
    if (!onSelectShape || !activePost) return;
    if (readerPost) {
      onSelectShape('book_insights', getColorKey(readerPost.accentColor));
    } else {
      onSelectShape(activePost.particleShape, getColorKey(activePost.accentColor));
    }
  }, [activePost, readerPost, onSelectShape]);

  const selectPostByIndex = useCallback(
    (idx: number) => {
      if (filteredPosts.length === 0) return;
      const wrapped = ((idx % filteredPosts.length) + filteredPosts.length) % filteredPosts.length;
      const target = filteredPosts[wrapped];
      if (target && target.slug !== activePost?.slug) {
        onPlayChapter?.(wrapped);
      }
      if (target) {
        setActiveSlug(target.slug);
      }
      if (mainScrollRef.current && mainScrollRef.current.scrollTop > 180) {
        mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [filteredPosts, activePost?.slug, onPlayChapter]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (readerPost) {
        if (e.key === 'Escape') {
          setReaderPost(null);
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectPostByIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectPostByIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readerPost, activeIndex, selectPostByIndex]);

  // Reader modal scroll progress + jump-to-section support
  useEffect(() => {
    if (!readerPost) {
      setReadProgress(0);
      return;
    }
    const container = readerOverlayRef.current;
    if (!container) return;

    if (scrollTargetIndex !== null) {
      requestAnimationFrame(() => {
        const el = document.getElementById(`eferz-reader-sec-${scrollTargetIndex}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          container.scrollTop = 0;
        }
        setScrollTargetIndex(null);
      });
    } else {
      container.scrollTop = 0;
    }

    const handleScroll = () => {
      const maxScroll = container.scrollHeight - container.clientHeight;
      if (maxScroll <= 0) {
        setReadProgress(100);
      } else {
        setReadProgress(Math.min(100, Math.round((container.scrollTop / maxScroll) * 100)));
      }
    };
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [readerPost, scrollTargetIndex]);

  const openReader = (post: EFerzBlogPost, sectionIndex: number | null = null) => {
    onPlayTick?.();
    setScrollTargetIndex(sectionIndex);
    setReaderPost(post);
  };

  const getLocalized = (post: EFerzBlogPost) => {
    const tr = isAr ? translationsAr[post.id] : undefined;
    const rawSections = tr?.sectionsAr && tr.sectionsAr.length > 0 ? tr.sectionsAr : post.sections;
    return {
      title: stripHtml(tr?.titleAr || post.title),
      category: stripHtml(tr?.categoryAr || post.category),
      readTime: stripHtml(tr?.readTimeAr || post.readTime),
      date: stripHtml(tr?.dateAr || post.date),
      author: stripHtml(tr?.authorAr || post.author),
      excerpt: stripHtml(tr?.excerptAr || post.excerpt),
      sections: rawSections.map((sec, idx) => ({
        ...sec,
        heading: stripHtml(sec.heading),
        image: post.sections[idx]?.image,
        isFaq: post.sections[idx]?.isFaq ?? Boolean((sec as { isFaq?: boolean }).isFaq),
      })),
    };
  };

  const handleCopyPostLink = (post: EFerzBlogPost) => {
    const link = post.url || `https://eferz.com/${post.slug}/`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(link).catch(() => {});
    }
    setCopiedSlug(true);
    setTimeout(() => setCopiedSlug(false), 2000);
  };

  if (!activePost) return null;

  const activeMeta = getLocalized(activePost);
  const mainSections = activeMeta.sections
    .map((sec, originalIdx) => ({ ...sec, originalIdx }))
    .filter((s) => !s.isFaq);
  const faqSections = activeMeta.sections
    .map((sec, originalIdx) => ({ ...sec, originalIdx }))
    .filter((s) => s.isFaq);

  const readerMeta = readerPost ? getLocalized(readerPost) : null;
  const readerIdxInAll = readerPost ? posts.findIndex((p) => p.slug === readerPost.slug) : -1;
  const prevReaderPost = readerIdxInAll > 0 ? posts[readerIdxInAll - 1] : null;
  const nextReaderPost = readerIdxInAll >= 0 && readerIdxInAll < posts.length - 1 ? posts[readerIdxInAll + 1] : null;

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="relative w-full h-screen overflow-hidden text-white select-none"
    >
      {/* Ambient Radial Tint */}
      <div
        className="fixed inset-0 pointer-events-none z-0 transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 60% 35%, ${activePost.accentColor}14 0%, rgba(5,7,14,0.35) 55%, rgba(2,4,9,0.72) 100%)`,
        }}
      />

      {/* Left Vertical Rail */}
      <WheelRail
        items={filteredPosts.map((p) => ({
          id: p.id,
          label: stripHtml(p.title),
          labelAr: stripHtml(translationsAr[p.id]?.titleAr || p.title),
          accentColor: '#d02128',
        }))}
        activeIndex={activeIndex}
        onSelect={selectPostByIndex}
        defaultAccent="#d02128"
        includeIntro={false}
      />

      {/* Main Scrollable Journal Workspace */}
      <div
        ref={mainScrollRef}
        className={`eferz-subpage-scroll eferz-scroll-y relative z-10 w-full h-full pt-[76px] sm:pt-[86px] pb-24 sm:pb-20 pl-4 pr-14 sm:px-10 ${
          isRTL ? 'md:pr-48 lg:pr-60 xl:pr-64 lg:pl-12' : 'md:pl-48 lg:pl-60 xl:pl-64 lg:pr-12'
        } max-w-[1560px] mx-auto overflow-y-auto overflow-x-hidden select-text`}
      >
        <div className="eferz-blog-shell">
          {/* Journal Top Bar: Eyebrow + Category Tabs + Search */}
          <div className="eferz-blog-topbar">
            <div>
              <div className="flex items-center gap-2 text-[#f87171] font-mono text-[11px] font-semibold uppercase tracking-[0.22em] mb-2">
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  {isAr
                    ? 'مجلة EFerz للهندسة والذكاء الاصطناعي والنمو'
                    : 'EFerz Journal · Engineering, AI & Search Growth'}
                </span>
              </div>
              <div className="eferz-blog-tabs" role="tablist" aria-label="Blog Categories">
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        onPlayTick?.();
                        setSelectedCategory(cat);
                        const firstInCat =
                          cat === 'ALL'
                            ? posts[0]
                            : posts.find((p) => stripHtml(p.category) === cat);
                        if (firstInCat) setActiveSlug(firstInCat.slug);
                      }}
                      className={`eferz-blog-tab ${isActive ? 'is-active' : ''}`}
                    >
                      {cat === 'ALL' ? (isAr ? 'الكل' : 'All Guides') : cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="eferz-blog-search-wrap">
              <Search
                className="w-3.5 h-3.5 text-white/45 pointer-events-none"
                style={{
                  position: 'absolute',
                  left: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'ابحث في المقالات...' : 'Search guides...'}
                aria-label={isAr ? 'ابحث في المقالات' : 'Search guides'}
                className="eferz-blog-search-input"
              />
            </div>
          </div>

          {filteredPosts.length === 0 ? (
            <div className="eferz-blog-outline-panel text-center py-12">
              <p className="text-gray-300 text-sm mb-4">
                {isAr ? 'لا توجد مقالات مطابقة لبحثك.' : 'No articles matched your filter.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-lg bg-[#d02128] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {isAr ? 'عرض جميع المقالات' : 'Show All Articles'}
              </button>
            </div>
          ) : (
            <>
              {/* Active Article Spotlight */}
              <div className="eferz-blog-spotlight">
                {/* Left Column: Hero + Metadata + Title + Excerpt + CTAs */}
                <div className="flex flex-col gap-4">
                  <button
                    type="button"
                    onClick={() => openReader(activePost, null)}
                    className="eferz-blog-hero-btn eferz-blog-banner-aspect group"
                  >
                    <img
                      src={resolveAsset(activePost.heroImage)}
                      alt={activeMeta.title}
                      loading="eager"
                    />
                  </button>

                  {/* Unboxed Editorial Meta Line */}
                  <div className="eferz-blog-meta-line">
                    <span className="eferz-blog-meta-cat">{activeMeta.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {activeMeta.date}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {activeMeta.readTime}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {activeMeta.author}
                    </span>
                  </div>

                  <h1 className="eferz-blog-h1">{activeMeta.title}</h1>

                  <p className="eferz-blog-summary">{activeMeta.excerpt}</p>

                  {/* Primary Action Row */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => openReader(activePost, null)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#d02128] hover:bg-[#ec3935] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                      <span>{isAr ? 'اقرأ الدليل الكامل' : 'Read Full Article'}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onPlayTick?.();
                        onStartProject?.();
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/20 hover:border-white/45 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#f87171]" />
                      <span>{isAr ? 'تدقيق مجاني لموقعك' : 'Get Free Growth Audit'}</span>
                    </button>

                    {activePost.url && (
                      <a
                        href={activePost.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-mono uppercase tracking-[0.1em] text-white/65 hover:text-white transition-colors"
                      >
                        <span>{isAr ? 'الصفحة الكاملة' : 'Full Page'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Right Column: Clean Outline + Free Audit Conversion Box */}
                <div className="flex flex-col">
                  <div className="eferz-blog-outline-panel">
                    <div className="flex items-center justify-between gap-2 pb-3 mb-1 border-b border-white/10">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#f87171]">
                        {isAr ? 'محتويات المقال' : 'In This Article'}
                      </span>
                      <span className="font-mono text-[11px] text-white/45">
                        {mainSections.length} {isAr ? 'أقسام' : 'Sections'}
                      </span>
                    </div>

                    <div>
                      {mainSections.slice(0, 6).map((sec, idx) => (
                        <button
                          key={`${sec.heading}-${idx}`}
                          type="button"
                          onClick={() => openReader(activePost, sec.originalIdx)}
                          className="eferz-blog-outline-row group"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="font-mono text-xs text-white/40 pt-0.5 shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white group-hover:text-[#f87171] transition-colors leading-snug">
                                {sec.heading}
                              </div>
                              {sec.paragraphs[0] && (
                                <p className="text-xs text-white/55 line-clamp-2 mt-1 leading-relaxed">
                                  {sec.paragraphs[0]}
                                </p>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-white/35 group-hover:text-white shrink-0 mt-0.5" />
                        </button>
                      ))}
                    </div>

                    {faqSections.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openReader(activePost, faqSections[0].originalIdx)}
                        className="mt-3 w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-white/80 transition-colors cursor-pointer"
                      >
                        <span>
                          {isAr
                            ? `الأسئلة الشائعة (${faqSections.length})`
                            : `Frequently Asked Questions (${faqSections.length})`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#f87171]" />
                      </button>
                    )}

                    {/* Prev / Next quick stepper */}
                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
                      <button
                        type="button"
                        onClick={() => selectPostByIndex(activeIndex - 1)}
                        className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>{isAr ? 'السابق' : 'Previous'}</span>
                      </button>
                      <span className="font-mono text-[11px] text-white/45">
                        {activeIndex + 1} / {filteredPosts.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => selectPostByIndex(activeIndex + 1)}
                        className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                      >
                        <span>{isAr ? 'التالي' : 'Next'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* High-Converting Lead Capture Card */}
                  <div className="eferz-blog-audit-card">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#f87171] mb-1.5">
                      {isAr ? 'استشارة ونمو مجاني' : 'Free Growth & Technical Audit'}
                    </div>
                    <h2 className="text-base font-bold text-white leading-snug mb-1.5">
                      {isAr
                        ? 'هل تريد زيارات عضوية ومبيعات أعلى لموقعك؟'
                        : 'Want More Organic Traffic & Qualified Leads?'}
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed mb-3.5">
                      {isAr
                        ? 'احصل على مراجعة تقنية مجانية للـ SEO والسرعة والأتمتة بالذكاء الاصطناعي من مهندسي EFerz.'
                        : 'Get a complimentary 48-hour Technical SEO, Core Web Vitals & AI Conversion audit tailored to your site.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTick?.();
                        onStartProject?.();
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#d02128] hover:bg-[#ec3935] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                      <span>{isAr ? 'اطلب التدقيق المجاني' : 'Request Free Audit'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Browse All Articles Grid */}
              <section className="eferz-blog-grid-section" aria-label="All Playbooks">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      {isAr ? 'جميع الأدلة والمقالات الهندسية' : 'All Playbooks & Technical Guides'}
                    </h2>
                    <p className="text-xs text-white/55 mt-0.5">
                      {isAr
                        ? 'انقر على أي مقال للمعاينة أو فتح وضع القراءة المريح.'
                        : 'Select any guide to preview its outline or open the distraction-free reader.'}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-white/50">
                    {filteredPosts.length} {isAr ? 'مقال' : 'articles'}
                  </span>
                </div>

                <div className="eferz-blog-grid">
                  {filteredPosts.map((post, idx) => {
                    const meta = getLocalized(post);
                    const isSelected = post.slug === activePost.slug;
                    return (
                      <article
                        key={post.id}
                        onClick={() => {
                          onPlayTick?.();
                          setActiveSlug(post.slug);
                          openReader(post, null);
                        }}
                        className={`eferz-blog-card ${isSelected ? 'is-selected' : ''}`}
                      >
                        <div>
                          <div className="eferz-blog-card-thumb">
                            <img
                              src={resolveAsset(post.heroImage)}
                              alt={meta.title}
                              loading={idx < 3 ? 'eager' : 'lazy'}
                            />
                          </div>
                          <div className="p-4">
                            <div className="eferz-blog-meta-line mb-2">
                              <span className="eferz-blog-meta-cat">{meta.category}</span>
                              <span>·</span>
                              <span>{meta.readTime}</span>
                            </div>
                            <h3 className="text-[15px] font-bold text-white leading-snug line-clamp-2 mb-2">
                              {meta.title}
                            </h3>
                            <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                              {meta.excerpt}
                            </p>
                          </div>
                        </div>

                        <div className="px-4 pb-4 pt-2 flex items-center justify-between border-t border-white/5 text-xs font-semibold text-white/75">
                          <span>{meta.date}</span>
                          <span className="inline-flex items-center gap-1 text-[#f87171]">
                            <span>{isAr ? 'اقرأ المقال' : 'Read Guide'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Distraction-Free Full Article Reader Modal */}
      {readerPost && readerMeta && (
        <div
          ref={readerOverlayRef}
          dir={isRTL ? 'rtl' : 'ltr'}
          className="eferz-reader-overlay select-text"
          onClick={(e) => {
            if (e.target === readerOverlayRef.current) {
              setReaderPost(null);
            }
          }}
        >
          {/* Reading Progress Indicator */}
          <div className="eferz-reader-progress" style={{ width: `${readProgress}%` }} />

          <div className="eferz-reader-container">
            <div className="eferz-reader-surface">
              {/* Sticky Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-white/10">
                <div className="eferz-blog-meta-line">
                  <span className="eferz-blog-meta-cat">{readerMeta.category}</span>
                  <span>·</span>
                  <span>{readerMeta.date}</span>
                  <span>·</span>
                  <span>{readerMeta.readTime}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyPostLink(readerPost)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 hover:border-white/35 bg-white/5 text-xs text-white/80 cursor-pointer transition-colors"
                  >
                    {copiedSlug ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSlug ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ الرابط' : 'Copy Link')}</span>
                  </button>

                  {readerPost.url && (
                    <a
                      href={readerPost.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 hover:border-white/35 bg-white/5 text-xs text-white/80 transition-colors"
                    >
                      <span>{isAr ? 'رابط مستقل' : 'Full Page'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => setReaderPost(null)}
                    aria-label="Close Reader"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#d02128] text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إغلاق' : 'Close'}</span>
                  </button>
                </div>
              </div>

              <div className="eferz-reader-prose">
                {/* Article Header */}
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight mb-4 eferz-text-balance">
                  {readerMeta.title}
                </h1>
                <p className="text-base text-slate-300 leading-relaxed mb-6">
                  {readerMeta.excerpt}
                </p>

                {/* Uncropped Featured Image */}
                <div className="mb-7 overflow-hidden rounded-xl border border-white/10 bg-[#06080f] eferz-blog-banner-aspect">
                  <img
                    src={resolveAsset(readerPost.heroImage)}
                    alt={readerMeta.title}
                    className="w-full h-full object-cover block"
                  />
                </div>

                {/* Clickable Table of Contents */}
                {readerMeta.sections.length > 1 && (
                  <nav className="eferz-reader-toc" aria-label="Table of Contents">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#f87171] mb-3">
                      {isAr ? 'فهرس المقال' : 'Table of Contents'}
                    </div>
                    <ol className="space-y-1.5">
                      {readerMeta.sections.map((sec, idx) => (
                        <li key={`toc-${idx}`}>
                          <button
                            type="button"
                            onClick={() => {
                              const target = document.getElementById(`eferz-reader-sec-${idx}`);
                              target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="text-left text-sm text-slate-300 hover:text-white transition-colors flex items-baseline gap-2.5 cursor-pointer"
                          >
                            <span className="font-mono text-[11px] text-white/40">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <span>{sec.heading}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </nav>
                )}

                {/* Article Sections */}
                <div className="space-y-8">
                  {readerMeta.sections
                    .map((sec, idx) => ({ ...sec, idx }))
                    .filter((s) => !s.isFaq)
                    .map((sec, visibleIdx) => (
                      <section key={`sec-${sec.idx}`} id={`eferz-reader-sec-${sec.idx}`}>
                        <h2 className="eferz-reader-h2">
                          <span className="font-mono text-sm text-[#f87171] mr-2.5">
                            {String(visibleIdx + 1).padStart(2, '0')}.
                          </span>
                          {sec.heading}
                        </h2>

                        {sec.image?.src && (
                          <figure className="my-5 overflow-hidden rounded-xl border border-white/10 bg-[#06080f]">
                            <img
                              src={resolveAsset(sec.image.src)}
                              alt={sec.image.alt || sec.heading}
                              className="w-full h-auto block"
                              loading="lazy"
                            />
                            {sec.image.alt && (
                              <figcaption className="px-4 py-2 text-xs text-white/55 border-t border-white/5">
                                {sec.image.alt}
                              </figcaption>
                            )}
                          </figure>
                        )}

                        {sec.paragraphs.map((p, pIdx) => (
                          <p key={`p-${pIdx}`} className="eferz-reader-p">
                            {p}
                          </p>
                        ))}

                        {sec.bullets && sec.bullets.length > 0 && (
                          <ul className="eferz-reader-ul">
                            {sec.bullets.map((b, bIdx) => (
                              <li key={`b-${bIdx}`} className="eferz-reader-li">
                                <span className="eferz-reader-li-dot" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    ))}
                </div>

                {/* FAQ Section if present */}
                {readerMeta.sections.some((s) => s.isFaq) && (
                  <section className="mt-10 pt-8 border-t border-white/10 space-y-4">
                    <h2 className="eferz-reader-h2">
                      {isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
                    </h2>
                    {readerMeta.sections
                      .map((sec, idx) => ({ ...sec, idx }))
                      .filter((s) => s.isFaq)
                      .map((faq) => (
                        <div
                          key={`faq-${faq.idx}`}
                          id={`eferz-reader-sec-${faq.idx}`}
                          className="eferz-reader-faq-item"
                        >
                          <h3 className="text-base font-bold text-white mb-2">{faq.heading}</h3>
                          {faq.paragraphs.map((p, pIdx) => (
                            <p key={`fp-${pIdx}`} className="text-sm text-slate-300 leading-relaxed">
                              {p}
                            </p>
                          ))}
                        </div>
                      ))}
                  </section>
                )}

                {/* Conversion Banner Inside Reader */}
                <div className="mt-10 p-6 rounded-2xl border border-[#ec3935]/40 bg-[#d02128]/10">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#f87171] mb-2">
                    {isAr ? 'ابدأ التنفيذ مع EFerz' : 'Ready To Implement This Playbook?'}
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2">
                    {isAr
                      ? 'احصل على خطة SEO وهندسة ونمو مخصصة لعملك'
                      : 'Request a Free Technical SEO, AI & Conversion Audit'}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed mb-5">
                    {isAr
                      ? 'فريقنا في أمريكا والسعودية وباكستان يبني أنظمة الويب والذكاء الاصطناعي والمتاجر عالية التحويل.'
                      : 'Our engineers across the USA, KSA, and global hubs architect sub-second websites, custom AI workflows, and high-intent search funnels that turn organic traffic into qualified leads.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setReaderPost(null);
                        onStartProject?.();
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#d02128] hover:bg-[#ec3935] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                      <span>{isAr ? 'احجز استشارة مجانية' : 'Start Your Free Audit'}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                    <a
                      href="https://wa.me/17862244112"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/20 hover:border-white/45 bg-white/5 text-white text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                    >
                      <span>{isAr ? 'واتساب مباشر' : 'WhatsApp Consultation'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Previous / Next Post Navigation */}
                <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {prevReaderPost ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSlug(prevReaderPost.slug);
                        openReader(prevReaderPost, null);
                      }}
                      className="p-4 rounded-xl border border-white/10 hover:border-white/30 bg-white/[0.02] text-left transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] font-mono uppercase tracking-wider text-white/45 mb-1 flex items-center gap-1">
                        <ArrowLeft className="w-3 h-3" />
                        <span>{isAr ? 'المقال السابق' : 'Previous Guide'}</span>
                      </div>
                      <div className="text-sm font-bold text-white line-clamp-1">
                        {getLocalized(prevReaderPost).title}
                      </div>
                    </button>
                  ) : (
                    <div />
                  )}

                  {nextReaderPost && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSlug(nextReaderPost.slug);
                        openReader(nextReaderPost, null);
                      }}
                      className="p-4 rounded-xl border border-white/10 hover:border-white/30 bg-white/[0.02] text-right transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] font-mono uppercase tracking-wider text-white/45 mb-1 inline-flex items-center gap-1">
                        <span>{isAr ? 'المقال التالي' : 'Next Guide'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </div>
                      <div className="text-sm font-bold text-white line-clamp-1">
                        {getLocalized(nextReaderPost).title}
                      </div>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BlogView;
