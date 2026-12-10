import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { useNavigate } from './Router';
import { PUBLICATION_CATEGORIES } from '../types';
import type { SubmissionTarget } from '../types';
import { AudioField, DocumentField, ImageField } from './MediaFields';
import { ContentFileLink, SaveReadingButton } from './shared';
import { writerProfilePath } from '../utils/writers';

interface EventApplication {
  eventId: string;
  eventTitle: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

const TARGET_LABELS: Record<SubmissionTarget, string> = {
  publications: 'المنشورات الأدبية',
  library: 'المكتبة',
  magazine: 'مجلة الاتحاد',
};

const TARGET_PATHS: Record<SubmissionTarget, string> = {
  publications: '/publications',
  library: '/library',
  magazine: '/magazine',
};

export default function MemberPortal() {
  const { state, memberLogout, submitContent, updateOwnSubmission, deleteOwnSubmission, savedReadingItems, readingListStatus } = useApp();
  const navigate = useNavigate();
  const member = state.currentMember;
  const ownWriter = member?.role === 'writer' ? state.writers.find(writer => writer.id === member.id) : undefined;

  const [target, setTarget] = useState<SubmissionTarget>('library');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState(member?.name || '');
  const [category, setCategory] = useState('رواية');
  const [coverImage, setCoverImage] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [description, setDescription] = useState('');
  const [year, setYear] = useState('2026');
  const [done, setDone] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingSubmissionId, setEditingSubmissionId] = useState('');
  const [deletingSubmissionId, setDeletingSubmissionId] = useState('');
  const [uploadsInProgress, setUploadsInProgress] = useState(0);
  const [submitError, setSubmitError] = useState('');
  const [eventApplications, setEventApplications] = useState<EventApplication[]>([]);
  const [eventApplicationsError, setEventApplicationsError] = useState('');

  useEffect(() => {
    let active = true;
    void fetch('/.netlify/functions/event-registrations')
      .then(async response => {
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.error ?? 'تعذر تحميل طلبات الفعاليات.');
        return result;
      })
      .then(result => {
        if (active && Array.isArray(result?.applications)) setEventApplications(result.applications);
      })
      .catch(error => {
        if (active) setEventApplicationsError(error instanceof Error ? error.message : 'تعذر تحميل طلبات الفعاليات.');
      });
    return () => { active = false; };
  }, []);

  if (!member) {
    navigate('/member-login');
    return null;
  }

  const mySubs = state.submissions.filter(s => s.submitterId === member.id);
  const readingEntries = savedReadingItems.flatMap(item => {
    if (item.type === 'publication') {
      const content = state.publications.find(publication => publication.id === item.id);
      return content ? [{ item, title: content.title, author: content.authorName, pdfUrl: content.pdfUrl }] : [];
    }
    const content = state.library.find(book => book.id === item.id);
    return content ? [{ item, title: content.title, author: content.author, pdfUrl: content.pdfUrl }] : [];
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || uploadsInProgress > 0 || submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const content = { target, title, author, category, coverImage, pdfUrl, audioUrl: target === 'library' ? audioUrl : '', description, year };
      if (editingSubmissionId) {
        await updateOwnSubmission(editingSubmissionId, content);
        setDoneMessage('تم تحديث الطلب وإعادته إلى مراجعة الإدارة.');
      } else {
        await submitContent(content);
        setDoneMessage('تم إرسال عملك بنجاح! بانتظار موافقة الإدارة.');
      }
      setEditingSubmissionId('');
      setTarget('library');
      setTitle('');
      setAuthor(member.role === 'writer' ? member.name : '');
      setCoverImage('');
      setPdfUrl('');
      setAudioUrl('');
      setDescription('');
      setYear('2026');
      setDone(true);
      setTimeout(() => setDone(false), 4000);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'تعذر إرسال العمل.');
    } finally {
      setSubmitting(false);
    }
  };

  const editSubmission = (submission: typeof mySubs[number]) => {
    setEditingSubmissionId(submission.id);
    setTarget(submission.target);
    setTitle(submission.title);
    setAuthor(submission.author);
    setCategory(submission.category);
    setCoverImage(submission.coverImage);
    setPdfUrl(submission.pdfUrl);
    setAudioUrl(submission.audioUrl ?? '');
    setDescription(submission.description);
    setYear(submission.year);
    setDone(false);
    setSubmitError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingSubmissionId('');
    setTarget('library');
    setTitle('');
    setAuthor(member.role === 'writer' ? member.name : '');
    setCoverImage('');
    setPdfUrl('');
    setAudioUrl('');
    setDescription('');
    setYear('2026');
    setSubmitError('');
  };

  const removeSubmission = async (id: string) => {
    if (!window.confirm('هل تريد حذف طلبك نهائيًا؟')) return;
    setDeletingSubmissionId(id);
    setSubmitError('');
    try {
      await deleteOwnSubmission(id);
      if (editingSubmissionId === id) cancelEdit();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'تعذر حذف الطلب.');
    } finally {
      setDeletingSubmissionId('');
    }
  };

  const logout = async () => {
    try {
      await memberLogout();
      navigate('/');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'تعذر إنهاء جلسة العضو.');
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'approved') return <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">✓ تمت الموافقة</span>;
    if (status === 'rejected') return <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">✕ مرفوض</span>;
    return <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-bold text-yellow-700">⏳ بانتظار الموافقة</span>;
  };

  return (
    <div className="member-portal min-h-screen" dir="rtl">
      {/* Header */}
      <header className="bg-gradient-to-l from-brand-700 to-brand-900 text-white shadow-lg">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-2xl">✍️</span>
            <div>
              <h1 className="text-lg font-bold">مرحباً، {member.name}</h1>
              <p className="text-sm opacity-80">{member.role === 'writer' ? 'أديب' : 'عضو الهيئة الإدارية'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate('/')} className="rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20">🏠 الموقع</button>
            <button onClick={logout} className="rounded-lg bg-red-600 px-4 py-2 text-sm hover:bg-red-700">🚪 خروج</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {ownWriter && (
          <div className="mb-6 flex justify-end">
            <button type="button" onClick={() => navigate(writerProfilePath(ownWriter))} className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-brand-700 shadow-sm hover:bg-brand-50">
              📚 عرض صفحتي ومؤلفاتي
            </button>
          </div>
        )}
        <div className="grid gap-8 md:grid-cols-2">
          {/* Submit Form */}
          <div>
            <h2 className="mb-4 text-xl font-bold text-gray-800">{editingSubmissionId ? '✏️ تعديل طلب العمل' : '➕ إضافة عمل جديد'}</h2>
            <p className="mb-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-700">
              ارفع الصور والملفات مباشرة من الموقع. لن يظهر العمل للعامة حتى تراجعه الإدارة وتوافق عليه من لوحة المشرف.
            </p>
            {done && (
              <div className="mb-4 rounded-lg bg-green-50 p-3 text-center text-green-700">
                ✓ {doneMessage}
              </div>
            )}
            {submitError && (
              <div className="mb-4 rounded-lg bg-red-50 p-3 text-center text-red-700" role="alert">
                {submitError}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4 rounded-xl bg-white p-5 shadow-md">
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">القسم المستهدف</label>
                <select value={target} onChange={e => setTarget(e.target.value as SubmissionTarget)} className="w-full rounded-lg border p-3">
                  <option value="library">المكتبة</option>
                  <option value="publications">المنشورات الأدبية</option>
                  <option value="magazine">مجلة الاتحاد</option>
                </select>
                {member.role === 'board' && (
                  <p className="mt-1 text-xs text-gray-400">كعضو هيئة إدارية يمكنك الإضافة إلى أي قسم.</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">العنوان *</label>
                <input type="text" value={title} onChange={e => setTitle(e.target.value)} className="w-full rounded-lg border p-3" required dir="rtl" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">اسم المؤلف</label>
                <input
                  type="text"
                  value={member.role === 'writer' ? member.name : author}
                  onChange={e => setAuthor(e.target.value)}
                  readOnly={member.role === 'writer'}
                  className="w-full rounded-lg border p-3 read-only:bg-gray-50 read-only:text-gray-500"
                  dir="rtl"
                />
                {member.role === 'writer' && <p className="mt-1 text-xs text-gray-500">سيُنسب العمل إلى صفحة حسابك تلقائيًا.</p>}
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">التصنيف</label>
                <select value={category} onChange={e => setCategory(e.target.value)} className="w-full rounded-lg border p-3">
                  {PUBLICATION_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <ImageField
                label="صورة الغلاف"
                value={coverImage}
                onChange={setCoverImage}
                onUploadStatusChange={uploading => setUploadsInProgress(count => Math.max(0, count + (uploading ? 1 : -1)))}
              />
              {target === 'library' && (
                <AudioField
                  label="مقطع صوتي للعمل (اختياري)"
                  value={audioUrl}
                  onChange={setAudioUrl}
                  onUploadStatusChange={uploading => setUploadsInProgress(count => Math.max(0, count + (uploading ? 1 : -1)))}
                />
              )}
              <DocumentField
                label="ملف العمل"
                value={pdfUrl}
                onChange={setPdfUrl}
                onUploadStatusChange={uploading => setUploadsInProgress(count => Math.max(0, count + (uploading ? 1 : -1)))}
              />
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">السنة</label>
                <input type="text" value={year} onChange={e => setYear(e.target.value)} className="w-full rounded-lg border p-3" dir="rtl" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">الوصف</label>
                <textarea value={description} onChange={e => setDescription(e.target.value)} className="w-full rounded-lg border p-3" rows={3} dir="rtl" />
              </div>
              <button type="submit" disabled={submitting || uploadsInProgress > 0} className="w-full rounded-lg bg-brand-600 py-3 font-bold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? 'جارٍ الحفظ...' : uploadsInProgress > 0 ? 'انتظر اكتمال رفع الملفات...' : editingSubmissionId ? '💾 حفظ وإعادة الإرسال للمراجعة' : '📤 إرسال للمراجعة'}
              </button>
              {editingSubmissionId && (
                <button type="button" onClick={cancelEdit} className="w-full rounded-lg border py-2 text-sm font-bold text-gray-600 hover:bg-gray-50">
                  إلغاء التعديل
                </button>
              )}
            </form>
          </div>

          {/* My Submissions */}
          <div>
            <h2 className="mb-4 text-xl font-bold text-gray-800">📋 أعمالي المرسلة ({mySubs.length})</h2>
            {mySubs.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-gray-200 p-8 text-center text-gray-400">
                لم ترسل أي عمل بعد
              </div>
            ) : (
              <div className="space-y-3">
                {mySubs.map(s => (
                  <div key={s.id} className="rounded-xl bg-white p-4 shadow-md">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-gray-800">{s.title}</h3>
                      {statusBadge(s.status)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-500">
                      <span className="rounded bg-gray-100 px-2 py-0.5">{TARGET_LABELS[s.target]}</span>
                      <span className="rounded bg-gray-100 px-2 py-0.5">{s.category}</span>
                      <span>📅 {s.date}</span>
                    </div>
                    {s.coverImage && <a href={s.coverImage} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline">🖼️ فتح صورة الغلاف</a>}
                    {s.pdfUrl && <ContentFileLink href={s.pdfUrl} label="فتح الملف المرفق" className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline" />}
                    {s.audioUrl && <audio controls preload="none" src={s.audioUrl} className="mt-2 w-full">متصفحك لا يدعم تشغيل الصوت.</audio>}
                    {s.description && <p className="mt-2 line-clamp-2 text-sm text-gray-500">{s.description}</p>}
                    {s.status === 'rejected' && s.adminNote && (
                      <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-600">📝 ملاحظة الإدارة: {s.adminNote}</p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {s.status === 'approved' ? (
                        <button type="button" onClick={() => navigate(TARGET_PATHS[s.target])} className="rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-bold text-brand-700 hover:bg-brand-100">
                          عرض في {TARGET_LABELS[s.target]}
                        </button>
                      ) : (
                        <>
                          <button type="button" onClick={() => editSubmission(s)} disabled={Boolean(deletingSubmissionId)} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60">
                            تعديل الطلب
                          </button>
                          <button type="button" onClick={() => void removeSubmission(s.id)} disabled={Boolean(deletingSubmissionId)} className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-60">
                            {deletingSubmissionId === s.id ? 'جارٍ الحذف...' : 'حذف الطلب'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <section className="mt-8">
              <h2 className="mb-4 text-xl font-bold text-gray-800">📅 طلبات الفعاليات والمسابقات</h2>
              {eventApplicationsError && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{eventApplicationsError}</p>}
              {eventApplications.length === 0 ? (
                <p className="rounded-lg bg-white p-4 text-sm text-gray-500">لم تتقدم لأي فعالية بعد.</p>
              ) : (
                <div className="space-y-3">
                  {eventApplications.map(application => (
                    <div key={application.eventId} className="rounded-xl bg-white p-4 shadow-sm">
                      <h3 className="font-bold text-gray-800">{application.eventTitle}</h3>
                      <p className="mt-1 text-sm text-gray-500">تاريخ التقديم: {application.createdAt}</p>
                      <p className="mt-2 text-sm font-bold">{application.status === 'accepted' ? 'تم قبول الطلب' : application.status === 'rejected' ? 'لم تتم الموافقة على الطلب' : 'بانتظار مراجعة الإدارة'}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-8">
              <h2 className="mb-4 text-xl font-bold text-gray-800">🔖 قائمة قراءتي</h2>
              {readingListStatus === 'loading' ? (
                <p className="rounded-lg bg-white p-4 text-sm text-gray-500">جارٍ تحميل القائمة...</p>
              ) : readingListStatus === 'error' ? (
                <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700" role="alert">تعذر تحميل قائمة القراءة. حدّث الصفحة وحاول مجددًا.</p>
              ) : readingEntries.length === 0 ? (
                <p className="rounded-lg bg-white p-4 text-sm text-gray-500">لم تحفظ أعمالًا بعد. أضف الأعمال التي تريد قراءتها لاحقًا من صفحات المنشورات أو المكتبة.</p>
              ) : (
                <div className="space-y-3">
                  {readingEntries.map(({ item, title, author, pdfUrl }) => (
                    <div key={`${item.type}:${item.id}`} className="rounded-xl bg-white p-4 shadow-sm">
                      <h3 className="font-bold text-gray-800">{title}</h3>
                      <p className="mt-1 text-sm text-gray-500">{author}</p>
                      {pdfUrl && (
                        <ContentFileLink href={pdfUrl} label="فتح العمل" className="mt-2 inline-flex items-center gap-1 text-sm text-brand-600 hover:underline" />
                      )}
                      <SaveReadingButton item={item} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
