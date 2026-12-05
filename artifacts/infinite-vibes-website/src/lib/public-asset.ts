export function websiteImageUrl(imageUrl: string): string {
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  const base = import.meta.env.BASE_URL || "/";
  return `${base.replace(/\/?$/, "/")}${imageUrl.replace(/^\/+/, "")}`;
}
