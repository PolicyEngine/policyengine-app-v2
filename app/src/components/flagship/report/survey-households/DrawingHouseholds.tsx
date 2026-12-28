import { RunLoading } from '@/components/flagship/report/RunProgress';

/** Over a chart of survey households until its circles are laid out. */
export default function DrawingHouseholds() {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
      <RunLoading label="Drawing households" />
    </div>
  );
}
