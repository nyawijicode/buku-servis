export function setPageMeta(opts: { title: string; robots?: string; canonical?: string }) {
  if (typeof document === 'undefined') return;
  document.title = opts.title;

  if (opts.robots) {
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', opts.robots);
  }

  if (opts.canonical) {
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', opts.canonical);
  }
}
