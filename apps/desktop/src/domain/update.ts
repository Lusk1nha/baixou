/** A release newer than the running app. Installable installs can update themselves; the others open the releases page. */
export type AppUpdate = {
  current: string;
  latest: string;
  /** An AppImage or Windows install, which can replace itself. Otherwise a package manager owns it. */
  installable: boolean;
};
