import type { Quote } from "@lecit/domain";
import { Background, Controls, type Edge, type Node, Position, ReactFlow } from "@xyflow/react";
import { layerLabel, layers } from "../format.ts";
import { useMatter } from "../matter/context.ts";

const ROW = 130;
const COLUMN = 300;

/** Each statement, and the passages it rests on, ordered from statute down to court. */
export function ClaimMap({ onOpen }: { onOpen: (quote: Quote) => void }) {
  const { view } = useMatter();
  const claims = view?.answer?.claims ?? [];
  const snapshot = (id: string) => view?.snapshots.find((item) => item.id === id);
  const rank = (quote: Quote) => layers.indexOf(snapshot(quote.snapshotId)?.layer ?? "court");

  const passages = new Map<string, Quote>();
  for (const quote of claims.flatMap((claim) => claim.quotes)) {
    passages.set(`${quote.snapshotId} ${quote.blockId}`, quote);
  }
  const ordered = [...passages].sort(([, a], [, b]) => rank(a) - rank(b));

  const nodes: Node[] = [
    ...claims.map((claim, index) => ({
      id: `claim ${index}`,
      position: { x: 0, y: index * ROW },
      sourcePosition: Position.Right,
      type: "input",
      className: `node claim ${claim.status}`,
      data: { label: claim.text },
    })),
    ...ordered.map(([id, quote], index) => {
      const source = snapshot(quote.snapshotId);
      return {
        id,
        position: { x: COLUMN, y: index * ROW },
        targetPosition: Position.Left,
        type: "output",
        className: `node passage ${source?.layer}`,
        data: {
          label: (
            <>
              <span className="layer">{source && layerLabel[source.layer]}</span>
              {source?.title} ¶ {quote.blockId}
            </>
          ),
        },
      };
    }),
  ];
  const edges: Edge[] = claims.flatMap((claim, index) =>
    claim.quotes.map((quote) => {
      const target = `${quote.snapshotId} ${quote.blockId}`;
      return { id: `${index} ${target}`, source: `claim ${index}`, target };
    }),
  );

  return (
    <div className="map">
      <p className="quiet">What each statement rests on. Select a passage to read it.</p>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        nodesDraggable={false}
        nodesConnectable={false}
        onNodeClick={(_, node) => {
          const quote = passages.get(node.id);
          if (quote) onOpen(quote);
        }}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
