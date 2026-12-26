import { CircleHelp } from "lucide-react";
import { useState } from "react";
import { useMatter } from "./context.ts";
import { useSend } from "./useSend.ts";

type Props = { question: string | undefined; options: (string | undefined)[] | undefined };

export function Question({ question, options }: Props) {
  const { view } = useMatter();
  const send = useSend();
  const [chosen, setChosen] = useState<string>();
  const waiting = view?.matter.status === "needs_input" && view.matter.note === question;

  return (
    <div className="ask">
      <CircleHelp size={18} aria-hidden />
      <div>
        <p className="eyebrow">Lecit needs one detail</p>
        <p className="question">{question}</p>
        {waiting && options && (
          <div className="options">
            {options.map(
              (option) =>
                option && (
                  <button
                    key={option}
                    type="button"
                    disabled={chosen !== undefined}
                    onClick={() => {
                      setChosen(option);
                      send(option);
                    }}
                  >
                    {option}
                  </button>
                ),
            )}
          </div>
        )}
        {waiting && <p className="quiet">Or type your own answer below.</p>}
      </div>
    </div>
  );
}
