/** A release newer than the running app. The app only says so; the person downloads and swaps the file. */
export type AppUpdate = {
  current: string;
  latest: string;
  /** Running from an AppImage: the person swaps the file. Otherwise the package manager updates it. */
  appimage: boolean;
};
