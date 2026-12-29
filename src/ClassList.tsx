import { classOf } from './cloud';

interface Props {
  kinds: { id: number; count: number }[];
  total: number;
  hidden: ReadonlySet<number>;
  onHidden: (hidden: ReadonlySet<number>) => void;
}

/** What the points belong to, with a switch for each class. */
export function ClassList({ kinds, total, hidden, onHidden }: Props) {
  function toggle(id: number) {
    const next = new Set(hidden);
    if (!next.delete(id)) next.add(id);
    // At least one class stays.
    if (next.size < kinds.length) onHidden(next);
  }
  return (
    <ul className="classes">
      {kinds.map(({ id, count }) => (
        <li key={id}>
          <label>
            <input type="checkbox" checked={!hidden.has(id)} onChange={() => toggle(id)} />
            <span style={{ background: classOf(id).color }} />
            {classOf(id).name}
            <small>{count / total < 0.001 ? '< 0.1' : (count / total * 100).toFixed(1)} %</small>
          </label>
        </li>
      ))}
    </ul>
  );
}
