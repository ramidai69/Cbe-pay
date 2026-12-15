'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Delete,
  Download,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { getOwnerApiBaseUrl } from '@/lib/owner-types';

const STORE_PIN = '6969';
const UNLOCK_STORAGE_KEY = 'cbe_download_store_unlocked_v1';

type StoreAppKey = 'cbebirr' | 'messages';

interface StoreApkEntry {
  key: StoreAppKey;
  name: string;
  path: string;
  filename: string;
  accentClass: string;
  btnClass: string;
  fallbackSize: string;
}

interface ApkStatusMeta {
  cbeApkSize?: number;
  msgApkSize?: number;
  cbeVersionName?: string;
  msgVersionName?: string;
  runNumber?: number | null;
  previousRunNumber?: number | null;
}

interface ApkStatusResponse {
  meta?: ApkStatusMeta;
  currentRunNumber?: number | null;
  previousRunNumber?: number | null;
  activeWorkflowRun?: {
    runNumber: number;
    status: string;
  } | null;
}

interface DownloadItemState {
  status: 'downloading' | 'installed' | 'error';
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  message: string;
}

const STORE_APKS: StoreApkEntry[] = [
  {
    key: 'cbebirr',
    name: 'CBEBirr Plus Banking',
    path: '/download/cbebirr',
    filename: 'CBEBirrPlus.apk',
    accentClass: 'bg-[#7a1c7d] text-white',
    btnClass: 'bg-[#7a1c7d] hover:bg-[#8d2391] text-white',
    fallbackSize: '~6.0 MB',
  },
  {
    key: 'messages',
    name: 'CBE Messages',
    path: '/download/messages',
    filename: 'CBEMessages.apk',
    accentClass: 'bg-blue-600 text-white',
    btnClass: 'bg-blue-600 hover:bg-blue-500 text-white',
    fallbackSize: '~2.3 MB',
  },
];

function formatBytes(bytes: number | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DownloadStorePage() {
  const [authReady, setAuthReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);

  const [downloadStates, setDownloadStates] = useState<Record<string, DownloadItemState>>({});
  const [statusData, setStatusData] = useState<ApkStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(UNLOCK_STORAGE_KEY) === '1';
        setUnlocked(saved);
      } catch {}
      setAuthReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const baseUrl = getOwnerApiBaseUrl().replace(/\/$/, '');
      const isNativeOrigin =
        typeof window !== 'undefined' &&
        (window.location.origin.includes('appassets.androidplatform.net') ||
          window.location.protocol === 'file:');
      const url = isNativeOrigin
        ? `${baseUrl}/api/apk-status?t=${Date.now()}`
        : `/api/apk-status?t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as ApkStatusResponse;
        setStatusData(data);
      }
    } catch {
      // Ignore network errors on status check
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    void refreshStatus();
  }, [unlocked, refreshStatus]);

  const submitPinCandidate = useCallback((candidate: string) => {
    if (candidate === STORE_PIN) {
      setPinError(false);
      setPin('');
      try {
        window.localStorage.setItem(UNLOCK_STORAGE_KEY, '1');
      } catch {}
      setUnlocked(true);
      return;
    }
    if (candidate.length >= STORE_PIN.length) {
      setPinError(true);
      window.setTimeout(() => {
        setPin('');
        setPinError(false);
      }, 450);
    }
  }, []);

  const appendDigit = useCallback(
    (d: string) => {
      if (pin.length >= 4) return;
      const next = pin + d;
      setPin(next);
      setPinError(false);
      if (next.length === 4) {
        submitPinCandidate(next);
      }
    },
    [pin, submitPinCandidate]
  );

  const handleBackspace = useCallback(() => {
    setPin((prev) => prev.slice(0, -1));
    setPinError(false);
  }, []);

  useEffect(() => {
    if (!authReady || unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length > 0) {
        submitPinCandidate(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authReady, unlocked, appendDigit, handleBackspace, pin, submitPinCandidate]);

  const handleLock = () => {
    try {
      window.localStorage.removeItem(UNLOCK_STORAGE_KEY);
    } catch {}
    setUnlocked(false);
    setPin('');
    setPinError(false);
  };

  const handleDownloadApk = async (app: StoreApkEntry) => {
    const baseUrl = getOwnerApiBaseUrl().replace(/\/$/, '');
    const isNativeOrigin =
      typeof window !== 'undefined' &&
      (window.location.origin.includes('appassets.androidplatform.net') ||
        window.location.protocol === 'file:');
    const endpoint = isNativeOrigin ? `${baseUrl}${app.path}` : app.path;
    const fullUrl = `${endpoint.startsWith('http') ? endpoint : `${window.location.origin}${endpoint}`}?t=${Date.now()}`;

    // If opened inside Android WebView bridge, delegate external download directly
    const w = window as unknown as {
      Android?: { openExternalUrl?: (url: string) => boolean };
    };
    if (isNativeOrigin && w.Android?.openExternalUrl) {
      w.Android.openExternalUrl(fullUrl);
      return;
    }

    setDownloadStates((prev) => ({
      ...prev,
      [app.key]: {
        status: 'downloading',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: 'Downloading APK...',
      },
    }));

    try {
      const res = await fetch(`${endpoint}?t=${Date.now()}`, { cache: 'no-store' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.startsWith('text/') || contentType.includes('application/json')) {
        throw new Error(`HTTP ${res.status}`);
      }

      const headerLen = Number(res.headers.get('content-length') || '0');
      const totalBytes = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0;

      let blob: Blob;
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks: BlobPart[] = [];
        let received = 0;
        let lastUiMs = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const now = Date.now();
            if (now - lastUiMs >= 120) {
              lastUiMs = now;
              const pct = totalBytes > 0 ? Math.min(99, Math.round((received * 100) / totalBytes)) : 0;
              setDownloadStates((prev) => ({
                ...prev,
                [app.key]: {
                  status: 'downloading',
                  progress: pct,
                  downloadedBytes: received,
                  totalBytes,
                  message: 'Downloading APK...',
                },
              }));
            }
          }
        }
        blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
      } else {
        const buf = await res.arrayBuffer();
        blob = new Blob([buf], { type: 'application/vnd.android.package-archive' });
      }

      const objUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = app.filename;
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        if (document.body.contains(a)) document.body.removeChild(a);
        window.URL.revokeObjectURL(objUrl);
      }, 1500);

      setDownloadStates((prev) => ({
        ...prev,
        [app.key]: {
          status: 'installed',
          progress: 100,
          downloadedBytes: blob.size,
          totalBytes: blob.size,
          message: 'Saved APK',
        },
      }));
    } catch (err) {
      setDownloadStates((prev) => ({
        ...prev,
        [app.key]: {
          status: 'error',
          progress: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: err instanceof Error ? err.message : 'Download failed',
        },
      }));
    }
  };

  const currentRun = statusData?.currentRunNumber ?? statusData?.meta?.runNumber ?? null;
  const previousRun =
    statusData?.previousRunNumber ??
    statusData?.meta?.previousRunNumber ??
    (currentRun && currentRun > 1 ? currentRun - 1 : null);

  const getExpectedSize = (key: StoreAppKey, fallback: string) => {
    const m = statusData?.meta;
    if (!m) return fallback;
    if (key === 'cbebirr') return formatBytes(m.cbeApkSize) || fallback;
    if (key === 'messages') return formatBytes(m.msgApkSize) || fallback;
    return fallback;
  };

  const getServerVersion = (key: StoreAppKey) => {
    const m = statusData?.meta;
    if (!m) return '';
    if (key === 'cbebirr' && m.cbeVersionName) return `v${m.cbeVersionName}`;
    if (key === 'messages' && (m.msgVersionName || currentRun)) {
      return `v${m.msgVersionName || `1.2.${currentRun}`}`;
    }
    return '';
  };

  if (!authReady) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-[#170922] via-[#120d1f] to-[#090d16] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-[#170922] via-[#120d1f] to-[#090d16] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-[#101624]/95 border border-white/15 p-6 shadow-2xl space-y-6">
          <div className="flex flex-col items-center text-center gap-2.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center">
              <Lock className="w-5 h-5 text-emerald-300" />
            </div>
            <h1 className="text-lg font-bold text-white tracking-tight">CBE App Store</h1>
          </div>

          <div className="flex items-center justify-center gap-3 py-1">
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < pin.length;
              return (
                <div
                  key={idx}
                  className={`w-11 h-12 rounded-xl border flex items-center justify-center transition-all ${
                    pinError
                      ? 'border-rose-400 bg-rose-500/20'
                      : filled
                        ? 'border-emerald-400 bg-emerald-500/20'
                        : 'border-white/15 bg-white/[0.04]'
                  }`}
                >
                  <div
                    className={`w-3 h-3 rounded-full transition-all ${
                      pinError
                        ? 'bg-rose-400'
                        : filled
                          ? 'bg-emerald-300 scale-100'
                          : 'bg-white/20 scale-75'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {pinError && (
            <p className="text-center text-xs font-semibold text-rose-300">Incorrect PIN</p>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                className="h-14 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] active:scale-95 border border-white/10 text-xl font-bold text-white transition cursor-pointer"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setPinError(false);
              }}
              className="h-14 rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 border border-white/10 text-xs font-semibold text-slate-300 transition cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              className="h-14 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] active:scale-95 border border-white/10 text-xl font-bold text-white transition cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Backspace"
              className="h-14 rounded-2xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 border border-white/10 flex items-center justify-center text-slate-200 transition cursor-pointer"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#070b14] text-white flex items-start sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg min-h-[100dvh] sm:min-h-0 sm:max-h-[92dvh] sm:rounded-3xl bg-[#101624] border-0 sm:border sm:border-white/15 shadow-2xl flex flex-col overflow-hidden">
        <div className="shrink-0 bg-gradient-to-r from-[#172135] to-[#1e1233] px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h1 className="text-sm font-bold text-white truncate">CBE App Store</h1>
              {currentRun !== null && (
                <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 px-2 py-0.5 rounded-md tabular-nums">
                  {previousRun ? `#${previousRun} → #${currentRun}` : `Update #${currentRun}`}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={loadingStatus}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer disabled:opacity-50"
              aria-label="Refresh store"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLock}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
              aria-label="Lock"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {statusData?.activeWorkflowRun && (
            <div className="rounded-xl bg-sky-500/15 border border-sky-400/35 px-3 py-2 text-[11px] text-sky-200 flex items-center justify-between gap-2">
              <span className="truncate font-semibold">
                GitHub Update #{statusData.activeWorkflowRun.runNumber} Building...
              </span>
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-sky-300" />
            </div>
          )}

          {STORE_APKS.map((app) => {
            const state = downloadStates[app.key];
            const isDownloading = state?.status === 'downloading';
            const isSuccess = state?.status === 'installed';
            const isError = state?.status === 'error';
            const serverVer = getServerVersion(app.key);
            const sizeLabel = getExpectedSize(app.key, app.fallbackSize);
            const pct = state?.progress ?? 0;

            return (
              <div
                key={app.key}
                className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow ${app.accentClass}`}
                    >
                      {app.key === 'messages' ? (
                        <MessageSquare className="w-5 h-5" />
                      ) : (
                        <Smartphone className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {app.name}
                        </span>
                        {serverVer && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-200">
                            {serverVer}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10.5px] mt-1">
                        <span className="text-slate-400">{sizeLabel}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => void handleDownloadApk(app)}
                    className={`h-9 px-3.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-all disabled:opacity-60 ${app.btnClass}`}
                  >
                    {isDownloading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="tabular-nums">{pct > 0 ? `${pct}%` : '...'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </>
                    )}
                  </button>
                </div>

                {state && (
                  <div className="space-y-1.5 pt-1">
                    {isDownloading && (
                      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-200"
                          style={{ width: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] gap-2">
                      <span
                        className={`truncate font-medium flex items-center gap-1 ${
                          isError
                            ? 'text-rose-300'
                            : isSuccess
                              ? 'text-emerald-300'
                              : 'text-sky-200'
                        }`}
                      >
                        {isSuccess && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        {isError && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{state.message}</span>
                      </span>
                      {state.downloadedBytes > 0 && (
                        <span className="font-mono text-[10.5px] text-slate-300 shrink-0 tabular-nums">
                          {formatBytes(state.downloadedBytes)}
                          {state.totalBytes > 0 ? ` / ${formatBytes(state.totalBytes)}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
