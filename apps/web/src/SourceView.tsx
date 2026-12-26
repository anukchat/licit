import type { Quote, Snapshot } from "@lecit/domain";
import { useEffect, useRef } from "react";

type Props = { snapshot: Snapshot; open: Quote; cited: Quote[] };

const AROUND = 20;

export function SourceView({ snapshot, open, cited }: Props) {
  const target = useRef<HTMLParagraphElement>(null);
  const marked = new Set(cited.filter((q) => q.snapshotId === snapshot.id).map((q) => q.blockId));
  const at = snapshot.blocks.findIndex((block) => block.id === open.blockId);
  const blocks = snapshot.blocks.slice(Math.max(0, at - AROUND), at + AROUND);

  useEffect(() => {
    if (open) target.current?.scrollIntoView({ block: "center" });
  }, [open]);

  return (
    <aside>
      <h2>
        <a href={snapshot.url} target="_blank" rel="noreferrer">
          {snapshot.title}
        </a>
      </h2>
      <p className="note">
        {snapshot.layer} · saved {new Date(snapshot.fetchedAt).toLocaleDateString()}
      </p>
      {blocks.map((block) => (
        <p
          key={block.id}
          ref={block.id === open.blockId ? target : undefined}
          className={marked.has(block.id) ? "marked" : undefined}
        >
          {block.text}
        </p>
      ))}
    </aside>
  );
}
