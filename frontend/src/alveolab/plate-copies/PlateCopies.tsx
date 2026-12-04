import { LayoutGrid, Loader2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { PresetRef } from '../../api/client';
import { farmApi } from '../api';
import { blockedPieces, clampToBed, type Spot } from './layoutChecks';

/** What the slice modal needs to slice the copies: ``ready`` is false while the preview is loading or a piece is
 * where it cannot be printed. */
export interface CopiesPlan {
  sets: number;
  positions: Spot[];
  ready: boolean;
}

interface PlateCopiesProps {
  fileId: number;
  plate: number;
  // The printer the plate will be sliced for: the preview uses its bed.
  printerPreset: PresetRef | null;
  disabled: boolean;
  onChange: (plan: CopiesPlan | null) => void;
}

/** Copies of the plate on one bed, for the slice modal: how many, a preview of the bed with the pieces (they can be
 * dragged) and an auto-arrange button that packs them again. */
export function PlateCopies({ fileId, plate, printerPreset, disabled, onChange }: PlateCopiesProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [sets, setSets] = useState(1);
  const [moved, setMoved] = useState<Spot[] | null>(null);

  const query = useQuery({
    queryKey: ['farmPlateLayout', fileId, plate, printerPreset?.source, printerPreset?.id, sets],
    queryFn: () =>
      farmApi.getPlateLayout({ items: [{ file_id: fileId, plate }], sets, printer_preset: printerPreset }),
    enabled: open,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  });
  const layout = query.data;
  // A new layout from the server is packed: the pieces moved by hand on the old one go.
  useEffect(() => setMoved(null), [layout]);

  const spots = useMemo<Spot[]>(() => moved ?? layout?.pieces.map((p) => [p.x, p.y]) ?? [], [moved, layout]);
  const blocked = useMemo(() => (layout ? blockedPieces(layout, spots) : new Set<number>()), [layout, spots]);
  const ready =
    !!layout && !query.isPlaceholderData && !query.isFetching && !query.isError && layout.sets === sets && blocked.size === 0;

  useEffect(() => {
    onChange(open ? { sets, positions: spots, ready } : null);
  }, [open, sets, spots, ready, onChange]);
  // Gone from the modal (e.g. "slice all plates" ticked): no copies.
  useEffect(() => () => onChange(null), [onChange]);

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null);

  // Bed millimetres under the pointer (the SVG's y axis is the bed's, flipped: the front of the bed is at the bottom).
  function bedPoint(e: ReactPointerEvent): Spot | null {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, -p.y];
  }

  function startDrag(index: number, e: ReactPointerEvent<SVGRectElement>) {
    const at = bedPoint(e);
    if (disabled || !at) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { index, dx: at[0] - spots[index][0], dy: at[1] - spots[index][1] };
  }

  function moveDrag(e: ReactPointerEvent<SVGRectElement>) {
    const at = bedPoint(e);
    if (!drag.current || !layout || !at) return;
    const { index, dx, dy } = drag.current;
    const next = [...spots];
    next[index] = clampToBed(layout, index, [at[0] - dx, at[1] - dy]);
    setMoved(next);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="self-start flex items-center gap-2 px-3 py-1.5 text-sm rounded-md border border-bambu-dark-tertiary text-bambu-gray hover:text-white hover:border-bambu-gray transition-colors disabled:opacity-50"
      >
        <LayoutGrid className="w-4 h-4" />
        {t('farm.copies.open')}
      </button>
    );
  }

  const [ax0, ay0, ax1, ay1] = layout?.area ?? [0, 0, 256, 256];
  const edge = layout?.edge_mm ?? 0;
  const max = layout?.max_sets ?? 400;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-bambu-dark-tertiary/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <LayoutGrid className="w-4 h-4 text-bambu-gray" />
        <label htmlFor="farm-plate-copies" className="text-sm text-white">
          {t('farm.copies.label')}
        </label>
        <input
          id="farm-plate-copies"
          type="number"
          min={1}
          max={max}
          value={sets}
          onChange={(e) => {
            const n = Math.floor(Number(e.target.value));
            if (Number.isFinite(n)) setSets(Math.min(Math.max(1, n), max));
          }}
          disabled={disabled}
          className="w-20 px-2 py-1 text-sm rounded-md bg-bambu-dark border border-bambu-dark-tertiary text-white"
        />
        <button
          type="button"
          onClick={() => setMoved(null)}
          disabled={disabled || moved == null}
          className="flex items-center gap-1 px-2 py-1 text-sm rounded-md border border-bambu-dark-tertiary text-bambu-gray hover:text-white hover:border-bambu-gray transition-colors disabled:opacity-50"
        >
          <Wand2 className="w-4 h-4" />
          {t('farm.copies.autoArrange')}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={disabled}
          className="ml-auto text-xs text-bambu-gray hover:text-white disabled:opacity-50"
        >
          {t('farm.copies.close')}
        </button>
      </div>

      {layout ? (
        <svg
          ref={svgRef}
          viewBox={`${ax0} ${-ay1} ${ax1 - ax0} ${ay1 - ay0}`}
          className={`w-full max-w-sm self-center touch-none ${query.isFetching ? 'opacity-60' : ''}`}
          role="img"
          aria-label={t('farm.copies.preview')}
        >
          <rect x={ax0} y={-ay1} width={ax1 - ax0} height={ay1 - ay0} className="fill-bambu-dark" />
          {/* Margin the auto-arrange keeps from the edges. */}
          <rect
            x={ax0 + edge}
            y={-ay1 + edge}
            width={Math.max(0, ax1 - ax0 - 2 * edge)}
            height={Math.max(0, ay1 - ay0 - 2 * edge)}
            fill="none"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
            className="stroke-bambu-dark-tertiary"
          />
          {layout.excluded.map(([x0, y0, x1, y1], i) => (
            <rect key={`ex-${i}`} x={x0} y={-y1} width={x1 - x0} height={y1 - y0} className="fill-bambu-gray/40" />
          ))}
          {layout.pieces.map((p, i) => (
            <rect
              key={i}
              x={spots[i]?.[0] ?? p.x}
              y={-((spots[i]?.[1] ?? p.y) + p.depth)}
              width={p.width}
              height={p.depth}
              vectorEffect="non-scaling-stroke"
              className={`${blocked.has(i) ? 'fill-red-500/70 stroke-red-300' : 'fill-bambu-green/70 stroke-bambu-green'} ${disabled ? '' : 'cursor-move'}`}
              onPointerDown={(e) => startDrag(i, e)}
              onPointerMove={moveDrag}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            >
              <title>{p.name}</title>
            </rect>
          ))}
        </svg>
      ) : query.isFetching ? (
        <div className="flex items-center gap-2 text-sm text-bambu-gray">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t('farm.copies.loading')}
        </div>
      ) : null}

      {query.isError ? (
        <p className="text-xs text-red-400">{(query.error as Error).message}</p>
      ) : blocked.size > 0 ? (
        <p className="text-xs text-red-400">{t('farm.copies.blocked')}</p>
      ) : layout ? (
        <p className="text-xs text-bambu-gray">
          {t('farm.copies.summary', { sets: layout.sets, pieces: layout.pieces.length, max })}
        </p>
      ) : null}
      <p className="text-xs text-bambu-gray/70">{t('farm.copies.hint')}</p>
    </div>
  );
}
