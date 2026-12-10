import { useState } from 'react';
import { DOCUMENT_UPLOAD_ACCEPT, DOCUMENT_UPLOAD_FORMATS, getFileDisplayInfo } from '../utils/files';

const MAX_UPLOAD_BYTES = 4_000_000;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

async function uploadMedia(endpoint: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(endpoint, { method: 'POST', body: form });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.url !== 'string') {
    throw new Error(result?.error ?? `تعذر رفع الملف (${response.status}).`);
  }
  return result.url;
}

export function ImageField({ label, value, onChange, onUploadStatusChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onUploadStatusChange?: (uploading: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const uploadedImage = value.startsWith('data:image/')
    || value.startsWith('/.netlify/functions/image-upload?key=');

  const handleUpload = async (file?: File) => {
    setError('');
    setMessage('');
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('اختر صورة بصيغة JPG أو PNG أو WebP أو GIF.');
      return;
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      setError('يجب ألا يتجاوز حجم الصورة 4 ميغابايت.');
      return;
    }

    setUploading(true);
    onUploadStatusChange?.(true);
    try {
      const url = await uploadMedia('/.netlify/functions/image-upload', file);
      onChange(url);
      setPreviewFailed(false);
      setMessage('تم رفع الصورة مباشرة إلى الموقع. ستظهر بعد حفظ التعديل؛ وأعمال الأعضاء تنتظر موافقة الإدارة.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'تعذر رفع الصورة.');
    } finally {
      setUploading(false);
      onUploadStatusChange?.(false);
    }
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-700">{label}</label>
      <input
        type="text"
        value={uploadedImage ? '' : value}
        onChange={e => {
          onChange(e.target.value);
          setPreviewFailed(false);
          setError('');
          setMessage('');
        }}
        className="w-full rounded-lg border p-3"
        dir="ltr"
        placeholder="https://..."
      />
      {value && !previewFailed && (
        <img
          src={value}
          alt={`معاينة ${label}`}
          className="mt-2 h-28 w-24 rounded-lg border object-cover"
          onError={() => setPreviewFailed(true)}
        />
      )}
      {previewFailed && <p className="mt-1 text-xs text-gray-500">تعذرت معاينة الصورة من هذا الرابط.</p>}
      {uploadedImage && (
        <button type="button" onClick={() => onChange('')} className="mt-1 block text-xs text-red-600 hover:underline">
          حذف الصورة
        </button>
      )}
      <label className="mt-2 block text-xs text-gray-500">
        أو اختر صورة من جهازك (حتى 4 ميغابايت)
        <input
          type="file"
          accept={IMAGE_TYPES.join(',')}
          disabled={uploading}
          onChange={e => {
            void handleUpload(e.currentTarget.files?.[0]);
            e.currentTarget.value = '';
          }}
          className="mt-1 block w-full text-sm"
        />
      </label>
      {uploading && <p className="mt-1 text-xs text-gray-500" role="status">جارٍ رفع الصورة...</p>}
      {message && <p className="mt-1 text-xs text-green-700" role="status">{message}</p>}
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

export function DocumentField({ label, value, onChange, onUploadStatusChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onUploadStatusChange?: (uploading: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const uploadedFile = value.startsWith('/.netlify/functions/file-upload?key=');
  const fileInfo = value ? getFileDisplayInfo(value) : null;

  const handleUpload = async (file?: File) => {
    setError('');
    setMessage('');
    if (!file) return;
    const extension = file.name.toLowerCase().split('.').pop() ?? '';
    const format = DOCUMENT_UPLOAD_FORMATS[extension];
    if (!format || !format.mimeTypes.includes(file.type.toLowerCase())) {
      setError('اختر PDF أو Word أو EPUB أو TXT أو RTF أو CSV أو XLSX أو PPTX بصيغة صحيحة.');
      return;
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      setError('يجب ألا يتجاوز حجم ملف PDF مقدار 4 ميغابايت.');
      return;
    }

    setUploading(true);
    onUploadStatusChange?.(true);
    try {
      const url = await uploadMedia('/.netlify/functions/file-upload', file);
      onChange(url);
      setMessage('تم رفع الملف. سيفتح مباشرة إذا كان المتصفح يدعم صيغته، وإلا فسيُنزّل عند فتحه.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'تعذر رفع الملف.');
    } finally {
      setUploading(false);
      onUploadStatusChange?.(false);
    }
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-700">{label}</label>
      <input
        type="text"
        value={uploadedFile ? '' : value}
        onChange={e => {
          onChange(e.target.value);
          setError('');
          setMessage('');
        }}
        className="w-full rounded-lg border p-3"
        dir="ltr"
        placeholder="https://... أو ارفع ملف PDF"
      />
      {value && (
        <div className="mt-2 flex items-center gap-3 text-sm">
          <a href={value} target="_blank" rel="noopener noreferrer" className="min-w-0 text-brand-600 hover:underline">
            {fileInfo?.icon} فتح {fileInfo?.label}: {fileInfo?.name}
          </a>
          {uploadedFile && (
            <button type="button" onClick={() => onChange('')} className="text-xs text-red-600 hover:underline">
              حذف الملف
            </button>
          )}
        </div>
      )}
      <label className="mt-2 block text-xs text-gray-500">
        اختر ملفًا أدبيًا من جهازك (حتى 4 ميغابايت): PDF، Word، EPUB، TXT، RTF، CSV، XLSX أو PPTX
        <input
          type="file"
          accept={DOCUMENT_UPLOAD_ACCEPT}
          disabled={uploading}
          onChange={e => {
            void handleUpload(e.currentTarget.files?.[0]);
            e.currentTarget.value = '';
          }}
          className="mt-1 block w-full text-sm"
        />
      </label>
      {uploading && <p className="mt-1 text-xs text-gray-500" role="status">جارٍ رفع الملف...</p>}
      {message && <p className="mt-1 text-xs text-green-700" role="status">{message}</p>}
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const AUDIO_TYPES = ['audio/mpeg', 'audio/ogg', 'audio/wav'];

export function AudioField({ label, value, onChange, onUploadStatusChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onUploadStatusChange?: (uploading: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const uploadedAudio = value.startsWith('/.netlify/functions/audio-upload?key=');

  const handleUpload = async (file?: File) => {
    setError('');
    setMessage('');
    if (!file) return;
    if (!AUDIO_TYPES.includes(file.type)) {
      setError('اختر ملفاً بصيغة MP3 أو OGG أو WAV.');
      return;
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      setError('يجب ألا يتجاوز حجم المقطع الصوتي 4 ميغابايت.');
      return;
    }
    setUploading(true);
    onUploadStatusChange?.(true);
    try {
      onChange(await uploadMedia('/.netlify/functions/audio-upload', file));
      setMessage('تم رفع المقطع الصوتي مباشرة. يظهر للعامة بعد نشره أو موافقة الإدارة.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'تعذر رفع المقطع الصوتي.');
    } finally {
      setUploading(false);
      onUploadStatusChange?.(false);
    }
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-700">{label}</label>
      <input
        type="text"
        value={uploadedAudio ? '' : value}
        onChange={event => { onChange(event.target.value); setError(''); }}
        className="w-full rounded-lg border p-3"
        dir="ltr"
        placeholder="https://... أو ارفع مقطعاً صوتياً"
      />
      {value && (
        <div className="mt-2">
          <audio controls preload="none" className="w-full" src={value}>
            متصفحك لا يدعم تشغيل الصوت.
          </audio>
          {uploadedAudio && (
            <button type="button" onClick={() => onChange('')} className="mt-1 text-xs text-red-600 hover:underline">
              حذف المقطع الصوتي
            </button>
          )}
        </div>
      )}
      <label className="mt-2 block text-xs text-gray-500">
        اختر MP3 أو OGG أو WAV (حتى 4 ميغابايت)
        <input
          type="file"
          accept={AUDIO_TYPES.join(',')}
          disabled={uploading}
          onChange={event => {
            void handleUpload(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
          className="mt-1 block w-full text-sm"
        />
      </label>
      {uploading && <p className="mt-1 text-xs text-gray-500" role="status">جارٍ رفع المقطع الصوتي...</p>}
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
      {message && <p className="mt-1 text-xs text-green-700" role="status">{message}</p>}
    </div>
  );
}
