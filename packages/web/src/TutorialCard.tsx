import { useEffect, useRef } from 'react';

const STEPS = [
  { icon: '👆', text: 'Tap a task to check it off. Tap again to undo.' },
  { icon: '🍎', text: 'Open the Food tab and tap a chip to add one.' },
  { icon: '✋', text: 'Pressed by mistake? Press and hold the chip to take one away.' },
  { icon: '🍬', text: 'Sweets have a limit. Amber means you hit it, red means too many.' },
] as const;

/** First-run "How it works" card. Shown on every screen until someone taps "Got it". */
export function TutorialCard({ onDismiss }: { onDismiss: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <div className="tutorial-backdrop">
      <section className="tutorial" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <h2 id="tutorial-title">How it works</h2>
        <ol className="tutorial-steps">
          {STEPS.map((s) => (
            <li key={s.icon}>
              <span className="tutorial-icon" aria-hidden="true">
                {s.icon}
              </span>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>
        <button ref={button} type="button" className="btn btn-primary tutorial-ok" onClick={onDismiss}>
          Got it
        </button>
        <p className="tutorial-foot">Parents can show this again from Settings.</p>
      </section>
    </div>
  );
}
