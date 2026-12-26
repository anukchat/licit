import { useEffect, useRef } from "react";
import { paragraph } from "../address.ts";

type Props = { blocks: { id: string; text: string }[]; marked: string[]; focus: string };

/** A provision laid out to read, for when the publisher's own page cannot be shown. */
export function SectionText({ blocks, marked, focus }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    frame.current?.querySelector(`[data-block="${focus}"]`)?.scrollIntoView({ block: "center" });
  }, [focus]);

  return (
    <div className="section-text" ref={frame}>
      {blocks.map((block) => {
        const { mark, depth, words } = paragraph(block.text);
        return (
          <p
            key={block.id}
            data-block={block.id}
            className={marked.includes(block.id) ? "cited" : depth === 0 && !mark ? "title" : ""}
            style={{ marginLeft: `${Math.max(0, depth - 1) * 1.25}rem` }}
          >
            {mark && <span className="mark-level">{mark}</span>} {words}
          </p>
        );
      })}
    </div>
  );
}
