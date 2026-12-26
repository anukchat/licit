import type { Matter } from "@lecit/domain";
import { Eye, Menu, Plus, Scale, Settings } from "lucide-react";
import { day, statusLabel } from "./format.ts";
import { href, type Route } from "./useRoute.ts";

// Set by the desktop app, which keeps settings in a window of its own.
const desktop = (window as { lecit?: { openSettings(): void } }).lecit;

type Props = {
  matters: Matter[] | undefined;
  error: string | undefined;
  route: Route;
  open: boolean;
  setOpen: (open: boolean) => void;
};

export function Rail({ matters, error, route, open, setOpen }: Props) {
  return (
    <>
      <button
        type="button"
        className="menu"
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Menu size={18} />
      </button>
      <nav className={open ? "rail open" : "rail"}>
        <a className="brand" href={href.new} onClick={() => setOpen(false)}>
          <Scale size={20} aria-hidden /> Lecit
        </a>
        <a className="new" href={href.new} onClick={() => setOpen(false)}>
          <Plus size={16} aria-hidden /> New matter
        </a>
        <a
          className="item"
          href={href.watches}
          aria-current={route.page === "watches" ? "page" : undefined}
          onClick={() => setOpen(false)}
        >
          <Eye size={16} aria-hidden /> Watches
        </a>
        {desktop && (
          <button type="button" className="item" onClick={() => desktop.openSettings()}>
            <Settings size={16} aria-hidden /> Settings
          </button>
        )}
        <h2>Matters</h2>
        {error && <p className="problem">Cannot reach Lecit: {error}</p>}
        {matters?.length === 0 && <p className="quiet">Your questions will be kept here.</p>}
        <ul>
          {matters?.map((matter) => (
            <li key={matter.id}>
              <a
                className="matter"
                href={href.matter(matter.id)}
                aria-current={
                  route.page === "matter" && route.id === matter.id ? "page" : undefined
                }
                onClick={() => setOpen(false)}
              >
                <span className={`dot ${matter.status}`} aria-hidden />
                <span>
                  {matter.question}
                  <small>
                    {statusLabel[matter.status]} · {day(matter.createdAt)}
                  </small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
