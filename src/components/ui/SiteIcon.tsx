import { useState } from 'react';
import { BRANDS } from '@/lib/brands';
import { nameFromUrl, siteOf } from '@/lib/links';

/** A site's icon: the person's own picture, a known brand, the site's own icon, or else its first letter. */
export function SiteIcon({ url, icon, size = 20 }: { url: string; icon?: string; size?: number }) {
  const svg = BRANDS[siteOf(url)?.brand ?? ''];
  if (icon) return <Picture key={icon} src={icon} url={url} size={size} />;
  if (svg) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className="block shrink-0 [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  const src = URL.canParse('/favicon.ico', url) ? new URL('/favicon.ico', url).href : '';
  return <Picture key={src} src={src} url={url} size={size} />;
}

function Picture({ src, url, size }: { src: string; url: string; size: number }) {
  const [failed, setFailed] = useState(!src);
  if (failed) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size, fontSize: size * 0.6 }}
        className="bg-inset text-secondary grid shrink-0 place-items-center rounded-[4px] leading-none font-semibold"
      >
        {nameFromUrl(url).charAt(0) || '?'}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
      className="shrink-0 rounded-[4px] object-contain"
      onError={() => setFailed(true)}
    />
  );
}
