import { Check, HeartPulse } from 'lucide-react';
import { connect, guard } from './controller';
import { Button } from './ui';

const POINTS = ['Read only, nothing is changed', 'Data stays on this phone', 'You choose what to allow'];

export function Onboarding() {
  return (
    <section className="mt-6 rounded-lg bg-surface p-[28px_22px] text-center shadow-card">
      <div className="mx-auto mb-4 grid size-[76px] place-items-center rounded-[14px] bg-heart/15">
        <HeartPulse aria-hidden="true" className="size-10 text-heart" strokeWidth={1.8} />
      </div>
      <h2 className="text-[1.35rem] font-extrabold tracking-[-0.02em]">See your health in one place</h2>
      <p className="mt-2.5 mb-4 leading-normal text-muted">
        Connect to Health Connect to read steps, heart rate, sleep, workouts and more from your watch and phone apps.
      </p>
      <ul className="mx-auto mb-[22px] grid max-w-[260px] list-none gap-2 p-0 text-left">
        {POINTS.map((p) => (
          <li key={p} className="flex items-center gap-2.5 text-[0.92rem]">
            <span className="grid size-[22px] flex-none place-items-center rounded-full bg-nutrition/20 text-nutrition">
              <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
            </span>
            {p}
          </li>
        ))}
      </ul>
      <Button onClick={guard(connect)} className="min-h-[52px] w-full rounded-md bg-accent text-base font-extrabold text-on-accent">
        Connect Health Connect
      </Button>
    </section>
  );
}
