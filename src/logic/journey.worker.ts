import { NO_ENERGY, makeJourney } from './journey';

/** Makes one board without energy off the main thread, so the screen never freezes. */
postMessage(makeJourney(NO_ENERGY));
