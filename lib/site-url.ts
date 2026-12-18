/** Public origin for OAuth redirects. Render provides RENDER_EXTERNAL_URL automatically. */
export function getSiteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000').replace(/\/$/, '');
}
