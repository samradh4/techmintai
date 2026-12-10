// Dormant module: not imported by any page until a verified CMP adapter exists.
// The caller must supply an authoritative, current ad-request permission from
// that adapter; the separate analytics consent flag is never sufficient.
const CLIENT = 'ca-pub-7796936600916162';
const SLOT = '5368220518';
const initialized = new WeakSet();

export function initializeArticleDisplay({ approved = false, cmpAllowsRequest = false, doc, win } = {}) {
  if (approved !== true || cmpAllowsRequest !== true || !doc || !win) return false;
  const slots = doc.querySelectorAll('ins.adsbygoogle[data-ad-client][data-ad-slot]');
  if (slots.length !== 1) return false;
  const slot = slots[0];
  if (slot.dataset.adClient !== CLIENT || slot.dataset.adSlot !== SLOT ||
      initialized.has(slot) || slot.hasAttribute('data-adsbygoogle-status')) return false;
  const src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT;
  const existing = [...doc.querySelectorAll('script[src]')].filter(script =>
    script.src.startsWith('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'));
  if (existing.length > 1 || existing.some(script => script.src !== src)) return false;
  // Queue only once. No refresh, repeated requests, or inline script.
  initialized.add(slot);
  try {
    (win.adsbygoogle = win.adsbygoogle || []).push({});
    if (!existing.length) {
      const script = doc.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      doc.head.append(script);
    }
    return true;
  } catch {
    // No automatic retries: prevent accidental repeated ad requests.
    return false;
  }
}
