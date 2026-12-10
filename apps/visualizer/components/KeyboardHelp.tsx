"use client";

/**
 * The bench's keyboard sheet: a "Keys" button (and "?" while shortcuts are on) opens a dialog
 * listing every key, with the switch that turns single-key shortcuts off (WCAG 2.1.4). Built on
 * <dialog>, so focus is trapped and returned natively, and Escape closes it.
 */
import { useEffect, useId, useRef } from "react";
import { isTyping, setShortcutsOn, useShortcutsOn } from "../lib/shortcuts";

const KEYS: [keys: string[], what: string][] = [
  [["Space"], "Play or pause"],
  [["←", "→"], "One step back or forward"],
  [["Home", "End"], "First or last step"],
  [["↑", "↓"], "One step, while the step strip has focus"],
  [["Page Up", "Page Down"], "Ten steps, while the step strip has focus"],
  [["?"], "Open this list"],
  [["Tab"], "Move between controls; Enter or Space presses the one in focus"],
];

export function KeyboardHelp() {
  const dialog = useRef<HTMLDialogElement>(null);
  const on = useShortcutsOn();
  const titleId = useId();
  const switchId = useId();

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (dialog.current?.open) return;
      e.preventDefault();
      dialog.current?.showModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);

  return (
    <>
      <button
        type="button"
        className="vz-sound"
        aria-haspopup="dialog"
        data-tk-lift
        onClick={() => dialog.current?.showModal()}
      >
        Keys
      </button>
      <dialog
        ref={dialog}
        className="vz-palette vz-keys"
        aria-labelledby={titleId}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="vz-keys-box">
          <h2 id={titleId} className="vz-keys-title">
            Keyboard
          </h2>
          <table className="vz-keys-table">
            <caption className="vr-sr-only">Keys and what they do</caption>
            <tbody>
              {KEYS.map(([keys, what]) => (
                <tr key={what}>
                  <th scope="row">
                    {keys.map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </th>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="vz-keys-switch">
            <input
              id={switchId}
              type="checkbox"
              checked={on}
              onChange={(e) => setShortcutsOn(e.target.checked)}
            />
            <label htmlFor={switchId}>
              Single-key shortcuts on the page (Space, arrows, Home, End, ? and / for search). Turn
              them off if you use speech input or they get in your way; every control still works
              with Tab and Enter.
            </label>
          </p>
          <form method="dialog" className="vz-palette-close">
            <button type="submit" className="vz-sound">
              Close
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
