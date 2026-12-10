import { useState } from 'react';
import { useApp } from '../store';
import { useNavigate, useCurrentPath } from './Router';
import { SocialIcon } from './icons';
import { SOCIAL_PLATFORMS } from '../types';
import { isValidSocialLinkUrl } from '../utils/social-links';
import { findWriterByName, writerProfilePath, writerTypeLabel } from '../utils/writers';

const NAV_ITEMS = [
  { path: '/', label: 'الرئيسية' },
  { path: '/writers', label: 'الأدباء' },
  { path: '/publications', label: 'المنشورات الأدبية' },
  { path: '/magazine', label: 'مجلة الاتحاد الإلكترونية' },
  { path: '/library', label: 'المكتبة' },
  { path: '/forums', label: 'المنتديات' },
  { path: '/board', label: 'الهيئة الإدارية' },
  { path: '/news', label: 'الأخبار' },
  { path: '/about', label: 'من نحن' },
  { path: '/contact', label: 'اتصل بنا' },
];

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase('ar')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا');
}

export default function Header() {
  const { state } = useApp();
  const { siteSettings, writers, publications, library, news } = state;
  const navigate = useNavigate();
  const currentPath = useCurrentPath();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [logoError, setLogoError] = useState(false);

  const navColor = siteSettings.navColor || '#65727a';
  const primary = siteSettings.primaryColor || '#8a6c60';
  const btn1 = siteSettings.navButtonColor || '#876e64';
  const btn2 = siteSettings.navButtonColor2 || '#71635c';

  const enabledSocial = (Array.isArray(siteSettings.social) ? siteSettings.social : [])
    .filter(s => Boolean(s)
      && typeof s.platform === 'string'
      && typeof s.url === 'string'
      && s.enabled
      && isValidSocialLinkUrl(s.platform, s.url));

  // search across writers & publications
  const term = normalizeSearch(searchTerm);
  const writerResults = term ? writers.filter(w => normalizeSearch(`${w.name} ${w.type} ${writerTypeLabel(w.type, w.gender)} ${w.bio}`).includes(term)).slice(0, 5) : [];
  const pubResults = term ? publications.filter(p => normalizeSearch(`${p.title} ${p.authorName} ${p.description}`).includes(term)).slice(0, 5) : [];
  const libraryResults = term ? library.filter(b => normalizeSearch(`${b.title} ${b.author} ${b.category} ${b.description}`).includes(term)).slice(0, 5) : [];
  const newsResults = term ? news.filter(item => normalizeSearch(`${item.title} ${item.content}`).includes(term)).slice(0, 5) : [];
  const hasResults = writerResults.length + pubResults.length + libraryResults.length + newsResults.length > 0;

  const platformColor = (platform: string) => SOCIAL_PLATFORMS.find(p => p.key === platform)?.color || primary;

  return (
    <header>
      <a href="#main-content" className="sr-only z-50 rounded bg-white p-3 text-gray-900 focus:not-sr-only focus:absolute focus:right-2 focus:top-2">
        الانتقال إلى المحتوى
      </a>
      {/* News Ticker */}
      {siteSettings.tickerEnabled && siteSettings.tickerText && (
        <div className="overflow-hidden py-2 text-white" style={{ backgroundColor: primary }}>
          <div className="ticker-track whitespace-nowrap text-sm font-medium" aria-label="آخر الأخبار">
            <span className="mx-4">{siteSettings.tickerText}</span>
            <span className="mx-4" aria-hidden="true">{siteSettings.tickerText}</span>
          </div>
        </div>
      )}

      {/* Logo Section */}
      <div className="bg-white py-6 text-center">
        <div className="mx-auto max-w-3xl px-4">
          {siteSettings.logoImage && !logoError ? (
            <button type="button" onClick={() => navigate('/')} aria-label="العودة إلى الرئيسية">
              <img
                src={siteSettings.logoImage}
                alt={siteSettings.siteName}
                className="mx-auto h-36 w-auto object-contain"
                onError={() => setLogoError(true)}
              />
            </button>
          ) : (
            <button type="button" onClick={() => navigate('/')} aria-label="العودة إلى الرئيسية" className="text-7xl">{siteSettings.siteLogo}</button>
          )}
          <h1
            className="mt-4 text-2xl font-bold leading-tight md:text-4xl"
            style={{ fontFamily: siteSettings.heroFontFamily, color: navColor }}
          >
            {siteSettings.siteName}
          </h1>
          {siteSettings.siteNameEn && (
            <p className="mt-1 text-sm font-bold tracking-widest md:text-base" style={{ color: navColor }}>
              {siteSettings.siteNameEn}
            </p>
          )}

          {/* Social Icons */}
          {enabledSocial.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-4">
              {enabledSocial.map(s => (
                <a
                  key={s.id}
                  href={s.url}
                  target={s.platform === 'email' ? undefined : '_blank'}
                  rel={s.platform === 'email' ? undefined : 'noopener noreferrer'}
                  className="transition-transform hover:scale-125"
                  style={{ color: platformColor(s.platform) }}
                  aria-label={SOCIAL_PLATFORMS.find(p => p.key === s.platform)?.label || s.platform}
                >
                  <SocialIcon type={s.platform} />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Navigation Bar */}
      <nav aria-label="القائمة الرئيسية" style={{ backgroundColor: navColor }} className="sticky top-0 z-40 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          {/* Search button */}
          <button
            onClick={() => setSearchOpen(!searchOpen)}
            className="flex h-14 w-14 items-center justify-center text-white"
            style={{ backgroundColor: primary }}
            title="بحث"
            aria-label="فتح البحث"
            aria-expanded={searchOpen}
            aria-controls="site-search-panel"
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>

          {/* Desktop nav */}
          <div className="hidden flex-1 flex-wrap items-center justify-center gap-2 py-3 md:flex">
            {NAV_ITEMS.map(item => (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`nav-btn-3d ${currentPath === item.path ? 'nav-btn-3d-active' : ''}`}
                aria-current={currentPath === item.path ? 'page' : undefined}
                style={{
                  '--btn-c1': btn1,
                  '--btn-c2': btn2,
                } as React.CSSProperties}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Mobile toggle */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="m-2 flex h-10 w-12 items-center justify-center rounded border-2 md:hidden"
            style={{ borderColor: primary, backgroundColor: menuOpen ? primary : 'transparent' }}
            title="القائمة"
            aria-label="فتح قائمة التنقل"
            aria-expanded={menuOpen}
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>

        {/* Search panel */}
        {searchOpen && (
          <div id="site-search-panel" className="border-t border-white/10 p-4">
            <label htmlFor="site-search-input" className="sr-only">ابحث في الأدباء والمنشورات والمكتبة والأخبار</label>
            <input
              id="site-search-input"
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="ابحث عن أديب أو منشور أو كتاب أو خبر..."
              className="w-full rounded-lg border-none p-3 text-gray-800 outline-none"
              dir="rtl"
              autoFocus
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  setSearchOpen(false);
                  setSearchTerm('');
                }
              }}
            />
            {term && hasResults && (
              <p className="sr-only" role="status" aria-live="polite">
                عُثر على {writerResults.length + pubResults.length + libraryResults.length + newsResults.length} نتيجة.
              </p>
            )}
            {term && hasResults && (
              <div className="mt-2 max-h-72 space-y-1 overflow-y-auto rounded-lg bg-white p-2">
                {writerResults.map(w => (
                  <button
                    key={w.id}
                    onClick={() => { navigate(writerProfilePath(w)); setSearchOpen(false); setSearchTerm(''); }}
                    className="block w-full rounded p-2 text-right text-gray-700 transition-colors hover:bg-gray-100"
                  >
                    👤 <span className="font-bold">{w.name}</span>
                    <span className="mr-2 text-sm text-gray-400">({writerTypeLabel(w.type, w.gender)})</span>
                  </button>
                ))}
                {pubResults.map(p => {
                  const writer = findWriterByName(writers, p.authorName);
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded p-2 text-gray-700 transition-colors hover:bg-gray-100">
                      <button type="button" onClick={() => { navigate('/publications'); setSearchOpen(false); setSearchTerm(''); }} className="min-w-0 text-right">
                        📖 <span className="font-bold">{p.title}</span>
                      </button>
                      {writer
                        ? <button type="button" onClick={() => { navigate(writerProfilePath(writer)); setSearchOpen(false); setSearchTerm(''); }} className="flex-shrink-0 text-sm text-brand-700 hover:underline">— {p.authorName}</button>
                        : <span className="flex-shrink-0 text-sm text-gray-400">— {p.authorName}</span>}
                    </div>
                  );
                })}
                {libraryResults.map(book => {
                  const writer = findWriterByName(writers, book.author);
                  return (
                    <div key={book.id} className="flex items-center justify-between gap-2 rounded p-2 text-gray-700 transition-colors hover:bg-gray-100">
                      <button type="button" onClick={() => { navigate('/library'); setSearchOpen(false); setSearchTerm(''); }} className="min-w-0 text-right">
                        📚 <span className="font-bold">{book.title}</span>
                      </button>
                      {writer
                        ? <button type="button" onClick={() => { navigate(writerProfilePath(writer)); setSearchOpen(false); setSearchTerm(''); }} className="flex-shrink-0 text-sm text-brand-700 hover:underline">— {book.author}</button>
                        : <span className="flex-shrink-0 text-sm text-gray-400">— {book.author}</span>}
                    </div>
                  );
                })}
                {newsResults.map(item => (
                  <button
                    key={item.id}
                    onClick={() => { navigate('/news'); setSearchOpen(false); setSearchTerm(''); }}
                    className="block w-full rounded p-2 text-right text-gray-700 transition-colors hover:bg-gray-100"
                  >
                    📰 <span className="font-bold">{item.title}</span>
                  </button>
                ))}
              </div>
            )}
            {term && !hasResults && (
              <p className="mt-2 text-center text-sm text-white/60" role="status">لا توجد نتائج</p>
            )}
          </div>
        )}

        {/* Mobile nav */}
        {menuOpen && (
          <div className="animate-slideIn space-y-2 p-3 md:hidden">
            {NAV_ITEMS.map(item => (
              <button
                key={item.path}
                onClick={() => { navigate(item.path); setMenuOpen(false); }}
                className={`nav-btn-3d block w-full ${currentPath === item.path ? 'nav-btn-3d-active' : ''}`}
                aria-current={currentPath === item.path ? 'page' : undefined}
                style={{
                  '--btn-c1': btn1,
                  '--btn-c2': btn2,
                } as React.CSSProperties}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </nav>
    </header>
  );
}
