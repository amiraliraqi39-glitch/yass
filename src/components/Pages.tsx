import { useState } from 'react';
import { useApp } from '../store';
import { useNavigate } from './Router';
import Header from './Header';
import { ContentFileLink, ContentImageLink, PublicationCard, SaveReadingButton, SectionTitle, Footer } from './shared';
import { WRITER_TYPES, PUBLICATION_CATEGORIES, FORUM_CATEGORIES } from '../types';
import { findWriterByName, writerProfilePath, writerTypeFilterLabel, writerTypeLabel } from '../utils/writers';

function PageShell({ children }: { children: React.ReactNode }) {
  const { state } = useApp();
  const { siteSettings } = state;
  const useBg = siteSettings.bgPatternEnabled && siteSettings.bgImage;
  const shellStyle: React.CSSProperties = {
    backgroundColor: siteSettings.bgColor,
    color: siteSettings.textColor,
    ...(useBg
      ? {
          backgroundImage: `linear-gradient(to bottom, color-mix(in srgb, ${siteSettings.bgColor} 64%, transparent), color-mix(in srgb, ${siteSettings.bgColor} 74%, transparent)), url(${siteSettings.bgImage})`,
          backgroundAttachment: 'fixed',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }
      : {}),
  };
  return (
    <div className="min-h-screen" style={shellStyle}>
      <Header />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-10">{children}</main>
      <Footer />
    </div>
  );
}

/* ====== صفحة الأدباء ====== */
export function WritersPage() {
  const { state } = useApp();
  const { writers, siteSettings } = state;
  const navigate = useNavigate();
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const [filter, setFilter] = useState('الكل');

  const filtered = filter === 'الكل' ? writers : writers.filter(w => w.type === filter);
  const types = ['الكل', ...WRITER_TYPES];

  return (
    <PageShell>
      <SectionTitle icon="📚" title="الأدباء والأديبات" count={writers.length} />

      {/* Filters */}
      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {types.map(t => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className="rounded-full px-4 py-1.5 text-sm font-bold transition-colors"
            style={filter === t
              ? { backgroundColor: teal, color: '#fff' }
              : { backgroundColor: '#fff', color: navColor, border: `1px solid ${teal}` }}
          >
            {writerTypeFilterLabel(t)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-gray-400">لا يوجد أدباء في هذا التصنيف</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(w => (
            <div
              key={w.id}
              className="flex items-center gap-4 bg-white p-4 shadow-md transition-shadow hover:shadow-lg"
              style={{ borderRadius: siteSettings.cardBorderRadius }}
            >
              <div
                className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-2xl font-bold text-white"
                style={{ backgroundColor: navColor }}
              >
                {w.image ? <img src={w.image} alt={w.name} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : w.name.charAt(0)}
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold" style={{ color: navColor, fontFamily: siteSettings.heroFontFamily }}>
                  <button type="button" onClick={() => navigate(writerProfilePath(w))} className="text-right hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                    {w.name}
                  </button>
                </h3>
                <span className="inline-block rounded-full px-2 py-0.5 text-xs text-white" style={{ backgroundColor: teal }}>
                  {writerTypeLabel(w.type, w.gender)}
                </span>
                {w.bio && <p className="mt-1 line-clamp-2 text-sm text-gray-500">{w.bio}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageShell>
  );
}

export function WriterProfilePage({ writerId }: { writerId: string }) {
  const { state } = useApp();
  const navigate = useNavigate();
  const { siteSettings } = state;
  const writer = state.writers.find(item => item.id === writerId);

  if (!writer) {
    return (
      <PageShell>
        <div className="mx-auto max-w-2xl rounded-xl bg-white p-8 text-center shadow-md">
          <h1 className="text-2xl font-bold text-gray-800">لم يتم العثور على صفحة الأديب</h1>
          <button type="button" onClick={() => navigate('/writers')} className="mt-5 rounded-lg bg-brand-700 px-5 py-2 font-bold text-white hover:bg-brand-800">
            العودة إلى قائمة الأدباء
          </button>
        </div>
      </PageShell>
    );
  }

  const publications = state.publications.filter(item =>
    findWriterByName(state.writers, item.authorName)?.id === writer.id,
  );
  const publicationTitles = new Set(publications.map(item =>
    item.title.normalize('NFKC').replace(/\s+/g, ' ').trim(),
  ));
  const libraryBooks = state.library.filter(book =>
    findWriterByName(state.writers, book.author)?.id === writer.id
      && !publicationTitles.has(book.title.normalize('NFKC').replace(/\s+/g, ' ').trim()),
  );
  const forumTopics = state.forums.filter(topic =>
    findWriterByName(state.writers, topic.author)?.id === writer.id,
  );
  const publicationGroups = Array.from(new Set(publications.map(item => item.category)))
    .map(category => ({
      category,
      works: publications.filter(item => item.category === category),
    }));

  return (
    <PageShell>
      <button type="button" onClick={() => navigate('/writers')} className="mb-6 rounded-lg border border-brand-200 bg-white px-4 py-2 text-sm font-bold text-brand-800 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
        ← العودة إلى الأدباء
      </button>

      <section className="mb-10 flex flex-col items-center gap-6 rounded-2xl border border-white/70 bg-white/90 p-6 text-center shadow-lg sm:flex-row sm:text-right md:p-8">
        <div className="flex h-36 w-36 flex-shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-brand-100 text-5xl font-bold text-brand-800 shadow-lg">
          {writer.image
            ? <ContentImageLink src={writer.image} alt={`صورة ${writer.name}`} className="block h-full w-full" imageClassName="h-full w-full object-cover" />
            : writer.name.trim().charAt(0)}
        </div>
        <div className="flex-1">
          <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-sm font-bold text-brand-800">{writerTypeLabel(writer.type, writer.gender)}</span>
          <h1 className="mt-3 text-3xl font-bold" style={{ color: siteSettings.navColor, fontFamily: siteSettings.heroFontFamily }}>
            {writer.name}
          </h1>
          <p className="mt-1 font-semibold text-gray-500">
            {writer.gender === 'female' ? 'الصفحة الرسمية للأديبة' : writer.gender === 'male' ? 'الصفحة الرسمية للأديب' : 'الصفحة الرسمية للأديب أو الأديبة'}
          </p>
          {writer.birthYear && <p className="mt-2 text-sm text-gray-600">سنة الميلاد: {writer.birthYear}</p>}
          <p className="mt-4 whitespace-pre-wrap leading-8 text-gray-700">
            {writer.bio || `لا تتوفر سيرة تعريفية ${writer.gender === 'female' ? 'لهذه الأديبة' : writer.gender === 'male' ? 'لهذا الأديب' : 'لهذا الأديب أو الأديبة'} حالياً.`}
          </p>
        </div>
      </section>

      <SectionTitle icon="📚🖋️" title="المؤلفات والأعمال الأدبية" count={publications.length + libraryBooks.length} />
      {publications.length === 0 && libraryBooks.length === 0 ? (
        <p className="mb-10 rounded-xl bg-white/80 py-10 text-center text-gray-500">لم تُضف مؤلفات لهذا الأديب بعد.</p>
      ) : (
        <div className="space-y-10">
          {publicationGroups.map(group => (
            <section key={group.category}>
              <h2 className="mb-4 border-r-4 border-brand-500 pr-3 text-xl font-bold text-gray-800">{group.category}</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {group.works.map(publication => <PublicationCard key={publication.id} pub={publication} />)}
              </div>
            </section>
          ))}
          {libraryBooks.length > 0 && (
            <section>
              <h2 className="mb-4 border-r-4 border-brand-500 pr-3 text-xl font-bold text-gray-800">كتب المكتبة</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {libraryBooks.map(book => (
                  <article key={book.id} className="flex gap-4 rounded-xl bg-white p-4 shadow-md">
                    {book.coverImage
                      ? <ContentImageLink src={book.coverImage} alt={`غلاف ${book.title}`} className="block h-28 w-20 flex-shrink-0" imageClassName="h-full w-full rounded-lg object-cover" />
                      : <div className="flex h-28 w-20 flex-shrink-0 items-center justify-center rounded-lg bg-brand-50 text-3xl">📖</div>}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-bold leading-tight" style={{ color: siteSettings.navColor, fontFamily: siteSettings.literaryFontFamily || siteSettings.heroFontFamily }}>{book.title}</h3>
                      <p className="mt-1 text-sm text-gray-500">{book.category}{book.year ? ` · ${book.year}` : ''}</p>
                      {book.description && <p className="mt-2 line-clamp-3 text-sm leading-6 text-gray-600">{book.description}</p>}
                      {book.pdfUrl && <ContentFileLink href={book.pdfUrl} label="قراءة الكتاب" className="mt-2 inline-flex items-center gap-1 font-bold text-brand-700 hover:underline" />}
                      {book.audioUrl && <audio controls preload="none" src={book.audioUrl} className="mt-2 w-full">متصفحك لا يدعم تشغيل الصوت.</audio>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {forumTopics.length > 0 && (
        <section className="mt-10">
          <SectionTitle icon="💬" title="مساهمات المنتدى" count={forumTopics.length} />
          <div className="mx-auto max-w-4xl space-y-4">
            {forumTopics.map(topic => (
              <article key={topic.id} className="rounded-xl bg-white p-5 shadow-md">
                <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
                  <span className="rounded-full bg-brand-100 px-3 py-1 text-brand-800">{topic.category}</span>
                  <span>{topic.date}</span>
                </div>
                {topic.image && <ContentImageLink src={topic.image} alt={topic.title} className="mt-3 block" imageClassName="max-h-96 w-full rounded-lg object-cover" />}
                <h3 className="mt-3 text-lg font-bold" style={{ color: siteSettings.navColor, fontFamily: siteSettings.heroFontFamily }}>{topic.title}</h3>
                {topic.content && <p className="mt-2 whitespace-pre-wrap leading-7 text-gray-700">{topic.content}</p>}
                {topic.fileUrl && <ContentFileLink href={topic.fileUrl} label="فتح الملف المرفق" className="mt-3 inline-flex items-center gap-1 font-bold text-brand-700 hover:underline" />}
                <p className="mt-3 text-sm text-gray-500">💬 {topic.replies} مشاركة</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </PageShell>
  );
}

/* ====== صفحة المنشورات ====== */
export function PublicationsPage() {
  const { state } = useApp();
  const { publications, siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const [filter, setFilter] = useState('الكل');
  const [search, setSearch] = useState('');

  let filtered = filter === 'الكل' ? publications : publications.filter(p => p.category === filter);
  if (search.trim()) {
    filtered = filtered.filter(p => p.title.includes(search) || p.authorName.includes(search));
  }
  const cats = ['الكل', ...PUBLICATION_CATEGORIES];

  return (
    <PageShell>
      <SectionTitle icon="📚🖋️" title="المنشورات الأدبية" count={publications.length} />

      {/* Search */}
      <div className="mb-6 flex justify-center">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="ابحث عن منشور أو مؤلف..."
          className="w-full max-w-md rounded-full border px-5 py-2.5 outline-none focus:ring-2"
          dir="rtl"
        />
      </div>

      {/* Filters */}
      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {cats.map(c => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className="rounded-full px-4 py-1.5 text-sm font-bold transition-colors"
            style={filter === c
              ? { backgroundColor: teal, color: '#fff' }
              : { backgroundColor: '#fff', color: navColor, border: `1px solid ${teal}` }}
          >
            {c}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-gray-400">🚫 لا تتوفر منشورات في هذا التصنيف</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filtered.map(p => <PublicationCard key={p.id} pub={p} />)}
        </div>
      )}
    </PageShell>
  );
}

/* ====== صفحة الهيئة الإدارية ====== */
export function BoardPage() {
  const { state } = useApp();
  const { board, siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';

  return (
    <PageShell>
      <SectionTitle icon="👥" title="الهيئة الإدارية" count={board.length} />
      {board.length === 0 ? (
        <p className="py-12 text-center text-gray-400">لا توجد بيانات</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {board.map(m => (
            <div
              key={m.id}
              className="overflow-hidden bg-white text-center shadow-md transition-shadow hover:shadow-lg"
              style={{ borderRadius: siteSettings.cardBorderRadius }}
            >
              <div className="flex justify-center p-6" style={{ backgroundColor: '#f1f5f9' }}>
                <div
                  className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full text-4xl font-bold text-white shadow-lg"
                  style={{ backgroundColor: navColor }}
                >
                  {m.image ? <img src={m.image} alt={m.name} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : m.name.charAt(0)}
                </div>
              </div>
              <div className="p-5">
                <h3 className="text-xl font-bold" style={{ color: navColor, fontFamily: siteSettings.heroFontFamily }}>
                  {m.name}
                </h3>
                <span className="mt-1 inline-block rounded-full px-3 py-1 text-sm text-white" style={{ backgroundColor: teal }}>
                  {m.position}
                </span>
                {m.bio && <p className="mt-3 text-sm text-gray-500">{m.bio}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageShell>
  );
}

/* ====== صفحة الأخبار ====== */
export function NewsPage() {
  const { state } = useApp();
  const navigate = useNavigate();
  const { news, siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const [applications, setApplications] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [busyEvent, setBusyEvent] = useState('');

  const applyToEvent = async (event: typeof news[number]) => {
    if (!state.currentMember) return;
    setBusyEvent(event.id);
    setMessages(previous => ({ ...previous, [event.id]: '' }));
    try {
      const response = await fetch('/.netlify/functions/event-registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: event.id, message: applications[event.id] ?? '' }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? 'تعذر إرسال طلب المشاركة.');
      setMessages(previous => ({ ...previous, [event.id]: 'تم استلام طلبك، وهو بانتظار مراجعة الإدارة.' }));
      setApplications(previous => ({ ...previous, [event.id]: '' }));
    } catch (error) {
      setMessages(previous => ({
        ...previous,
        [event.id]: error instanceof Error ? error.message : 'تعذر إرسال طلب المشاركة.',
      }));
    } finally {
      setBusyEvent('');
    }
  };

  return (
    <PageShell>
      <SectionTitle icon="📰" title="الأخبار والفعاليات والمسابقات" count={news.length} />
      {news.length === 0 ? (
        <p className="py-12 text-center text-gray-400">لا توجد أخبار حالياً</p>
      ) : (
        <div className="mx-auto max-w-4xl space-y-6">
          {news.map(n => (
            <div
              key={n.id}
              className="overflow-hidden bg-white shadow-md"
              style={{ borderRadius: siteSettings.cardBorderRadius }}
            >
              <div className="flex flex-col md:flex-row">
                {n.image && (
                  <ContentImageLink src={n.image} alt={n.title} className="block" imageClassName="h-48 w-full object-cover md:w-64" />
                )}
                <div className="flex-1 p-6">
                  <p className="text-sm text-gray-400">📅 {n.date}</p>
                  <h3 className="mt-1 text-xl font-bold" style={{ color: navColor, fontFamily: siteSettings.heroFontFamily }}>
                    {n.title}
                  </h3>
                  {n.kind && n.kind !== 'news' && (
                    <div className="mt-2 flex flex-wrap gap-2 text-sm text-gray-600">
                      <span className="rounded-full bg-brand-50 px-3 py-1">{n.kind === 'contest' ? 'مسابقة' : 'فعالية'}</span>
                      {n.eventDate && <span>🗓️ {n.eventDate}</span>}
                      {n.location && <span>📍 {n.location}</span>}
                      {n.registrationDeadline && <span>آخر موعد للتقديم: {n.registrationDeadline}</span>}
                    </div>
                  )}
                  <p className="mt-3 leading-relaxed text-gray-600">{n.content}</p>
                  {n.fileUrl && <ContentFileLink href={n.fileUrl} label="فتح الملف المرفق" className="mt-3 inline-flex items-center gap-1 font-bold text-brand-700 hover:underline" />}
                  {n.kind && n.kind !== 'news' && n.registrationOpen && (
                    <div className="mt-4 border-t pt-4">
                      {state.currentMember ? (
                        <>
                          <label className="mb-2 block text-sm font-bold text-gray-700" htmlFor={`event-message-${n.id}`}>نبذة عن المشاركة (اختياري)</label>
                          <textarea
                            id={`event-message-${n.id}`}
                            value={applications[n.id] ?? ''}
                            onChange={e => setApplications(previous => ({ ...previous, [n.id]: e.target.value.slice(0, 1000) }))}
                            maxLength={1000}
                            rows={3}
                            className="w-full rounded-lg border p-3"
                          />
                          <button
                            type="button"
                            disabled={busyEvent === n.id}
                            onClick={() => void applyToEvent(n)}
                            className="mt-2 rounded-lg bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-700 disabled:opacity-60"
                          >
                            {busyEvent === n.id ? 'جارٍ إرسال الطلب...' : 'التقديم للمشاركة'}
                          </button>
                        </>
                      ) : (
                        <button type="button" onClick={() => navigate('/member-login')} className="text-sm font-bold text-brand-700 hover:underline">
                          سجّل الدخول كعضو للتقديم إلى هذه الفعالية.
                        </button>
                      )}
                      {messages[n.id] && <p className="mt-2 text-sm text-brand-700" role="status">{messages[n.id]}</p>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageShell>
  );
}

/* ====== صفحة مجلة الاتحاد الإلكترونية ====== */
export function MagazinePage() {
  const { state } = useApp();
  const { magazine, siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const primary = siteSettings.primaryColor || '#8a6c60';

  return (
    <PageShell>
      <SectionTitle icon="📰" title="مجلة الاتحاد الإلكترونية" count={magazine.length} />
      {magazine.length === 0 ? (
        <p className="py-12 text-center text-gray-400">لا توجد أعداد منشورة حالياً</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {magazine.map(m => (
            <div
              key={m.id}
              className="group flex flex-col overflow-hidden bg-white shadow-md transition-all hover:shadow-xl"
              style={{ borderRadius: siteSettings.cardBorderRadius }}
            >
              <div className="relative aspect-[3/4] overflow-hidden">
                {m.coverImage ? (
                  <ContentImageLink src={m.coverImage} alt={m.title} className="block h-full" imageClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center" style={{ background: `linear-gradient(135deg, ${navColor}, ${teal})` }}>
                    <div className="text-6xl">📰</div>
                    <p className="mt-4 text-lg font-bold text-white" style={{ fontFamily: siteSettings.heroFontFamily }}>{m.title}</p>
                    {m.issueNumber && <span className="mt-2 rounded-full bg-white/20 px-3 py-1 text-sm text-white">العدد {m.issueNumber}</span>}
                  </div>
                )}
                {m.issueNumber && (
                  <span className="absolute right-2 top-2 rounded-full px-3 py-1 text-xs font-bold text-white shadow" style={{ backgroundColor: primary }}>
                    العدد {m.issueNumber}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-lg font-bold" style={{ color: navColor, fontFamily: siteSettings.heroFontFamily }}>{m.title}</h3>
                {m.date && <p className="mt-1 text-sm text-gray-400">📅 {m.date}</p>}
                {m.description && <p className="mt-2 line-clamp-3 text-sm text-gray-500">{m.description}</p>}
                <div className="mt-auto pt-3">
                  {m.pdfUrl ? (
                    <ContentFileLink href={m.pdfUrl} label="فتح العدد" className="flex w-full items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold text-white transition-opacity hover:opacity-90" style={{ backgroundColor: teal }} />
                  ) : (
                    <span className="block w-full rounded-lg bg-gray-100 py-2 text-center text-sm text-gray-400">قريباً</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageShell>
  );
}

/* ====== صفحة المكتبة ====== */
export function LibraryPage() {
  const { state } = useApp();
  const { library, siteSettings } = state;
  const navigate = useNavigate();
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const primary = siteSettings.primaryColor || '#8a6c60';
  const [filter, setFilter] = useState('الكل');
  const [search, setSearch] = useState('');

  const cats = ['الكل', ...Array.from(new Set(library.map(b => b.category)))];
  let filtered = filter === 'الكل' ? library : library.filter(b => b.category === filter);
  if (search.trim()) filtered = filtered.filter(b => b.title.includes(search) || b.author.includes(search));

  return (
    <PageShell>
      <SectionTitle icon="📚" title="المكتبة" count={library.length} />

      <div className="mb-6 flex justify-center">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="ابحث عن كتاب أو مؤلف..."
          className="w-full max-w-md rounded-full border px-5 py-2.5 outline-none focus:ring-2"
          dir="rtl"
        />
      </div>

      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {cats.map(c => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className="rounded-full px-4 py-1.5 text-sm font-bold transition-colors"
            style={filter === c ? { backgroundColor: teal, color: '#fff' } : { backgroundColor: '#fff', color: navColor, border: `1px solid ${teal}` }}
          >
            {c}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-gray-400">🚫 لا توجد كتب في هذا التصنيف</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filtered.map(b => {
            const writer = findWriterByName(state.writers, b.author);
            return (
            <div key={b.id} className="group flex flex-col overflow-hidden bg-white shadow-md transition-all hover:shadow-xl" style={{ borderRadius: siteSettings.cardBorderRadius }}>
              <div className="relative aspect-[3/4] overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200">
                {b.coverImage ? (
                  <ContentImageLink src={b.coverImage} alt={b.title} className="block h-full" imageClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center" style={{ backgroundColor: navColor }}>
                    <div className="text-5xl">📕</div>
                    <p className="mt-3 text-sm font-bold text-white" style={{ fontFamily: siteSettings.literaryFontFamily || siteSettings.heroFontFamily }}>{b.title}</p>
                  </div>
                )}
                <span className="absolute right-2 top-2 rounded-full px-3 py-1 text-xs font-bold text-white shadow" style={{ backgroundColor: primary }}>{b.category}</span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-lg font-bold leading-tight" style={{ color: navColor, fontFamily: siteSettings.literaryFontFamily || siteSettings.heroFontFamily }}>{b.title}</h3>
                <p className="mt-1 text-sm text-gray-600">✍ {writer ? (
                  <button type="button" onClick={() => navigate(writerProfilePath(writer))} className="font-semibold text-brand-700 hover:underline">
                    {b.author}
                  </button>
                ) : b.author}</p>
                {b.description && <p className="mt-2 line-clamp-2 text-sm text-gray-500">{b.description}</p>}
                <div className="mt-auto pt-3">
                  {b.audioUrl && (
                    <div className="mb-3">
                      <p className="mb-1 text-xs font-bold text-gray-600">🎧 تسجيل صوتي</p>
                      <audio controls preload="none" src={b.audioUrl} className="w-full">
                        متصفحك لا يدعم تشغيل الصوت.
                      </audio>
                    </div>
                  )}
                  {b.pdfUrl ? (
                    <ContentFileLink href={b.pdfUrl} label="فتح / تحميل" className="flex w-full items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold text-white transition-opacity hover:opacity-90" style={{ backgroundColor: teal }} />
                  ) : (
                    <span className="block w-full rounded-lg bg-gray-100 py-2 text-center text-sm text-gray-400">غير متوفر</span>
                  )}
                  <SaveReadingButton item={{ type: 'library', id: b.id }} />
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}

/* ====== صفحة المنتديات ====== */
export function ForumsPage() {
  const { state } = useApp();
  const navigate = useNavigate();
  const { forums, siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const [filter, setFilter] = useState('الكل');

  const cats = ['الكل', ...FORUM_CATEGORIES];
  const filtered = filter === 'الكل' ? forums : forums.filter(t => t.category === filter);

  return (
    <PageShell>
      <SectionTitle icon="💬" title="المنتديات" count={forums.length} />

      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {cats.map(c => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className="rounded-full px-4 py-1.5 text-sm font-bold transition-colors"
            style={filter === c ? { backgroundColor: teal, color: '#fff' } : { backgroundColor: '#fff', color: navColor, border: `1px solid ${teal}` }}
          >
            {c}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-gray-400">لا توجد مواضيع في هذا القسم</p>
      ) : (
        <div className="mx-auto max-w-4xl space-y-4">
          {filtered.map(t => {
            const writer = findWriterByName(state.writers, t.author);
            return (
            <div key={t.id} className="overflow-hidden bg-white p-5 shadow-md transition-shadow hover:shadow-lg" style={{ borderRadius: siteSettings.cardBorderRadius }}>
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full text-xl text-white" style={{ backgroundColor: teal }}>💬</div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full px-2.5 py-0.5 text-xs text-white" style={{ backgroundColor: navColor }}>{t.category}</span>
                    <span className="text-xs text-gray-400">📅 {t.date}</span>
                  </div>
                  {t.image && <ContentImageLink src={t.image} alt={t.title} className="mt-3 block" imageClassName="max-h-96 w-full rounded-lg object-cover" />}
                  <h3 className="mt-2 text-lg font-bold" style={{ color: navColor, fontFamily: siteSettings.heroFontFamily }}>{t.title}</h3>
                  {t.content && (
                    <>
                      <p className="mt-1 line-clamp-2 text-sm text-gray-600">{t.content}</p>
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer font-bold text-brand-700 hover:underline">قراءة الموضوع كاملاً</summary>
                        <p className="mt-2 whitespace-pre-wrap leading-7 text-gray-700">{t.content}</p>
                      </details>
                    </>
                  )}
                  {t.fileUrl && <ContentFileLink href={t.fileUrl} label="فتح الملف المرفق" className="mt-2 inline-flex items-center gap-1 font-bold text-brand-700 hover:underline" />}
                  <div className="mt-3 flex items-center justify-between text-sm text-gray-500">
                    <span>👤 {writer ? (
                      <button type="button" onClick={() => navigate(writerProfilePath(writer))} className="font-semibold text-brand-700 hover:underline">
                        {t.author}
                      </button>
                    ) : t.author || 'عضو'}</span>
                    <span className="flex items-center gap-1">💬 {t.replies} مشاركة</span>
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}

/* ====== صفحة من نحن ====== */
export function AboutPage() {
  const { state } = useApp();
  const { siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';

  return (
    <PageShell>
      <SectionTitle icon="ℹ️" title="من نحن" />
      <div className="mx-auto max-w-3xl">
        <div className="bg-white p-8 shadow-md" style={{ borderRadius: siteSettings.cardBorderRadius }}>
          {siteSettings.logoImage && (
            <img src={siteSettings.logoImage} alt={siteSettings.siteName} loading="lazy" decoding="async" className="mx-auto mb-6 h-32 object-contain" />
          )}
          <h2 className="mb-4 text-center text-2xl font-bold" style={{ color: navColor, fontFamily: siteSettings.heroFontFamily }}>
            {siteSettings.siteName}
          </h2>
          <p className="text-lg leading-loose text-gray-700" style={{ whiteSpace: 'pre-wrap' }}>
            {siteSettings.aboutText}
          </p>
        </div>
      </div>
    </PageShell>
  );
}

/* ====== صفحة اتصل بنا ====== */
export function ContactPage() {
  const { state } = useApp();
  const { siteSettings } = state;
  const navColor = siteSettings.navColor || '#65727a';
  const teal = siteSettings.tealColor || '#68796f';
  const [sent, setSent] = useState(false);

  return (
    <PageShell>
      <SectionTitle icon="✉️" title="اتصل بنا" />
      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        {/* Contact info */}
        <div className="bg-white p-6 shadow-md" style={{ borderRadius: siteSettings.cardBorderRadius }}>
          <h3 className="mb-4 text-xl font-bold" style={{ color: navColor }}>معلومات التواصل</h3>
          <div className="space-y-4">
            {siteSettings.contactEmail && (
              <div className="flex items-center gap-3">
                <span className="text-2xl">✉️</span>
                <div>
                  <p className="text-sm text-gray-400">البريد الإلكتروني</p>
                  <p className="font-bold">{siteSettings.contactEmail}</p>
                </div>
              </div>
            )}
            {siteSettings.contactPhone && (
              <div className="flex items-center gap-3">
                <span className="text-2xl">📞</span>
                <div>
                  <p className="text-sm text-gray-400">الهاتف</p>
                  <p className="font-bold">{siteSettings.contactPhone}</p>
                </div>
              </div>
            )}
            {siteSettings.contactAddress && (
              <div className="flex items-center gap-3">
                <span className="text-2xl">📍</span>
                <div>
                  <p className="text-sm text-gray-400">العنوان</p>
                  <p className="font-bold">{siteSettings.contactAddress}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Contact form (demo) */}
        <div className="bg-white p-6 shadow-md" style={{ borderRadius: siteSettings.cardBorderRadius }}>
          <h3 className="mb-4 text-xl font-bold" style={{ color: navColor }}>أرسل رسالة</h3>
          {sent ? (
            <div className="rounded-lg bg-green-50 p-4 text-center text-green-700">
              ✓ تم استلام رسالتك، شكراً لتواصلك معنا!
            </div>
          ) : (
            <form onSubmit={e => { e.preventDefault(); setSent(true); }} className="space-y-3">
              <input type="text" required placeholder="الاسم" className="w-full rounded-lg border p-3" dir="rtl" />
              <input type="email" required placeholder="البريد الإلكتروني" className="w-full rounded-lg border p-3" dir="rtl" />
              <textarea required placeholder="رسالتك" rows={4} className="w-full rounded-lg border p-3" dir="rtl" />
              <button type="submit" className="w-full rounded-lg py-3 font-bold text-white" style={{ backgroundColor: teal }}>
                إرسال
              </button>
            </form>
          )}
        </div>
      </div>
    </PageShell>
  );
}
