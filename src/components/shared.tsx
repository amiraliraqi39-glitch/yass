import { useState } from 'react';
import { useApp } from '../store';
import { useNavigate } from './Router';
import { SocialIcon } from './icons';
import { SOCIAL_PLATFORMS } from '../types';
import { isValidSocialLinkUrl } from '../utils/social-links';
import { findWriterByName, writerProfilePath, writerTypeLabel } from '../utils/writers';
import { getFileDisplayInfo } from '../utils/files';
import type { Publication } from '../types';
import type { SavedReadingItem } from '../store';

export function SaveReadingButton({ item }: { item: SavedReadingItem }) {
  const { state, savedReadingItems, readingListStatus, toggleSavedReadingItem } = useApp();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isSaved = savedReadingItems.some(saved => saved.type === item.type && saved.id === item.id);

  if (!state.currentMember) {
    return (
      <button type="button" onClick={() => navigate('/member-login')} className="mt-2 w-full rounded-lg border px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50">
        🔖 دخول الأعضاء للحفظ
      </button>
    );
  }

  const toggle = async () => {
    setSaving(true);
    setError('');
    try {
      await toggleSavedReadingItem(item);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'تعذر تحديث قائمة القراءة.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => { void toggle(); }}
        disabled={saving || readingListStatus !== 'ready'}
        aria-pressed={isSaved}
        className="w-full rounded-lg border px-3 py-2 text-sm font-bold text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? 'جارٍ الحفظ...' : isSaved ? '✓ محفوظ في قائمة القراءة' : '🔖 أضف إلى قائمة القراءة'}
      </button>
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

export function ContentFileLink({ href, label = 'فتح الملف', className = '', style }: {
  href: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const file = getFileDisplayInfo(href);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style}>
      <span aria-hidden="true">{file.icon}</span>
      <span>{label}</span>
      <span className="text-xs opacity-80">({file.label})</span>
    </a>
  );
}

export function ContentImageLink({ src, alt, className = '', imageClassName = '' }: {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
}) {
  const image = <img src={src} alt={alt} loading="lazy" decoding="async" className={imageClassName} />;
  const safeToOpen = /^https?:\/\//i.test(src)
    || (src.startsWith('/') && !src.startsWith('//'))
    || /^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(src);
  if (!safeToOpen) return image;

  return (
    <a href={src} target="_blank" rel="noopener noreferrer" aria-label={`فتح الصورة بالحجم الكامل: ${alt || 'الصورة'}`} className={className}>
      {image}
    </a>
  );
}

export function PublicationCard({ pub }: { pub: Publication }) {
  const { state } = useApp();
  const navigate = useNavigate();
  const { siteSettings } = state;
  const writer = findWriterByName(state.writers, pub.authorName);
  const navColor = siteSettings.navColor || '#65727a';
  const primary = siteSettings.primaryColor || '#8a6c60';

  return (
    <div
      className="group flex flex-col overflow-hidden bg-white shadow-md transition-all hover:shadow-xl"
      style={{ borderRadius: siteSettings.cardBorderRadius }}
    >
      {/* Cover */}
      <div className="relative aspect-[3/4] overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200">
        {pub.coverImage ? (
          <ContentImageLink
            src={pub.coverImage}
            alt={pub.title}
            className="block h-full"
            imageClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center" style={{ backgroundColor: navColor }}>
            <div className="text-5xl">📖</div>
            <p className="mt-3 text-sm font-bold text-white" style={{ fontFamily: siteSettings.literaryFontFamily || siteSettings.heroFontFamily }}>
              {pub.title}
            </p>
          </div>
        )}
        {/* Category badge */}
        <span
          className="absolute right-2 top-2 rounded-full px-3 py-1 text-xs font-bold text-white shadow"
          style={{ backgroundColor: primary }}
        >
          {pub.category}
        </span>
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-lg font-bold leading-tight" style={{ color: navColor, fontFamily: siteSettings.literaryFontFamily || siteSettings.heroFontFamily }}>
          {pub.title}
        </h3>
        <p className="mt-1 text-sm text-gray-600">
          ✍ {writer ? (
            <button type="button" onClick={() => navigate(writerProfilePath(writer))} className="font-semibold text-brand-700 hover:underline">
              {pub.authorName}
            </button>
          ) : pub.authorName} {pub.authorType && <span className="text-gray-400">({writerTypeLabel(pub.authorType, writer?.gender)})</span>}
        </p>
        {pub.description && (
          <p className="mt-2 line-clamp-2 text-sm text-gray-500">{pub.description}</p>
        )}
        <div className="mt-auto pt-3">
          {pub.pdfUrl ? (
            <ContentFileLink
              href={pub.pdfUrl}
              label="فتح العمل"
              className="flex w-full items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: primary }}
            />
          ) : (
            <span className="flex w-full items-center justify-center gap-2 rounded-lg bg-gray-100 py-2 text-sm font-bold text-gray-400">
              لا يوجد ملف
            </span>
          )}
          <SaveReadingButton item={{ type: 'publication', id: pub.id }} />
        </div>
      </div>
    </div>
  );
}

export function SectionTitle({ icon, title, count }: { icon: string; title: string; count?: number }) {
  const { state } = useApp();
  const { siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  return (
    <div className="mb-6 flex items-center justify-center gap-3 text-center">
      <h2
        className="inline-flex items-center gap-2 border-b-4 pb-2 text-2xl font-bold md:text-3xl"
        style={{ color: navColor, borderColor: teal, fontFamily: siteSettings.heroFontFamily }}
      >
        <span>{icon}</span>
        <span>{title}</span>
        {count !== undefined && (
          <span className="rounded-full px-3 py-0.5 text-base text-white" style={{ backgroundColor: teal }}>
            {count}
          </span>
        )}
      </h2>
    </div>
  );
}

export function Footer() {
  const { state } = useApp();
  const { siteSettings } = state;
  const navigate = useNavigate();
  if (!siteSettings.showFooter) return null;

  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const enabledSocial = (Array.isArray(siteSettings.social) ? siteSettings.social : [])
    .filter(s => Boolean(s)
      && typeof s.platform === 'string'
      && typeof s.url === 'string'
      && s.enabled
      && isValidSocialLinkUrl(s.platform, s.url));
  const platformColor = (platform: string) => SOCIAL_PLATFORMS.find(p => p.key === platform)?.color || teal;

  const links = [
    { path: '/writers', label: 'الأدباء' },
    { path: '/publications', label: 'المنشورات الأدبية' },
    { path: '/board', label: 'الهيئة الإدارية' },
    { path: '/news', label: 'الأخبار' },
    { path: '/about', label: 'من نحن' },
    { path: '/contact', label: 'اتصل بنا' },
  ];

  return (
    <footer className="text-white" style={{ backgroundColor: navColor }}>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-8 text-center md:grid-cols-3 md:text-right">
          <div>
            <div className="mb-3 text-3xl">{siteSettings.siteLogo}</div>
            <h3 className="mb-2 text-lg font-bold" style={{ fontFamily: siteSettings.heroFontFamily }}>
              {siteSettings.siteName}
            </h3>
            <p className="text-sm opacity-70">{siteSettings.siteDescription}</p>
            {enabledSocial.length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center gap-3 md:justify-start">
                {enabledSocial.map(s => (
                  <a key={s.id} href={s.url}
                    target={s.platform === 'email' ? undefined : '_blank'}
                    rel={s.platform === 'email' ? undefined : 'noopener noreferrer'}
                    aria-label={SOCIAL_PLATFORMS.find(p => p.key === s.platform)?.label || s.platform}
                    className="transition-transform hover:scale-125" style={{ color: platformColor(s.platform) }}>
                    <SocialIcon type={s.platform} className="h-5 w-5" />
                  </a>
                ))}
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-3 text-lg font-bold" style={{ color: teal }}>روابط سريعة</h3>
            <ul className="space-y-2 text-sm">
              {links.map(l => (
                <li key={l.path}>
                  <button onClick={() => navigate(l.path)} className="opacity-70 transition-opacity hover:opacity-100">
                    {l.label}
                  </button>
                </li>
              ))}
              <li>
                <button onClick={() => navigate('/member-login')} className="font-bold opacity-90 transition-opacity hover:opacity-100" style={{ color: teal }}>
                  ✍️ دخول الأعضاء
                </button>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-lg font-bold" style={{ color: teal }}>تواصل معنا</h3>
            {siteSettings.contactEmail && <p className="text-sm opacity-70">✉️ {siteSettings.contactEmail}</p>}
            {siteSettings.contactPhone && <p className="mt-2 text-sm opacity-70">📞 {siteSettings.contactPhone}</p>}
            {siteSettings.contactAddress && <p className="mt-2 text-sm opacity-70">📍 {siteSettings.contactAddress}</p>}
          </div>
        </div>
        <div className="mt-8 border-t border-white/10 pt-6 text-center text-sm opacity-60">
          <p style={{ fontFamily: siteSettings.heroFontFamily }}>{siteSettings.footerText}</p>
        </div>
      </div>
    </footer>
  );
}
