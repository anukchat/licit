import { type FormEvent, useState } from "react";

type Props = { label: string; action: string; send: (text: string) => Promise<unknown> };

export function Composer({ label, action, send }: Props) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    try {
      await send(text);
      setText("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
    setBusy(false);
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        aria-label={label}
        placeholder={label}
        rows={3}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" disabled={busy}>
        {action}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
