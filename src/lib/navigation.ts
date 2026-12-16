export const siteDestinations = [
  { href: '/', label: 'nav.discover', related: ['/explore', '/items'] },
  { href: '/planner', label: 'nav.planner', related: ['/plans'] },
  { href: '/saved', label: 'nav.saved', related: [] },
] as const;

export function currentSiteDestination(pathname: string) {
  return siteDestinations.find(({ href, related }) =>
    [href, ...related].some(
      (path) => pathname === path || (path !== '/' && pathname.startsWith(path + '/')),
    ),
  )?.href;
}
