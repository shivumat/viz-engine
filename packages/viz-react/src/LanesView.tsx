/**
 * Merge lanes: the two sorted halves being merged, as rows under the stage. Values already
 * written back are struck through and faded; the next candidate in each lane is marked with
 * its pointer (i, j) and the compare state, so you can see which two values compete next.
 */
export interface LanesViewProps {
  lanes: { left: readonly number[]; right: readonly number[]; i: number; j: number } | undefined;
}

function Lane({
  name,
  pointer,
  values,
  head,
}: {
  name: string;
  pointer: string;
  values: readonly number[];
  head: number;
}) {
  return (
    <div className="vr-lane">
      <span className="vr-lane-name">{name}</span>
      <ol className="vr-lane-cells">
        {values.map((v, k) => {
          const used = k < head;
          const next = k === head;
          return (
            <li
              key={k}
              className="vr-lane-cell"
              data-used={used || undefined}
              data-next={next || undefined}
            >
              <span className="vr-lane-value">{v}</span>
              {next ? <span className="vr-lane-pointer">{pointer}</span> : null}
              {used ? <span className="vr-sr-only"> (written back)</span> : null}
            </li>
          );
        })}
        {head >= values.length ? <li className="vr-lane-empty">empty</li> : null}
      </ol>
    </div>
  );
}

export function LanesView({ lanes }: LanesViewProps) {
  if (!lanes) return null;
  return (
    <div className="vr-lanes" role="group" aria-label="Merge lanes">
      <Lane name="left" pointer="i" values={lanes.left} head={lanes.i} />
      <Lane name="right" pointer="j" values={lanes.right} head={lanes.j} />
    </div>
  );
}
