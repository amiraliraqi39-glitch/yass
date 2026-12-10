import { useState } from 'react';
import { useApp } from '../store';
import { useNavigate } from './Router';

export default function AdminLogin() {
  const { login, state } = useApp();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaStep, setMfaStep] = useState<'password' | 'setup' | 'verify' | 'recovery'>('password');
  const [setupSecret, setSetupSecret] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [usingRecoveryCode, setUsingRecoveryCode] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await login(username, password, mfaCode);
      if (result.authenticated) {
        setUsername('');
        setPassword('');
        setMfaCode('');
        navigate('/admin');
      } else if (result.mfaSetupRequired && result.setupSecret) {
        setMfaStep('setup');
        setSetupSecret(result.setupSecret);
        setError(result.error ?? '');
      } else if (result.mfaSetupComplete && result.recoveryCodes) {
        setMfaStep('recovery');
        setRecoveryCodes(result.recoveryCodes);
        setMfaCode('');
        setError('');
      } else if (result.mfaRequired) {
        setMfaStep('verify');
        setError(result.error ?? 'أدخل رمز التحقق من تطبيق المصادقة.');
      } else {
        setError(result.error ?? 'اسم المستخدم أو كلمة المرور غير صحيحة.');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'تعذر تسجيل الدخول إلى لوحة التحكم.');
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
          <h1 className="text-2xl font-bold text-gray-900">لوحة الإدارة</h1>
          <p className="mt-2 text-sm leading-6 text-gray-500">سجّل الدخول للمتابعة إلى إدارة الموقع</p>
        </header>

        {mfaStep === 'recovery' ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-bold">احفظ رموز الاسترداد الآن</p>
              <p className="mt-1">استخدم كل رمز مرة واحدة إذا فقدت تطبيق المصادقة. لن تظهر هذه الرموز مرة أخرى.</p>
              <div dir="ltr" className="mt-3 grid grid-cols-2 gap-2 rounded bg-white p-3 text-center font-mono">
                {recoveryCodes.map(code => <code key={code}>{code}</code>)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecoveryCodes([]);
                setMfaStep('verify');
              }}
              className="login-submit text-lg"
            >
              حفظت الرموز، متابعة تسجيل الدخول
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-username" className="mb-1 block text-sm font-bold text-gray-700">اسم المستخدم</label>
              <input
                id="admin-username"
                type="text"
                value={username}
                onChange={event => setUsername(event.target.value)}
                className="login-input text-center text-lg"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                maxLength={64}
                autoFocus
                required
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="mb-1 block text-sm font-bold text-gray-700">كلمة المرور</label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="login-input text-center text-lg"
                required
              />
            </div>

            {mfaStep === 'setup' && (
            <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-bold">إعداد التحقق بخطوتين</p>
              <p className="mt-1">أضف المفتاح التالي إلى تطبيق مصادقة يدعم رموز TOTP، ثم أدخل الرمز المكوّن من 6 أرقام. احتفظ بالمفتاح في مكان آمن.</p>
              <code dir="ltr" className="mt-3 block select-all break-all rounded bg-white p-3 text-center font-mono">{setupSecret}</code>
            </div>
            )}
            {mfaStep !== 'password' && (
              <div>
                <label htmlFor="admin-mfa-code" className="mb-1 block text-sm font-bold text-gray-700">
                  {usingRecoveryCode ? 'رمز الاسترداد' : 'رمز التحقق'}
                </label>
                <input
                  id="admin-mfa-code"
                  type="text"
                  inputMode={usingRecoveryCode ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  pattern={usingRecoveryCode ? '[A-Za-z2-7- ]{20,24}' : '[0-9]{6}'}
                  maxLength={usingRecoveryCode ? 24 : 6}
                  value={mfaCode}
                  onChange={event => setMfaCode(usingRecoveryCode
                    ? event.target.value.toUpperCase().replace(/[^A-Z2-7-]/g, '').slice(0, 24)
                    : event.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="login-input text-center text-lg tracking-[0.3em]"
                  required
                />
                {mfaStep === 'verify' && (
                  <button
                    type="button"
                    onClick={() => {
                      setUsingRecoveryCode(value => !value);
                      setMfaCode('');
                    }}
                    className="mt-2 text-sm font-semibold text-brand-700 underline"
                  >
                    {usingRecoveryCode ? 'استخدام تطبيق المصادقة' : 'استخدام رمز استرداد'}
                  </button>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="login-submit text-lg"
            >
              {submitting ? 'جارٍ التحقق...' : mfaStep === 'password' ? 'متابعة الدخول الآمن' : 'تحقق ودخول'}
            </button>
          </form>
        )}

        <div className="mt-5 flex justify-center">
          <button
            onClick={() => navigate('/')}
            className="login-back text-sm"
          >
            ← العودة إلى الموقع
          </button>
        </div>

        <p className="mt-5 border-t border-gray-200 pt-4 text-center text-xs leading-5 text-gray-500">
          دخول مخصص للمشرفين المعتمدين فقط
        </p>
      </section>
    </main>
  );
}
