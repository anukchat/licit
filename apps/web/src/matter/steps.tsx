import { useAgent, useRenderTool } from "@copilotkit/react-core/v2";
import {
  BookOpen,
  Check,
  LibraryBig,
  Loader,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { ReactNode } from "react";
import { z } from "zod";
import { AnswerCard } from "./AnswerCard.tsx";
import { useMatter } from "./context.ts";
import { useLawRenderers } from "./LawCards.tsx";
import { Question } from "./Question.tsx";

type StepProps = { icon: ReactNode; running: boolean; children: ReactNode };

function Step({ icon, running, children }: StepProps) {
  return (
    <div className={running ? "step running" : "step"}>
      <span className="step-icon">{icon}</span>
      <span>{children}</span>
      {running ? <Loader className="spin" size={14} /> : <Check size={14} aria-label="Done" />}
    </div>
  );
}

function SourceName({ id }: { id: string | undefined }) {
  const { sources } = useMatter();
  return <strong>{sources.find((source) => source.id === id?.split("@")[0])?.title ?? id}</strong>;
}

/** Only the newest submission shows the answer; earlier ones were drafts that failed a check. */
function Submitted({ callId, running }: { callId: string; running: boolean }) {
  const { agent } = useAgent({ agentId: "research" });
  const { view } = useMatter();
  const last = agent.messages
    .flatMap((message) => (message.role === "assistant" ? (message.toolCalls ?? []) : []))
    .findLast((call) => call.function.name === "submit_answer");
  if (last?.id === callId && view?.answer) return <AnswerCard answer={view.answer} />;
  return (
    <Step icon={<ShieldCheck size={15} />} running={running}>
      Checked a draft against its sources
    </Step>
  );
}

export function useStepRenderers() {
  useLawRenderers();
  useRenderTool({
    name: "list_sources",
    parameters: z.object({}),
    group: false,
    render: ({ status }) => (
      <Step icon={<LibraryBig size={15} />} running={status !== "complete"}>
        Looked up which official sources apply
      </Step>
    ),
  });
  useRenderTool({
    name: "search_source",
    parameters: z.object({ sourceId: z.string(), query: z.string() }),
    group: false,
    render: ({ status, parameters }) => (
      <Step icon={<Search size={15} />} running={status !== "complete"}>
        Searched <SourceName id={parameters.sourceId} /> for “{parameters.query}”
      </Step>
    ),
  });
  useRenderTool({
    name: "read_blocks",
    parameters: z.object({ snapshotId: z.string(), from: z.string() }),
    group: false,
    render: ({ status, parameters }) => (
      <Step icon={<BookOpen size={15} />} running={status !== "complete"}>
        Read more of <SourceName id={parameters.snapshotId} />
      </Step>
    ),
  });
  useRenderTool({
    name: "ask_user",
    parameters: z.object({ question: z.string(), options: z.array(z.string()).optional() }),
    group: false,
    render: ({ parameters }) => (
      <Question question={parameters.question} options={parameters.options} />
    ),
  });
  useRenderTool({
    name: "submit_answer",
    parameters: z.object({}),
    group: false,
    render: ({ status, toolCallId }) => (
      <Submitted callId={toolCallId} running={status !== "complete"} />
    ),
  });
  useRenderTool({
    name: "source_changed",
    parameters: z.object({}),
    group: false,
    render: () => (
      <div className="changed">
        <RefreshCw size={15} aria-hidden /> A cited source changed, so Lecit is checking this answer
        again.
      </div>
    ),
  });
  useRenderTool({
    name: "*",
    group: false,
    render: ({ name, status }) => (
      <Step icon={<Terminal size={15} />} running={status !== "complete"}>
        {["bash", "read", "write", "edit"].includes(name)
          ? "Used its computer"
          : "Worked on a step"}
      </Step>
    ),
  });
}
