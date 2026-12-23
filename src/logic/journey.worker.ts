import { makeMap } from './journeyMaps';

/** Makes one board without energy off the main thread, so the screen never freezes. */
postMessage(makeMap());
