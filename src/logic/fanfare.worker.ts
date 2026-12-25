import { renderBang, renderFanfare } from './fanfare';

/** Makes the sounds for the end of a map away from the page, so that the game doesn't stutter meanwhile. */
onmessage = ({ data: rate }: MessageEvent<number>) => {
  const fanfare = renderFanfare(rate), bang = renderBang(rate);
  postMessage({ fanfare, bang }, { transfer: [fanfare.buffer, bang.buffer] });
};
