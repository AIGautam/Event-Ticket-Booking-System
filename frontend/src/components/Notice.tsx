import { useApp } from '../context';

export function Notice() {
  const { notice, clearNotice } = useApp();
  if (!notice) return null;
  const success = notice.kind === 'success';
  return (
    <div
      role={success ? 'status' : 'alert'}
      className={`fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-lg items-start gap-3 rounded-lg border p-4 shadow-lg ${
        success ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'
      }`}
    >
      <p className="flex-1 text-sm font-medium">{notice.text}</p>
      <button type="button" className="cursor-pointer text-lg leading-none" aria-label="Dismiss message" onClick={clearNotice}>
        ×
      </button>
    </div>
  );
}
