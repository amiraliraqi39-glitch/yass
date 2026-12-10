import { useState } from 'react';
import { useApp } from '../store';
import { useNavigate } from './Router';

export default function MemberLogin() {
  const { memberLogin, state } = useApp();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (await memberLogin(username, code)) {
        setUsername('');
        setCode('');
        navigate('/member');
      } else {
        setError('اسم المستخدم أو الرمز غير صحيح');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'تعذر تسجيل الدخول.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-screen" dir="rtl">
      <section className="login-card animate-fadeIn">
        <header className="mb-7 text-center">
          <div className="login-mark mx-auto mb-4" aria-hidden="true">
            {state.siteSettings.logoImage
              ? <img src={state.siteSettings.logoImage} alt="" className="h-full w-full rounded-[inherit] object-contain p-1" />
              : <span className="text-3xl" aria-hidden="true">{state.siteSettings.siteLogo || '📚'}</span>}
          </div>
          <p className="login-site-name">{state.siteSettings.siteName}</p>
          {state.siteSettings.siteNameEn && <p className="login-site-name-en">{state.siteSettings.siteNameEn}</p>}
          <h1 className="text-2xl font-bold text-gray-900">دخول الأعضاء</h1>
          <p className="mt-2 text-sm leading-6 text-gray-500">بوابة خاصة بالأدباء وأعضاء الهيئة الإدارية</p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">اسم المستخدم</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="login-input text-center text-lg"
              placeholder="اسم المستخدم"
              autoFocus
              required
              dir="ltr"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">الرمز السري</label>
            <input
              type="password"
              value={code}
              onChange={e => setCode(e.target.value)}
              className="login-input text-center text-lg"
              placeholder="الرمز السري"
              required
              dir="ltr"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-600">{error}</div>
          )}

          <button type="submit" disabled={submitting} className="login-submit text-lg">
            {submitting ? 'جارٍ التحقق...' : 'دخول الأعضاء'}
          </button>
        </form>

        <div className="mt-5 flex justify-center">
          <button onClick={() => navigate('/')} className="login-back text-sm">
            ← العودة إلى الموقع
          </button>
        </div>

        <p className="mt-5 border-t border-gray-200 pt-4 text-center text-xs leading-5 text-gray-500">
          احصل على اسم المستخدم والرمز السري من إدارة الاتحاد
        </p>
      </section>
    </main>
  );
}
