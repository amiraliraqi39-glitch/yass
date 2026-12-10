import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useApp } from '../store';
import { useNavigate } from './Router';
import { FONT_OPTIONS, LITERARY_FONT_OPTIONS, COLOR_OPTIONS, SOCIAL_PLATFORMS, WRITER_TYPES, PUBLICATION_CATEGORIES, FORUM_CATEGORIES } from '../types';
import type { SiteSettings, Writer, Publication, NewsItem, BoardMember, SocialLink, MagazineIssue, LibraryBook, ForumTopic } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { isValidSocialLinkUrl } from '../utils/social-links';
import { findWriterByName, writerTypeLabel } from '../utils/writers';
import { AudioField, DocumentField, ImageField } from './MediaFields';
import { ContentFileLink } from './shared';

type Tab = 'general' | 'submissions' | 'writers' | 'publications' | 'magazine' | 'library' | 'forums' | 'board' | 'news' | 'appearance' | 'social' | 'tools';

export default function AdminPanel() {
  const app = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('general');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const logout = async () => {
    try {
      const saved = await app.toggleAdmin();
      if (!saved) window.alert('تم تسجيل خروجك، لكن تعذر حفظ آخر تغييراتك. راجع اتصال الموقع قبل المتابعة.');
      navigate('/');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'تعذر إنهاء جلسة المشرف.');
    }
  };

  const pendingCount = app.state.submissions.filter(s => s.status === 'pending').length;

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'general', label: 'الإعدادات العامة', icon: '⚙️' },
    { key: 'submissions', label: 'طلبات الأعضاء', icon: '📥' },
    { key: 'writers', label: 'الأدباء', icon: '📚' },
    { key: 'publications', label: 'المنشورات', icon: '📖' },
    { key: 'magazine', label: 'مجلة الاتحاد', icon: '📰' },
    { key: 'library', label: 'المكتبة', icon: '📚' },
    { key: 'forums', label: 'المنتديات', icon: '💬' },
    { key: 'board', label: 'الهيئة الإدارية', icon: '👥' },
    { key: 'news', label: 'الأخبار', icon: '📰' },
    { key: 'appearance', label: 'المظهر', icon: '🎨' },
    { key: 'social', label: 'التواصل', icon: '🔗' },
    { key: 'tools', label: 'أدوات', icon: '🔧' },
  ];
  const tabGroups = [
    { label: 'الإدارة', items: tabs.slice(0, 2) },
    { label: 'المحتوى', items: tabs.slice(2, 9) },
    { label: 'إعدادات الموقع', items: tabs.slice(9) },
  ];
  const activeTabLabel = tabs.find(item => item.key === tab)?.label ?? 'الإعدادات العامة';

  return (
    <div className="admin-panel min-h-screen" dir="rtl">
      {mobileMenuOpen && (
        <button
          type="button"
          className="admin-sidebar-backdrop"
          aria-label="إغلاق قائمة الإدارة"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside className={`admin-sidebar ${mobileMenuOpen ? 'is-open' : ''}`} aria-label="قائمة لوحة الإدارة">
        <div className="admin-sidebar-brand">
          <div className="admin-sidebar-logo">
            {app.state.siteSettings.logoImage
              ? <img src={app.state.siteSettings.logoImage} alt="" />
              : <span aria-hidden="true">{app.state.siteSettings.siteLogo || '📚'}</span>}
          </div>
          <div className="min-w-0 flex-1">
            <p className="admin-sidebar-site-name">{app.state.siteSettings.siteName}</p>
            <p className="admin-sidebar-subtitle">نظام إدارة الموقع</p>
          </div>
          <button type="button" className="admin-sidebar-close" aria-label="إغلاق القائمة" onClick={() => setMobileMenuOpen(false)}>×</button>
        </div>

        <nav className="admin-sidebar-nav">
          {tabGroups.map(group => (
            <section key={group.label} className="admin-sidebar-group">
              <h2>{group.label}</h2>
              <div className="space-y-1">
                {group.items.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    aria-current={tab === item.key ? 'page' : undefined}
                    className={`admin-sidebar-link ${tab === item.key ? 'is-active' : ''}`}
                  >
                    <span className="admin-sidebar-icon" aria-hidden="true">{item.icon}</span>
                    <span className="min-w-0 flex-1">{item.label}</span>
                    {item.key === 'submissions' && pendingCount > 0 && <span className="admin-sidebar-badge">{pendingCount}</span>}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </nav>

        <div className={`admin-sidebar-status is-${app.syncStatus}`}>
          <span className="admin-status-indicator" aria-hidden="true" />
          <div>
            <strong>{app.syncStatus === 'error' ? 'تعذر الحفظ' : app.syncStatus === 'saving' ? 'جارٍ الحفظ' : app.syncStatus === 'loading' ? 'جارٍ الاتصال' : 'حالة الموقع'}</strong>
            <p>{app.syncStatus === 'error' ? 'تحقق من الاتصال وأعد المحاولة.' : app.syncStatus === 'saved' ? 'التغييرات محفوظة' : app.syncStatus === 'local' ? 'وضع التخزين المحلي' : app.syncStatus === 'saving' ? 'يتم حفظ تعديلاتك' : 'جاري تحميل البيانات'}</p>
          </div>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-heading">
            <button
              type="button"
              className="admin-menu-toggle"
              aria-label="فتح قائمة الإدارة"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <span aria-hidden="true">☰</span>
            </button>
            <div>
              <p className="admin-breadcrumb"><span>لوحة الإدارة</span><span aria-hidden="true">/</span><strong>{activeTabLabel}</strong></p>
              <h1>إدارة الموقع</h1>
            </div>
          </div>
          <div className="admin-topbar-actions">
            <button type="button" onClick={() => navigate('/')} className="admin-header-action admin-view-site">🌐 <span>عرض الموقع</span></button>
            <button type="button" onClick={logout} className="admin-header-action admin-header-action-logout">↪ <span>تسجيل الخروج</span></button>
          </div>
        </header>

        <main className="admin-panel-content mx-auto max-w-6xl px-4 py-8">
          <div className={`admin-sync-status mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 ${app.syncStatus === 'error' ? 'bg-red-50 text-red-700' : app.syncMessage ? 'bg-amber-50 text-amber-800' : 'bg-white text-gray-600 shadow-sm'}`} role={app.syncStatus === 'error' ? 'alert' : 'status'}>
            <span>
              {app.syncStatus === 'saving' ? 'جارٍ حفظ التغييرات...' :
                app.syncStatus === 'saved' ? `تم حفظ التغييرات. ${app.syncMessage}` :
                  app.syncStatus === 'loading' ? 'جارٍ الاتصال بمخزن الموقع...' :
                    app.syncStatus === 'local' ? 'تعمل الصفحة بوضع التخزين المحلي.' :
                      `تعذر حفظ التغييرات: ${app.syncMessage}`}
            </span>
            {app.syncStatus === 'error' && (
              <button
                type="button"
                onClick={() => { void app.retrySync().catch(error => window.alert(error instanceof Error ? error.message : 'تعذرت إعادة المحاولة.')); }}
                className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white hover:bg-red-700"
              >
                إعادة المحاولة
              </button>
            )}
          </div>
          {tab === 'general' && <GeneralTab />}
          {tab === 'submissions' && <SubmissionsTab />}
          {tab === 'writers' && <WritersTab />}
          {tab === 'publications' && <PublicationsTab />}
          {tab === 'magazine' && <MagazineTab />}
          {tab === 'library' && <LibraryTab />}
          {tab === 'forums' && <ForumsTab />}
          {tab === 'board' && <BoardTab />}
          {tab === 'news' && <NewsTab />}
          {tab === 'appearance' && <AppearanceTab />}
          {tab === 'social' && <SocialTab />}
          {tab === 'tools' && <ToolsTab />}
        </main>
      </div>
    </div>
  );
}

/* ===== reusable field ===== */
function Field({ label, value, onChange, type = 'text', area, ltr, maxLength }: { label: string; value: string; onChange: (v: string) => void; type?: string; area?: boolean; ltr?: boolean; maxLength?: number }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-700">{label}</label>
      {area ? (
        <textarea value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-lg border p-3" rows={3} dir={ltr ? 'ltr' : 'rtl'} />
      ) : (
        <input type={type} value={value} onChange={e => onChange(e.target.value)} maxLength={maxLength} className="w-full rounded-lg border p-3" dir={ltr ? 'ltr' : 'rtl'} />
      )}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-700">{label}</label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={e => onChange(e.target.value)} className="h-12 w-20 cursor-pointer rounded-lg border" />
        <span className="text-sm text-gray-500">{value}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {COLOR_OPTIONS.map(c => (
          <button key={c.value} onClick={() => onChange(c.value)} title={c.name}
            className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110"
            style={{ backgroundColor: c.value, borderColor: value === c.value ? '#000' : 'transparent' }} />
        ))}
      </div>
    </div>
  );
}

/* ===== General Tab ===== */
function GeneralTab() {
  const { state, updateSiteSettings } = useApp();
  const s = state.siteSettings;
  const up = (k: keyof SiteSettings, v: any) => updateSiteSettings({ ...s, [k]: v });

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">⚙️ الإعدادات العامة</h2>
      <div className="grid gap-6 rounded-xl bg-white p-6 shadow-md md:grid-cols-2">
        <Field label="اسم الموقع" value={s.siteName} onChange={v => up('siteName', v)} />
        <Field label="الاسم بالإنجليزية" value={s.siteNameEn} onChange={v => up('siteNameEn', v)} ltr />
        <Field label="شعار (رمز تعبيري)" value={s.siteLogo} onChange={v => up('siteLogo', v)} />
        <ImageField label="صورة الشعار" value={s.logoImage} onChange={v => up('logoImage', v)} />
        <ImageField label="صورة الغلاف" value={s.coverImage} onChange={v => up('coverImage', v)} />
        <Field label="الرابط الرسمي للموقع" value={s.officialUrl} onChange={v => up('officialUrl', v)} ltr />
        <div className="md:col-span-2"><Field label="وصف الموقع" value={s.siteDescription} onChange={v => up('siteDescription', v)} area /></div>
        <div className="md:col-span-2"><Field label="نبذة (من نحن)" value={s.aboutText} onChange={v => up('aboutText', v)} area /></div>
        <Field label="البريد الإلكتروني" value={s.contactEmail} onChange={v => up('contactEmail', v)} ltr />
        <Field label="رقم الهاتف" value={s.contactPhone} onChange={v => up('contactPhone', v)} ltr />
        <Field label="العنوان" value={s.contactAddress} onChange={v => up('contactAddress', v)} />
        <Field label="نص التذييل" value={s.footerText} onChange={v => up('footerText', v)} />
        <div>
          <label className="mb-1 block text-sm font-bold text-gray-700">نوع الخط الرئيسي</label>
          <select value={s.heroFontFamily} onChange={e => up('heroFontFamily', e.target.value)} className="w-full rounded-lg border p-3">
            {FONT_OPTIONS.map(f => <option key={f.family} value={f.family}>{f.name}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
          <input type="checkbox" checked={s.showFooter} onChange={e => up('showFooter', e.target.checked)} className="h-5 w-5" />
          إظهار التذييل
        </label>
      </div>

      <h3 className="text-xl font-bold text-gray-800">📢 الشريط الإخباري</h3>
      <div className="space-y-4 rounded-xl bg-white p-6 shadow-md">
        <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
          <input type="checkbox" checked={s.tickerEnabled} onChange={e => up('tickerEnabled', e.target.checked)} className="h-5 w-5" />
          تفعيل الشريط الإخباري المتحرك
        </label>
        <Field label="نص الشريط (افصل بـ •)" value={s.tickerText} onChange={v => up('tickerText', v)} area />
      </div>
    </div>
  );
}

/* ===== Submissions Tab ===== */
const TARGET_LABELS_AR: Record<string, string> = {
  publications: 'المنشورات الأدبية',
  library: 'المكتبة',
  magazine: 'مجلة الاتحاد',
};

function SubmissionsTab() {
  const { state, approveSubmission, rejectSubmission, deleteSubmission } = useApp();
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');

  const filtered = filter === 'all' ? state.submissions : state.submissions.filter(s => s.status === filter);

  const statusBadge = (status: string) => {
    if (status === 'approved') return <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">✓ تمت الموافقة</span>;
    if (status === 'rejected') return <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">✕ مرفوض</span>;
    return <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-bold text-yellow-700">⏳ بانتظار</span>;
  };

  const tabs: { key: typeof filter; label: string }[] = [
    { key: 'pending', label: 'بانتظار الموافقة' },
    { key: 'approved', label: 'مقبولة' },
    { key: 'rejected', label: 'مرفوضة' },
    { key: 'all', label: 'الكل' },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold text-gray-800">📥 طلبات الأعضاء ({state.submissions.length})</h2>
      <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-700">
        الأعمال التي يرسلها الأدباء وأعضاء الهيئة الإدارية. عند الموافقة تُضاف تلقائياً إلى القسم المختار.
      </p>

      <div className="flex flex-wrap gap-2">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${filter === t.key ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center text-gray-400">
          لا توجد طلبات في هذه القائمة
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(s => (
            <div key={s.id} className="rounded-xl bg-white p-5 shadow-md">
              <div className="flex flex-col gap-4 md:flex-row">
                {s.coverImage && (
                  <img src={s.coverImage} alt={s.title} className="h-32 w-24 flex-shrink-0 rounded-lg object-cover" />
                )}
                <div className="flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-lg font-bold text-gray-800">{s.title}</h3>
                    {statusBadge(s.status)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-500">
                    <span className="rounded bg-gray-100 px-2 py-0.5">👤 {s.submitterName}</span>
                    <span className="rounded bg-gray-100 px-2 py-0.5">{s.submitterRole === 'writer' ? 'أديب' : 'عضو هيئة'}</span>
                    <span className="rounded bg-brand-100 px-2 py-0.5 text-brand-700">→ {TARGET_LABELS_AR[s.target]}</span>
                    <span className="rounded bg-gray-100 px-2 py-0.5">{s.category}</span>
                    <span>📅 {s.date}</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-600">✍ المؤلف: {s.author} {s.year && `• ${s.year}`}</p>
                  {s.description && <p className="mt-2 text-sm text-gray-500">{s.description}</p>}
                  {s.pdfUrl && <ContentFileLink href={s.pdfUrl} label="عرض الملف" className="mt-2 inline-flex items-center gap-1 text-sm text-brand-600 hover:underline" />}
                  {s.audioUrl && <audio controls preload="none" src={s.audioUrl} className="mt-3 w-full">متصفحك لا يدعم تشغيل الصوت.</audio>}
                  {s.status === 'rejected' && s.adminNote && (
                    <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-600">📝 سبب الرفض: {s.adminNote}</p>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {s.status === 'pending' && (
                      <>
                        <button onClick={() => approveSubmission(s.id)} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white hover:bg-green-700">✓ موافقة ونشر</button>
                        <button onClick={() => { const note = prompt('سبب الرفض (اختياري):') || 'لم يُقبل'; rejectSubmission(s.id, note); }} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-white hover:bg-orange-600">✕ رفض</button>
                      </>
                    )}
                    <button onClick={() => { if (confirm('حذف هذا الطلب نهائياً؟')) deleteSubmission(s.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-bold text-white hover:bg-red-600">🗑️ حذف الطلب</button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===== Writers Tab ===== */
function WritersTab() {
  const { state, addWriter, updateWriter, deleteWriter } = useApp();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">📚 إدارة الأدباء ({state.writers.length})</h2>
        <button onClick={addWriter} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة أديب</button>
      </div>
      {state.writers.map((w: Writer) => (
        <div key={w.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
          <Field label="الاسم" value={w.name} onChange={v => updateWriter(w.id, { name: v })} />
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">التخصص</label>
            <select value={w.type} onChange={e => updateWriter(w.id, { type: e.target.value })} className="w-full rounded-lg border p-3">
              {WRITER_TYPES.map(t => <option key={t} value={t}>{writerTypeLabel(t, w.gender)}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">الصيغة</label>
            <select
              value={w.gender ?? 'unspecified'}
              onChange={e => updateWriter(w.id, {
                gender: e.target.value === 'female' ? 'female' : e.target.value === 'male' ? 'male' : 'unspecified',
              })}
              className="w-full rounded-lg border p-3"
            >
              <option value="unspecified">غير محدد</option>
              <option value="male">مذكر</option>
              <option value="female">مؤنث</option>
            </select>
          </div>
          <ImageField label="الصورة" value={w.image} onChange={v => updateWriter(w.id, { image: v })} />
          <Field label="سنة الميلاد" value={w.birthYear} onChange={v => updateWriter(w.id, { birthYear: v })} />
          <div className="md:col-span-2"><Field label="نبذة" value={w.bio} onChange={v => updateWriter(w.id, { bio: v })} area /></div>
          <div className="md:col-span-2 rounded-lg bg-brand-50 p-3">
            <p className="mb-2 text-sm font-bold text-brand-700">🔑 بيانات دخول الأديب (لإضافة أعماله)</p>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="اسم المستخدم" value={w.username} onChange={v => updateWriter(w.id, { username: v })} ltr maxLength={64} />
              <Field label="رمز الدخول (لا يمكن استعادته بعد التحديث)" value={w.accessCode} onChange={v => updateWriter(w.id, { accessCode: v })} ltr maxLength={128} />
            </div>
            {w.hasAccessCode && !w.accessCode && <p className="mt-2 text-xs text-gray-600">يوجد رمز محفوظ. اكتب رمزًا جديدًا لتغييره؛ الرمز الحالي لا يُعرض ولا يُخزّن كنص صريح.</p>}
          </div>
          <div className="md:col-span-2 text-left">
            <button onClick={() => { if (confirm(`حذف ${w.name}؟`)) deleteWriter(w.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ===== Publications Tab ===== */
function PublicationsTab() {
  const { state, addPublication, updatePublication, deletePublication } = useApp();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">📖 إدارة المنشورات ({state.publications.length})</h2>
        <button onClick={addPublication} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة منشور</button>
      </div>
      {state.publications.map((p: Publication) => {
        const writer = findWriterByName(state.writers, p.authorName);
        return (
          <div key={p.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
            <Field label="العنوان" value={p.title} onChange={v => updatePublication(p.id, { title: v })} />
            <Field label="اسم المؤلف" value={p.authorName} onChange={v => updatePublication(p.id, { authorName: v })} />
            <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">نوع المؤلف</label>
              <select value={p.authorType} onChange={e => updatePublication(p.id, { authorType: e.target.value })} className="w-full rounded-lg border p-3">
                {WRITER_TYPES.map(t => <option key={t} value={t}>{writerTypeLabel(t, writer?.gender)}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">التصنيف</label>
              <select value={p.category} onChange={e => updatePublication(p.id, { category: e.target.value })} className="w-full rounded-lg border p-3">
                {PUBLICATION_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <ImageField label="صورة الغلاف" value={p.coverImage} onChange={v => updatePublication(p.id, { coverImage: v })} />
            <DocumentField label="ملف المنشور" value={p.pdfUrl} onChange={v => updatePublication(p.id, { pdfUrl: v })} />
            <Field label="السنة" value={p.year} onChange={v => updatePublication(p.id, { year: v })} />
            <div className="md:col-span-2"><Field label="الوصف" value={p.description} onChange={v => updatePublication(p.id, { description: v })} area /></div>
            <div className="md:col-span-2 text-left">
              <button onClick={() => { if (confirm(`حذف ${p.title}؟`)) deletePublication(p.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ===== Board Tab ===== */
function BoardTab() {
  const { state, addBoardMember, updateBoardMember, deleteBoardMember } = useApp();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">👥 الهيئة الإدارية ({state.board.length})</h2>
        <button onClick={addBoardMember} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة عضو</button>
      </div>
      {state.board.map((m: BoardMember) => (
        <div key={m.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
          <Field label="الاسم" value={m.name} onChange={v => updateBoardMember(m.id, { name: v })} />
          <Field label="المنصب" value={m.position} onChange={v => updateBoardMember(m.id, { position: v })} />
          <ImageField label="الصورة" value={m.image} onChange={v => updateBoardMember(m.id, { image: v })} />
          <div className="md:col-span-2"><Field label="نبذة" value={m.bio} onChange={v => updateBoardMember(m.id, { bio: v })} area /></div>
          <div className="md:col-span-2 rounded-lg bg-brand-50 p-3">
            <p className="mb-2 text-sm font-bold text-brand-700">🔑 بيانات دخول العضو (لإضافة الأعمال لأي قسم)</p>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="اسم المستخدم" value={m.username} onChange={v => updateBoardMember(m.id, { username: v })} ltr maxLength={64} />
              <Field label="رمز الدخول (لا يمكن استعادته بعد التحديث)" value={m.accessCode} onChange={v => updateBoardMember(m.id, { accessCode: v })} ltr maxLength={128} />
            </div>
            {m.hasAccessCode && !m.accessCode && <p className="mt-2 text-xs text-gray-600">يوجد رمز محفوظ. اكتب رمزًا جديدًا لتغييره؛ الرمز الحالي لا يُعرض ولا يُخزّن كنص صريح.</p>}
          </div>
          <div className="md:col-span-2 text-left">
            <button onClick={() => { if (confirm(`حذف ${m.name}؟`)) deleteBoardMember(m.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ===== Magazine Tab ===== */
function MagazineTab() {
  const { state, addMagazine, updateMagazine, deleteMagazine } = useApp();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">📰 مجلة الاتحاد الإلكترونية ({state.magazine.length})</h2>
        <button onClick={addMagazine} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة عدد</button>
      </div>
      {state.magazine.map((m: MagazineIssue) => (
        <div key={m.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
          <Field label="عنوان العدد" value={m.title} onChange={v => updateMagazine(m.id, { title: v })} />
          <Field label="رقم العدد" value={m.issueNumber} onChange={v => updateMagazine(m.id, { issueNumber: v })} />
          <Field label="تاريخ الإصدار" value={m.date} onChange={v => updateMagazine(m.id, { date: v })} type="date" ltr />
          <ImageField label="صورة الغلاف" value={m.coverImage} onChange={v => updateMagazine(m.id, { coverImage: v })} />
          <DocumentField label="ملف العدد" value={m.pdfUrl} onChange={v => updateMagazine(m.id, { pdfUrl: v })} />
          <div className="md:col-span-2"><Field label="الوصف" value={m.description} onChange={v => updateMagazine(m.id, { description: v })} area /></div>
          <div className="md:col-span-2 text-left">
            <button onClick={() => { if (confirm(`حذف ${m.title}؟`)) deleteMagazine(m.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ===== Library Tab ===== */
function LibraryTab() {
  const { state, addLibraryBook, updateLibraryBook, deleteLibraryBook } = useApp();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">📚 المكتبة ({state.library.length})</h2>
        <button onClick={addLibraryBook} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة كتاب</button>
      </div>
      {state.library.map((b: LibraryBook) => (
        <div key={b.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
          <Field label="عنوان المادة" value={b.title} onChange={v => updateLibraryBook(b.id, { title: v })} />
          <Field label={b.audioUrl ? 'المؤلف / المؤدي' : 'المؤلف'} value={b.author} onChange={v => updateLibraryBook(b.id, { author: v })} />
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">التصنيف</label>
            <select value={b.category} onChange={e => updateLibraryBook(b.id, { category: e.target.value })} className="w-full rounded-lg border p-3">
              {PUBLICATION_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <Field label="السنة" value={b.year} onChange={v => updateLibraryBook(b.id, { year: v })} />
          <ImageField label="صورة الغلاف" value={b.coverImage} onChange={v => updateLibraryBook(b.id, { coverImage: v })} />
          <DocumentField label="ملف الكتاب" value={b.pdfUrl} onChange={v => updateLibraryBook(b.id, { pdfUrl: v })} />
          <AudioField label="التسجيل الصوتي (اختياري)" value={b.audioUrl ?? ''} onChange={v => updateLibraryBook(b.id, { audioUrl: v })} />
          <div className="md:col-span-2"><Field label="الوصف" value={b.description} onChange={v => updateLibraryBook(b.id, { description: v })} area /></div>
          <div className="md:col-span-2 text-left">
            <button onClick={() => { if (confirm(`حذف ${b.title}؟`)) deleteLibraryBook(b.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ===== Forums Tab ===== */
function ForumsTab() {
  const { state, addForumTopic, updateForumTopic, deleteForumTopic } = useApp();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">💬 المنتديات ({state.forums.length})</h2>
        <button onClick={addForumTopic} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة موضوع</button>
      </div>
      {state.forums.map((t: ForumTopic) => (
        <div key={t.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
          <Field label="عنوان الموضوع" value={t.title} onChange={v => updateForumTopic(t.id, { title: v })} />
          <Field label="الكاتب" value={t.author} onChange={v => updateForumTopic(t.id, { author: v })} />
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">القسم</label>
            <select value={t.category} onChange={e => updateForumTopic(t.id, { category: e.target.value })} className="w-full rounded-lg border p-3">
              {FORUM_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <Field label="عدد المشاركات" value={String(t.replies)} onChange={v => updateForumTopic(t.id, { replies: parseInt(v) || 0 })} type="number" ltr />
          <Field label="التاريخ" value={t.date} onChange={v => updateForumTopic(t.id, { date: v })} type="date" ltr />
          <ImageField label="صورة مرفقة (اختياري)" value={t.image ?? ''} onChange={v => updateForumTopic(t.id, { image: v })} />
          <DocumentField label="ملف مرفق (اختياري)" value={t.fileUrl ?? ''} onChange={v => updateForumTopic(t.id, { fileUrl: v })} />
          <div className="md:col-span-2"><Field label="المحتوى" value={t.content} onChange={v => updateForumTopic(t.id, { content: v })} area /></div>
          <div className="md:col-span-2 text-left">
            <button onClick={() => { if (confirm(`حذف ${t.title}؟`)) deleteForumTopic(t.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ===== News Tab ===== */
function NewsTab() {
  const { state, addNews, updateNews, deleteNews } = useApp();
  const events = state.news.filter(item => item.kind === 'event' || item.kind === 'contest');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [registrations, setRegistrations] = useState<Array<{
    eventId: string;
    memberId: string;
    eventTitle: string;
    memberName: string;
    memberRole: 'writer' | 'board';
    message: string;
    status: 'pending' | 'accepted' | 'rejected';
    createdAt: string;
  }>>([]);
  const [registrationError, setRegistrationError] = useState('');
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);
  const [registrationsTruncated, setRegistrationsTruncated] = useState(false);
  const registrationRequest = useRef(0);

  const loadRegistrations = async (eventId = selectedEventId) => {
    const requestId = ++registrationRequest.current;
    if (!eventId) {
      setRegistrations([]);
      setRegistrationsTruncated(false);
      setRegistrationError('');
      setLoadingRegistrations(false);
      return;
    }
    setLoadingRegistrations(true);
    setRegistrationError('');
    try {
      const response = await fetch(`/.netlify/functions/event-registrations?eventId=${encodeURIComponent(eventId)}`);
      const result = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(result?.applications)) {
        throw new Error(result?.error ?? 'تعذر تحميل طلبات المشاركة.');
      }
      if (requestId === registrationRequest.current) {
        setRegistrations(result.applications);
        setRegistrationsTruncated(result.truncated === true);
      }
    } catch (error) {
      if (requestId === registrationRequest.current) {
        setRegistrationError(error instanceof Error ? error.message : 'تعذر تحميل طلبات المشاركة.');
      }
    } finally {
      if (requestId === registrationRequest.current) setLoadingRegistrations(false);
    }
  };

  useEffect(() => {
    if (!selectedEventId && events.length) setSelectedEventId(events[0].id);
  }, [selectedEventId, events]);

  useEffect(() => {
    setRegistrations([]);
    setRegistrationsTruncated(false);
    if (selectedEventId) void loadRegistrations(selectedEventId);
  }, [selectedEventId]);

  const reviewRegistration = async (registration: typeof registrations[number], status: 'accepted' | 'rejected') => {
    try {
      const response = await fetch('/.netlify/functions/event-registrations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: registration.eventId, memberId: registration.memberId, status }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? 'تعذر تحديث حالة الطلب.');
      setRegistrations(previous => previous.map(item =>
        item.eventId === registration.eventId && item.memberId === registration.memberId
          ? { ...item, status }
          : item));
      setRegistrationError(result?.auditWarning ? 'تم تحديث حالة الطلب، لكن تعذر تسجيل العملية في سجل الإدارة.' : '');
    } catch (error) {
      setRegistrationError(error instanceof Error ? error.message : 'تعذر تحديث حالة الطلب.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">📰 إدارة الأخبار ({state.news.length})</h2>
        <button onClick={addNews} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة خبر</button>
      </div>
      {state.news.map((n: NewsItem) => (
        <div key={n.id} className="grid gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-2">
          <Field label="العنوان" value={n.title} onChange={v => updateNews(n.id, { title: v })} />
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">نوع المحتوى</label>
            <select value={n.kind ?? 'news'} onChange={e => updateNews(n.id, { kind: e.target.value as NewsItem['kind'] })} className="w-full rounded-lg border p-3">
              <option value="news">خبر</option>
              <option value="event">فعالية</option>
              <option value="contest">مسابقة</option>
            </select>
          </div>
          <Field label="التاريخ" value={n.date} onChange={v => updateNews(n.id, { date: v })} type="date" ltr />
          {n.kind && n.kind !== 'news' && (
            <>
              <Field label="موعد الفعالية" value={n.eventDate ?? ''} onChange={v => updateNews(n.id, { eventDate: v })} type="datetime-local" ltr />
              <Field label="المكان" value={n.location ?? ''} onChange={v => updateNews(n.id, { location: v })} />
              <Field label="آخر موعد للتقديم" value={n.registrationDeadline ?? ''} onChange={v => updateNews(n.id, { registrationDeadline: v })} type="date" ltr />
              <label className="flex items-center gap-2 self-end rounded-lg border p-3 text-sm font-bold text-gray-700">
                <input type="checkbox" checked={Boolean(n.registrationOpen)} onChange={e => updateNews(n.id, { registrationOpen: e.target.checked })} />
                استقبال المشاركات مفتوح
              </label>
            </>
          )}
          <ImageField label="الصورة" value={n.image} onChange={v => updateNews(n.id, { image: v })} />
          <DocumentField label="ملف مرفق (اختياري)" value={n.fileUrl ?? ''} onChange={v => updateNews(n.id, { fileUrl: v })} />
          <div className="md:col-span-2"><Field label="المحتوى" value={n.content} onChange={v => updateNews(n.id, { content: v })} area /></div>
          <div className="md:col-span-2 text-left">
            <button onClick={() => { if (confirm(`حذف ${n.title}؟`)) deleteNews(n.id); }} className="rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️ حذف</button>
          </div>
        </div>
      ))}
      <section className="space-y-3 border-t pt-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xl font-bold text-gray-800">📥 طلبات الفعاليات والمسابقات ({registrations.length})</h3>
          <button type="button" onClick={() => void loadRegistrations()} disabled={loadingRegistrations || !selectedEventId} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-60">
            {loadingRegistrations ? 'جارٍ التحديث...' : 'تحديث'}
          </button>
        </div>
        <label className="block text-sm font-bold text-gray-700">
          الفعالية
          <select value={selectedEventId} onChange={event => setSelectedEventId(event.target.value)} className="mt-1 w-full rounded-lg border p-3">
            <option value="">اختر فعالية أو مسابقة</option>
            {events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
          </select>
        </label>
        {registrationError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{registrationError}</p>}
        {registrationsTruncated && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800" role="status">تجاوز عدد الطلبات 1000 لهذه الفعالية؛ عُرض حتى 1000 طلب.</p>}
        {!selectedEventId ? (
          <p className="rounded-lg bg-white p-4 text-sm text-gray-500">أضف فعالية أو مسابقة لعرض طلبات المشاركة.</p>
        ) : registrations.length === 0 && !registrationError ? (
          <p className="rounded-lg bg-white p-4 text-sm text-gray-500">لا توجد طلبات مشاركة حالياً.</p>
        ) : registrations.map(registration => (
          <article key={`${registration.eventId}:${registration.memberId}`} className="rounded-xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="font-bold text-gray-800">{registration.eventTitle}</h4>
                <p className="mt-1 text-sm text-gray-600">
                  {registration.memberName} · {registration.memberRole === 'writer' ? 'أديب' : 'عضو هيئة'} · {new Date(registration.createdAt).toLocaleString('ar-IQ')}
                </p>
              </div>
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold">
                {registration.status === 'accepted' ? 'مقبول' : registration.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
              </span>
            </div>
            {registration.message && <p className="mt-3 whitespace-pre-wrap text-sm text-gray-700">{registration.message}</p>}
            {registration.status === 'pending' && (
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void reviewRegistration(registration, 'accepted')} className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-green-700">قبول</button>
                <button type="button" onClick={() => void reviewRegistration(registration, 'rejected')} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-red-700">رفض</button>
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}

/* ===== Appearance Tab ===== */
function AppearanceTab() {
  const { state, updateSiteSettings } = useApp();
  const s = state.siteSettings;
  const up = (k: keyof SiteSettings, v: any) => updateSiteSettings({ ...s, [k]: v });
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">🎨 إعدادات المظهر</h2>
      <div className="rounded-xl bg-white p-6 shadow-md">
        <h3 className="mb-2 text-lg font-bold text-gray-800">خط عناوين الكتب والمنشورات الأدبية</h3>
        <p className="mb-4 text-sm leading-6 text-gray-500">اختر خط الرقعة أو الكوفي لعرض عناوين الكتب والقصص والروايات والشعر بوضوح.</p>
        <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
          <div>
            <label htmlFor="literary-font-family" className="mb-1 block text-sm font-bold text-gray-700">الخط المستخدم للعناوين</label>
            <select
              id="literary-font-family"
              value={s.literaryFontFamily}
              onChange={e => up('literaryFontFamily', e.target.value)}
              className="w-full rounded-lg border p-3"
            >
              {LITERARY_FONT_OPTIONS.map(font => (
                <option key={font.family} value={font.family}>{font.name}</option>
              ))}
            </select>
          </div>
          <p className="rounded-lg border border-brand-100 bg-brand-50 p-4 text-center text-2xl font-bold text-brand-800" style={{ fontFamily: s.literaryFontFamily }}>
            عنوان كتاب أدبي
          </p>
        </div>
      </div>
      <div className="grid gap-6 rounded-xl bg-white p-6 shadow-md md:grid-cols-3">
        <ColorField label="لون شريط التنقل (الكحلي)" value={s.navColor} onChange={v => up('navColor', v)} />
        <ColorField label="اللون الأساسي (الأزرق)" value={s.primaryColor} onChange={v => up('primaryColor', v)} />
        <ColorField label="اللون الفيروزي" value={s.tealColor} onChange={v => up('tealColor', v)} />
        <ColorField label="لون التمييز" value={s.accentColor} onChange={v => up('accentColor', v)} />
        <ColorField label="لون خلفية الموقع" value={s.bgColor} onChange={v => up('bgColor', v)} />
        <ColorField label="لون النص" value={s.textColor} onChange={v => up('textColor', v)} />
        <ColorField label="لون خلفية البطاقات" value={s.cardBgColor} onChange={v => up('cardBgColor', v)} />
        <ColorField label="لون أزرار القوائم (حضاري)" value={s.navButtonColor} onChange={v => up('navButtonColor', v)} />
        <ColorField label="لون تدرج الأزرار الثاني" value={s.navButtonColor2} onChange={v => up('navButtonColor2', v)} />
        <div>
          <label className="mb-1 block text-sm font-bold text-gray-700">استدارة زوايا البطاقات</label>
          <input type="range" min="0" max="30" value={s.cardBorderRadius} onChange={e => up('cardBorderRadius', parseInt(e.target.value))} className="w-full" />
          <div className="text-center text-xs text-gray-400">{s.cardBorderRadius}px</div>
        </div>
      </div>

      {/* خلفية الموقع المائية الحضارية */}
      <div className="rounded-xl bg-white p-6 shadow-md">
        <h3 className="mb-4 text-lg font-bold text-gray-800">🖼️ خلفية الموقع المائية الحضارية</h3>
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
              <input type="checkbox" checked={s.bgPatternEnabled} onChange={e => up('bgPatternEnabled', e.target.checked)} className="h-5 w-5 rounded" />
              تفعيل الخلفية الحضارية
            </label>
            <p className="mt-2 text-xs text-gray-400">عند التفعيل تظهر خلفية مائية بطراز حضاري خلف صفحات الموقع.</p>
          </div>
          <ImageField label="صورة الخلفية" value={s.bgImage} onChange={v => up('bgImage', v)} />
        </div>
        {s.bgPatternEnabled && s.bgImage && (
          <div className="mt-4 overflow-hidden rounded-lg border">
            <img src={s.bgImage} alt="معاينة الخلفية" className="h-40 w-full object-cover" />
          </div>
        )}
      </div>
    </div>
  );
}

/* ===== Social Tab ===== */
function SocialTab() {
  const { state, updateSiteSettings } = useApp();
  const s = state.siteSettings;
  const social = Array.isArray(s.social)
    ? s.social.filter(link => link
      && typeof link.id === 'string'
      && typeof link.platform === 'string'
      && typeof link.url === 'string'
      && typeof link.enabled === 'boolean')
    : [];
  const [linkDrafts, setLinkDrafts] = useState<Record<string, { platform: string; url: string }>>({});
  const [linkErrors, setLinkErrors] = useState<Record<string, string>>({});

  const updateLink = (id: string, data: Partial<SocialLink>) => {
    updateSiteSettings({ ...s, social: social.map(l => l.id === id ? { ...l, ...data } : l) });
  };
  const addLink = () => {
    updateSiteSettings({ ...s, social: [...social, { id: uuidv4(), platform: 'facebook', url: '', enabled: true }] });
  };
  const deleteLink = (id: string) => {
    updateSiteSettings({ ...s, social: social.filter(l => l.id !== id) });
    setLinkDrafts(previous => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setLinkErrors(previous => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  };
  const saveLink = (link: SocialLink) => {
    const draft = linkDrafts[link.id] ?? { platform: link.platform, url: link.url };
    const url = draft.url.trim();
    if (!isValidSocialLinkUrl(draft.platform, url)) {
      setLinkErrors(previous => ({
        ...previous,
        [link.id]: 'تحقق من اختيار المنصة ومن رابط HTTPS أو عنوان البريد الإلكتروني.',
      }));
      return;
    }
    updateLink(link.id, { ...draft, url });
    setLinkDrafts(previous => {
      const next = { ...previous };
      delete next[link.id];
      return next;
    });
    setLinkErrors(previous => {
      const next = { ...previous };
      delete next[link.id];
      return next;
    });
  };

  const placeholders: Record<string, string> = {
    facebook: 'https://www.facebook.com/...',
    instagram: 'https://www.instagram.com/...',
    twitter: 'https://x.com/...',
    youtube: 'https://www.youtube.com/...',
    telegram: 'https://t.me/...',
    whatsapp: 'https://wa.me/964...',
    email: 'mailto:info@example.com',
    tiktok: 'https://www.tiktok.com/@...',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">🔗 منصات التواصل الاجتماعي</h2>
        <button onClick={addLink} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">➕ إضافة رابط</button>
      </div>
      <p className="text-sm text-gray-500">أضف رابط الحساب الرسمي HTTPS للمنصة المحددة. تُفتح روابط البريد كتطبيق بريد، وتُحفظ التعديلات بعد التحقق منها.</p>
      {social.map(l => {
        const platform = SOCIAL_PLATFORMS.find(p => p.key === l.platform);
        const draft = linkDrafts[l.id] ?? { platform: l.platform, url: l.url };
        return (
          <div key={l.id} className="grid items-end gap-3 rounded-xl bg-white p-4 shadow-md md:grid-cols-[160px_1fr_auto_auto_auto]">
            <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">المنصة</label>
              <select
                value={draft.platform}
                onChange={e => {
                  setLinkDrafts(previous => ({
                    ...previous,
                    [l.id]: { ...draft, platform: e.target.value },
                  }));
                  setLinkErrors(previous => ({ ...previous, [l.id]: '' }));
                }}
                className="w-full rounded-lg border p-3"
              >
                {SOCIAL_PLATFORMS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">الرابط</label>
              <input
                type="text"
                value={draft.url}
                onChange={e => {
                  setLinkDrafts(previous => ({
                    ...previous,
                    [l.id]: { ...draft, url: e.target.value },
                  }));
                  setLinkErrors(previous => ({ ...previous, [l.id]: '' }));
                }}
                className="w-full rounded-lg border p-3"
                dir="ltr"
                aria-invalid={Boolean(linkErrors[l.id])}
                placeholder={placeholders[draft.platform] ?? 'https://...'}
              />
              {linkErrors[l.id] && <p className="mt-1 text-sm text-red-600" role="alert">{linkErrors[l.id]}</p>}
            </div>
            <label className="flex items-center gap-2 pb-3 text-sm font-bold" style={{ color: SOCIAL_PLATFORMS.find(p => p.key === draft.platform)?.color ?? platform?.color }}>
              <input type="checkbox" checked={l.enabled} onChange={e => updateLink(l.id, { enabled: e.target.checked })} className="h-5 w-5" />
              مفعّل
            </label>
            <button type="button" onClick={() => saveLink(l)} className="mb-1 rounded-lg bg-brand-600 px-4 py-2 text-sm text-white hover:bg-brand-700">حفظ الرابط</button>
            <button onClick={() => deleteLink(l.id)} className="mb-1 rounded-lg bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600">🗑️</button>
          </div>
        );
      })}
    </div>
  );
}

/* ===== Tools Tab ===== */
function ToolsTab() {
  const { exportData, importData, resetAll, changeAdminPassword, syncStatus, syncMessage } = useApp();
  const [importText, setImportText] = useState('');
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [cleaningMedia, setCleaningMedia] = useState(false);
  const [mediaCleanupMessage, setMediaCleanupMessage] = useState('');
  const [mfaStatus, setMfaStatus] = useState<'loading' | 'enabled' | 'setup-required' | 'error'>('loading');
  const [auditRecords, setAuditRecords] = useState<Array<{ id: string; action: string; timestamp: string }>>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [storageCounts, setStorageCounts] = useState<{ images: number; files: number; audio: number } | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [storageError, setStorageError] = useState('');

  const loadAudit = async () => {
    setAuditLoading(true);
    setAuditError('');
    try {
      const response = await fetch('/.netlify/functions/admin-audit');
      const result = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(result?.records)) {
        throw new Error(result?.error ?? 'تعذر تحميل سجل الإدارة.');
      }
      setAuditRecords(result.records);
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'تعذر تحميل سجل الإدارة.');
    } finally {
      setAuditLoading(false);
    }
  };

  const loadStorageStatus = async () => {
    setStorageLoading(true);
    setStorageError('');
    try {
      const response = await fetch('/.netlify/functions/admin-storage');
      const result = await response.json().catch(() => null);
      if (!response.ok || !Number.isInteger(result?.images)
        || !Number.isInteger(result?.files) || !Number.isInteger(result?.audio)) {
        throw new Error(result?.error ?? 'تعذر تحميل حالة التخزين.');
      }
      setStorageCounts({ images: result.images, files: result.files, audio: result.audio });
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'تعذر تحميل حالة التخزين.');
    } finally {
      setStorageLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void fetch('/.netlify/functions/admin-auth')
      .then(async response => {
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.error ?? 'تعذر التحقق من إعداد الحماية.');
        return result;
      })
      .then(result => {
        if (active) setMfaStatus(result?.mfaEnabled === true ? 'enabled' : 'setup-required');
      })
      .catch(error => {
        if (active) {
          setMfaStatus('error');
          console.error('Could not load admin MFA status.', error);
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => { void loadAudit(); }, []);
  useEffect(() => { void loadStorageStatus(); }, []);

  const handleExport = () => {
    navigator.clipboard.writeText(exportData()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  const handleDownload = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'basra-writers-backup.json'; a.click();
    URL.revokeObjectURL(url);
  };
  const handleImport = () => {
    const result = importData(importText);
    if (result.success) { setMsg('✓ تم الاستيراد بنجاح'); setImportText(''); }
    else setMsg(`✗ ${result.error ?? 'تعذر التحقق من البيانات'}`);
  };
  const handleMediaCleanup = async () => {
    setCleaningMedia(true);
    setMediaCleanupMessage('');
    try {
      const response = await fetch('/.netlify/functions/media-cleanup', { method: 'POST' });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.cleaned !== true
        || !Number.isInteger(result.deletedImages) || !Number.isInteger(result.deletedFiles)
        || !Number.isInteger(result.deletedAudio)
        || !Number.isInteger(result.skippedLegacy) || typeof result.hasMoreEligible !== 'boolean') {
        throw new Error(result?.error ?? `تعذر تنظيف الملفات (${response.status}).`);
      }
      const skipped = result.skippedLegacy
        ? ` تم الإبقاء على ${result.skippedLegacy} ملف قديم لعدم توفر تاريخ رفع موثوق.`
        : '';
      const more = result.hasMoreEligible ? ' توجد ملفات أخرى؛ شغّل التنظيف مجددًا.' : '';
      setMediaCleanupMessage(
        `حُذفت ${result.deletedImages} صورة و${result.deletedFiles} ملف PDF و${result.deletedAudio} مقطع صوتي غير مرتبط وأقدم من 30 يومًا.${skipped}${more}${result.auditWarning ? ' تعذر تسجيل العملية في سجل الإدارة.' : ''}`,
      );
      void loadAudit();
      void loadStorageStatus();
    } catch (error) {
      setMediaCleanupMessage(error instanceof Error ? error.message : 'تعذر تنظيف الملفات.');
    } finally {
      setCleaningMedia(false);
    }
  };
  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage('');
    if (newPassword !== confirmPassword) {
      setPasswordMessage('كلمتا المرور الجديدتان غير متطابقتين.');
      return;
    }

    setPasswordSaving(true);
    try {
      const result = await changeAdminPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage(result.auditWarning
        ? 'تم تغيير كلمة المرور، لكن تعذر تسجيل العملية في سجل الإدارة.'
        : 'تم تغيير كلمة المرور. استخدم كلمة المرور الجديدة في تسجيل الدخول القادم.');
      void loadAudit();
    } catch (error) {
      setPasswordMessage(error instanceof Error ? error.message : 'تعذر تغيير كلمة المرور.');
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">🔧 أدوات</h2>
      {syncStatus === 'error' && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          تعذر حفظ التغييرات: {syncMessage}
        </p>
      )}
      <div className={`rounded-xl p-4 text-sm ${mfaStatus === 'enabled' ? 'bg-green-50 text-green-800' : mfaStatus === 'error' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`} role={mfaStatus === 'error' ? 'alert' : 'status'}>
        {mfaStatus === 'loading' ? 'جارٍ التحقق من إعداد التحقق الثنائي...' :
          mfaStatus === 'enabled' ? '✓ التحقق الثنائي للمشرف مفعّل.' :
            mfaStatus === 'setup-required' ? 'إعداد التحقق الثنائي مطلوب. سيظهر إعداد تطبيق TOTP عند تسجيل خروجك ثم دخولك مجددًا.' :
              'تعذر قراءة حالة التحقق الثنائي؛ راجع إعدادات Netlify وسجل الوظائف.'}
      </div>

      <div className="rounded-xl bg-white p-6 shadow-md">
        <h3 className="mb-2 text-lg font-bold text-gray-700">🔒 كلمة مرور المشرف</h3>
        <p className="mb-4 text-sm text-gray-600">
          تُستخدم <code dir="ltr">ADMIN_PASSWORD</code> في Netlify للدخول الأول فقط. بعد تغيير كلمة المرور هنا، لن تحتاج إلى تعديل إعدادات Netlify مرة أخرى.
        </p>
        <form onSubmit={handleChangePassword} className="max-w-xl space-y-3">
          <input
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={event => setCurrentPassword(event.target.value)}
            placeholder="كلمة المرور الحالية"
            aria-label="كلمة المرور الحالية"
            maxLength={128}
            required
            className="w-full rounded-lg border p-3"
          />
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={event => setNewPassword(event.target.value)}
            placeholder="كلمة المرور الجديدة (12 حرفًا على الأقل)"
            aria-label="كلمة المرور الجديدة"
            minLength={12}
            maxLength={128}
            required
            className="w-full rounded-lg border p-3"
          />
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
            placeholder="تأكيد كلمة المرور الجديدة"
            aria-label="تأكيد كلمة المرور الجديدة"
            minLength={12}
            maxLength={128}
            required
            className="w-full rounded-lg border p-3"
          />
          <button type="submit" disabled={passwordSaving} className="rounded-lg bg-brand-600 px-6 py-3 text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60">
            {passwordSaving ? 'جارٍ التغيير...' : 'تغيير كلمة المرور'}
          </button>
          {passwordMessage && <p className="text-sm" role="status">{passwordMessage}</p>}
        </form>
      </div>

      <section className="rounded-xl bg-white p-6 shadow-md">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-gray-700">📜 سجل عمليات الإدارة</h3>
          <button type="button" onClick={() => void loadAudit()} disabled={auditLoading} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-60">
            {auditLoading ? 'جارٍ التحديث...' : 'تحديث السجل'}
          </button>
        </div>
        {auditError && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{auditError}</p>}
        {!auditError && auditRecords.length === 0 ? (
          <p className="text-sm text-gray-500">{auditLoading ? 'جارٍ تحميل السجل...' : 'لا توجد عمليات مسجلة بعد.'}</p>
        ) : (
          <ol className="space-y-2">
            {auditRecords.map(record => (
              <li key={record.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-gray-50 p-3 text-sm">
                <span className="font-bold text-gray-700">
                  {record.action === 'admin-login' ? 'تسجيل دخول المشرف' :
                    record.action === 'admin-mfa-enabled' ? 'تفعيل التحقق الثنائي' :
                    record.action === 'admin-password-changed' ? 'تغيير كلمة مرور المشرف' :
                      record.action === 'site-state-saved' ? 'حفظ تغييرات الموقع' :
                        record.action === 'media-cleanup' ? 'تنظيف الوسائط' :
                          record.action === 'event-registration-reviewed' ? 'مراجعة طلب فعالية' : record.action}
                </span>
                <time dateTime={record.timestamp} className="text-gray-500">{new Date(record.timestamp).toLocaleString('ar-IQ')}</time>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-xl bg-white p-6 shadow-md">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-gray-700">📦 حالة ملفات التخزين</h3>
          <button type="button" onClick={() => void loadStorageStatus()} disabled={storageLoading} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-60">
            {storageLoading ? 'جارٍ الفحص...' : 'تحديث'}
          </button>
        </div>
        <p className="mb-3 text-sm text-gray-600">أعداد الملفات المحفوظة في مخازن الصور وPDF والصوت. لا تعرض هذه الأرقام سعة الحساب أو أحجام الملفات.</p>
        {storageError && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{storageError}</p>}
        {storageCounts ? (
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-gray-50 p-3"><dt className="text-sm text-gray-600">الصور</dt><dd className="font-bold">{storageCounts.images}</dd></div>
            <div className="rounded-lg bg-gray-50 p-3"><dt className="text-sm text-gray-600">ملفات PDF</dt><dd className="font-bold">{storageCounts.files}</dd></div>
            <div className="rounded-lg bg-gray-50 p-3"><dt className="text-sm text-gray-600">المقاطع الصوتية</dt><dd className="font-bold">{storageCounts.audio}</dd></div>
          </dl>
        ) : !storageError ? (
          <p className="text-sm text-gray-500">{storageLoading ? 'جارٍ تحميل حالة التخزين...' : 'لا تتوفر بيانات التخزين.'}</p>
        ) : null}
      </section>

      <div className="rounded-xl bg-white p-6 shadow-md">
        <h3 className="mb-2 text-lg font-bold text-gray-700">📤 تصدير / نسخ احتياطي</h3>
        <p className="mb-3 text-sm text-gray-600">تُستثنى أسماء المستخدمين ورموز الدخول من النسخة الاحتياطية. عند استعادة النسخة على الموقع نفسه تبقى بيانات الحسابات المرتبطة بالمعرّفات الحالية؛ في موقع جديد يجب إنشاء رموز دخول جديدة.</p>
        <div className="flex flex-wrap gap-3">
          <button onClick={handleExport} className="rounded-lg bg-brand-600 px-6 py-3 text-white hover:bg-brand-700">{copied ? '✓ تم النسخ' : '📋 نسخ البيانات'}</button>
          <button onClick={handleDownload} className="rounded-lg bg-green-600 px-6 py-3 text-white hover:bg-green-700">💾 تحميل ملف JSON</button>
        </div>
        <div className="mt-5 border-t pt-4">
          <h4 className="mb-2 font-bold text-gray-700">تنظيف الوسائط غير المرتبطة</h4>
          <p className="mb-3 text-sm text-gray-600">يحذف الملفات المرفوعة الجديدة التي لم تعد مرتبطة بمحتوى، بعد مهلة أمان مدتها 30 يومًا. تُحفظ الملفات القديمة التي لا يتوفر لها تاريخ رفع موثوق.</p>
          <button type="button" onClick={handleMediaCleanup} disabled={cleaningMedia} className="rounded-lg bg-gray-700 px-5 py-2 text-sm text-white hover:bg-gray-800 disabled:opacity-60">
            {cleaningMedia ? 'جارٍ الفحص والتنظيف...' : '🧹 فحص وتنظيف الملفات'}
          </button>
          {mediaCleanupMessage && <p className="mt-2 text-sm text-gray-700" role="status">{mediaCleanupMessage}</p>}
        </div>
      </div>

      <div className="rounded-xl bg-white p-6 shadow-md">
        <h3 className="mb-2 text-lg font-bold text-gray-700">📥 استيراد البيانات</h3>
        <textarea value={importText} onChange={e => setImportText(e.target.value)} className="w-full rounded-lg border p-3 font-mono text-sm" rows={5} placeholder='الصق بيانات JSON هنا' dir="ltr" />
        <button onClick={handleImport} className="mt-3 rounded-lg bg-green-600 px-6 py-3 text-white hover:bg-green-700">📥 استيراد</button>
        {msg && <p className="mt-2 text-sm font-bold">{msg}</p>}
      </div>

      <div className="rounded-xl border-2 border-red-200 bg-red-50 p-6 shadow-md">
        <h3 className="mb-2 text-lg font-bold text-red-800">⚠️ إعادة تعيين</h3>
        <p className="mb-4 text-sm text-red-600">سيتم حذف كل البيانات والعودة للإعدادات الافتراضية.</p>
        {resetConfirm ? (
          <div className="flex gap-3">
            <button onClick={() => { resetAll(); setResetConfirm(false); }} className="rounded-lg bg-red-600 px-6 py-3 text-white hover:bg-red-700">نعم، احذف كل شيء</button>
            <button onClick={() => setResetConfirm(false)} className="rounded-lg bg-gray-500 px-6 py-3 text-white hover:bg-gray-600">إلغاء</button>
          </div>
        ) : (
          <button onClick={() => setResetConfirm(true)} className="rounded-lg bg-red-600 px-6 py-3 text-white hover:bg-red-700">🗑️ إعادة تعيين الموقع</button>
        )}
      </div>
    </div>
  );
}
