import { photoUrl } from '../lib/api';

const CLAY: Record<string, [rim: string, body: string, well: string, speck: string]> = {
  cream: ['#7A5232', '#E9E2D2', '#DED5C2', '#8D7B62'], green: ['#7B6236', '#41502A', '#374523', '#6F7F49'],
  wine: ['#8A4A34', '#5D1621', '#4F111B', '#8B3340'], terra: ['#8E3E1F', '#B85A33', '#A84F2B', '#D98A62'],
};
const SPECKS = [[22, 40], [31, 21], [55, 12], [78, 24], [88, 47], [84, 70], [62, 88], [38, 86], [17, 65], [44, 34], [63, 41], [57, 64], [35, 58], [70, 57]];

/** Фото блюда или пустая керамическая тарелка, пока фото нет. */
export function Plate({ dish, big, className = '' }: { dish: { photo: string | null; ceramic: string }; big?: boolean; className?: string }) {
  if (dish.photo) return <img className={`plate ${className}`} src={photoUrl(dish.photo, big)} width={big ? 960 : 560} height={big ? 960 : 560} alt="" draggable={false} />;
  const [rim, body, well, speck] = CLAY[dish.ceramic] ?? CLAY.cream!;
  return (
    <svg className={`plate ${className}`} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="49" fill={rim} /><circle cx="50" cy="50" r="47.6" fill={body} />
      <circle cx="50" cy="50" r="33" fill={well} />
      {SPECKS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 0.6 : 0.95} fill={speck} />)}
    </svg>
  );
}
