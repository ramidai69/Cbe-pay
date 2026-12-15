import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getVersionTag(appType: 'messages' | 'cbe'): string {
  try {
    const metaPath = path.join(process.cwd(), 'public', 'apk-version.json');
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        cbeApkSha256?: string;
        msgApkSha256?: string;
        cbeVersionCode?: number;
        msgVersionCode?: number;
      };
      const sha = (appType === 'messages' ? meta.msgApkSha256 : meta.cbeApkSha256)?.slice(0, 12);
      if (sha) {
        const ver =
          appType === 'messages'
            ? meta.msgVersionCode || meta.cbeVersionCode || 'v'
            : meta.cbeVersionCode || 'v';
        return `${ver}-${sha}`;
      }
    }
  } catch {}
  return String(Date.now());
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const app = (searchParams.get('app') || '').toLowerCase();
  const appType: 'messages' | 'cbe' =
    app === 'messages' || app === 'samsung' || app === 'cbemessages' ? 'messages' : 'cbe';
  const filename = appType === 'messages' ? 'SamsungMessages.apk' : 'cbebirr-plus.apk';
  const localExists = fs.existsSync(path.join(process.cwd(), 'public', filename));
  const fallbackRoute = appType === 'messages' ? '/download/messages' : '/download/cbebirr';
  const target = new URL(
    `${localExists ? `/${filename}` : fallbackRoute}?v=${encodeURIComponent(getVersionTag(appType))}`,
    req.url
  );
  return NextResponse.redirect(target, {
    status: 307,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
}
