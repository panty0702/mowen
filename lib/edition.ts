// Only defined by the stand-alone GitHub Pages build. The desktop and
// local development servers keep their existing model and storage adapters.
declare const __MOWEN_ONLINE__: boolean;
export const online =
  typeof __MOWEN_ONLINE__ !== "undefined" && __MOWEN_ONLINE__;

export const coverPath = (id: string) =>
  online ? "./covers/" + id + ".webp" : "/covers/" + id + ".png";

// Storage/privacy restrictions can throw while accessing the property itself.
export function offlineWorker() {
  try {
    return navigator.serviceWorker;
  } catch {
    return undefined;
  }
}
