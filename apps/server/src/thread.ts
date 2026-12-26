import { type BaseEvent, EventType, type Message } from "@ag-ui/client";
import type { Research } from "@lecit/core";
import type { Entry } from "@lecit/domain";
import type { Records } from "@lecit/ports";
import { Observable } from "rxjs";

type Tool = Extract<Entry, { type: "tool" }>;

/** A source change reaches the screen as a tool card, not as something the user typed. */
const asTool = (entry: Entry): Tool | undefined => {
  if (entry.type === "tool") return entry;
  if (entry.type === "recheck")
    return { type: "tool", id: entry.id, name: "source_changed", args: {} };
};

const resultOf = (id: string) => ({ id: `${id}:result`, toolCallId: id, content: "done" });

const callEvents = ({ id, name, args }: Tool): BaseEvent[] => [
  {
    type: EventType.TOOL_CALL_START,
    toolCallId: id,
    toolCallName: name,
    parentMessageId: `${id}:call`,
  },
  { type: EventType.TOOL_CALL_ARGS, toolCallId: id, delta: JSON.stringify(args) },
  { type: EventType.TOOL_CALL_END, toolCallId: id },
];

const resultEvent = (id: string): BaseEvent => {
  const { id: messageId, toolCallId, content } = resultOf(id);
  return { type: EventType.TOOL_CALL_RESULT, messageId, toolCallId, content, role: "tool" };
};

/** A step stays open, shown as running, until the next one or the end of the turn. */
function toMessages(entries: Entry[], running: boolean): Message[] {
  return entries.flatMap((entry, index): Message[] => {
    if (entry.type === "user") return [{ id: entry.id, role: "user", content: entry.text }];
    const tool = asTool(entry) as Tool;
    const call: Message = {
      id: `${tool.id}:call`,
      role: "assistant",
      toolCalls: [
        {
          id: tool.id,
          type: "function",
          function: { name: tool.name, arguments: JSON.stringify(tool.args) },
        },
      ],
    };
    const open = running && index === entries.length - 1;
    return open ? [call] : [call, { role: "tool", ...resultOf(tool.id) }];
  });
}

async function stateEvent(records: Records, matterId: string): Promise<BaseEvent> {
  const matter = await records.matter(matterId);
  const answer = await records.answer(matterId);
  return { type: EventType.STATE_SNAPSHOT, snapshot: { matter, answer } };
}

export type Follow = {
  records: Records;
  research: Research;
  threadId: string;
  runId: string;
  /** Sends what has happened so far, for a screen that was not watching. */
  replay: boolean;
  /** Starts the turn once we are listening; false when there is nothing to wait for. */
  begin?: () => Promise<boolean>;
};

/** Streams a matter until its turn settles. */
export function follow({ records, research, threadId, runId, replay, begin }: Follow) {
  return new Observable<BaseEvent>((stream) => {
    let open: string | undefined;
    const sent = new Set<string>();

    const close = () => {
      if (open) stream.next(resultEvent(open));
      open = undefined;
    };
    const show = (entry: Entry) => {
      if (sent.has(entry.id)) return;
      sent.add(entry.id);
      const tool = asTool(entry);
      if (!tool) return;
      close();
      for (const event of callEvents(tool)) stream.next(event);
      open = tool.id;
    };
    const finish = async () => {
      close();
      stream.next(await stateEvent(records, threadId));
      stream.next({ type: EventType.RUN_FINISHED, threadId, runId });
      stream.complete();
    };

    let queue = Promise.resolve();
    const then = (work: () => unknown) => {
      queue = queue.then(async () => void (await work())).catch((error) => fail(error));
    };
    const fail = (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      stream.next({ type: EventType.RUN_ERROR, message });
      stream.complete();
    };

    stream.next({ type: EventType.RUN_STARTED, threadId, runId });
    let unlisten = () => {};
    then(async () => {
      if (replay) {
        const entries = await records.entries(threadId);
        const running = (await records.matter(threadId))?.status === "researching";
        const messages = toMessages(entries, running);
        stream.next({ type: EventType.MESSAGES_SNAPSHOT, messages });
        stream.next(await stateEvent(records, threadId));
        for (const entry of entries) sent.add(entry.id);
        const last = entries.at(-1);
        if (running && last && asTool(last)) open = last.id;
      }
    });
    then(async () => {
      unlisten = research.listen(threadId, (change) => {
        then(async () => {
          if (change === "settled") return finish();
          show(change);
          stream.next(await stateEvent(records, threadId));
        });
      });
      const waiting = begin
        ? await begin()
        : (await records.matter(threadId))?.status === "researching";
      if (!waiting) then(finish);
    });
    return () => unlisten();
  });
}
