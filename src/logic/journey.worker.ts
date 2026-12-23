import { makeMap } from './journeyMaps';

/** Makes one board off the main thread, so the screen never freezes. */
postMessage(makeMap());
