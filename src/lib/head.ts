/** Per-route head metadata with the shared title suffix. */
export function pageHead(title: string, description: string, opts: { noindex?: boolean } = {}) {
  const full = `${title} · Unseen Talent`;
  const meta: Array<Record<string, string>> = [
    { title: full },
    { name: "description", content: description },
    { property: "og:title", content: full },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ];
  if (opts.noindex) meta.push({ name: "robots", content: "noindex" });
  return { meta };
}
