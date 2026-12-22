import { REGION_NAMES } from '../store/app';
import { useState } from 'preact/hooks';
import { imageUrl } from '../data/bank';
import type { Face, FaceImage } from '../model/types';

/** A face in its Art Deco frame. Until the faces are generated, a quiet silhouette stands in. */
export function Portrait({ face, image, small = false, alt }: { face?: Face; image?: FaceImage; small?: boolean; alt: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const img = image ?? face?.images[0];
  const w = small ? 250 : 318, h = small ? 304 : 378;
  const showImg = img && failed !== img.file;
  return (
    <div class={`portrait${small ? ' small' : ''}`}>
      <svg class="corners" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={`M1 30V1H30M${w - 30} 1H${w - 1}V30M${w - 1} ${h - 30}V${h - 1}H${w - 30}M30 ${h - 1}H1V${h - 30}`} fill="none" stroke="var(--gold)" stroke-width="1" vector-effect="non-scaling-stroke" />
        {!small && <path d={`M7 40V7H40M${w - 40} 7H${w - 7}V40M${w - 7} ${h - 40}V${h - 7}H${w - 40}M40 ${h - 7}H7V${h - 40}`} fill="none" stroke="var(--gold)" stroke-width="1" vector-effect="non-scaling-stroke" />}
      </svg>
      <div class="slot">
        {showImg
          ? <img src={imageUrl(img.file)} alt={alt} onError={() => setFailed(img.file)} draggable={false} />
          : <Silhouette label={alt} face={face} />}
      </div>
    </div>
  );
}

function Silhouette({ label, face }: { label: string; face?: Face }) {
  return (
    <svg viewBox="0 0 120 145" width="70%" role="img" aria-label={`${label} (picture not generated yet)`}>
      <ellipse cx="60" cy="55" rx="24" ry="30" fill="none" stroke="var(--gold)" stroke-width="1.2" />
      <path d="M14 140C18 112 36 100 60 100S102 112 106 140" fill="none" stroke="var(--gold)" stroke-width="1.2" />
      {face && <text x="60" y="58" text-anchor="middle" font-size="9" fill="var(--muted)" font-family="var(--body)">{face.age} · {REGION_NAMES[face.region]}</text>}
    </svg>
  );
}
