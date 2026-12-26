import { ArrowDown, History } from "lucide-react";
import { addressLabel } from "../address.ts";
import { links } from "../links.ts";
import { useMatter } from "./context.ts";
import { useViews } from "./useViews.ts";

/** The path between the cited sections: what rests on what, and what a later law changed. */
export function Connections() {
  const { view } = useMatter();
  const cited = view?.snapshots.map((item) => item.sourceId.replace(/^library:/, "")) ?? [];
  const found = links(useViews(), cited);
  if (found.length === 0) return null;

  return (
    <section className="connections">
      <h3>How these sections connect</h3>
      <ol>
        {found.map((link) => (
          <li key={link.address}>
            <div className="node-card">
              <span className="cite">{addressLabel(link.address)}</span>
              <span className="quiet">{link.heading}</span>
            </div>
            {link.cites.map((address) => (
              <p key={address} className="edge">
                <ArrowDown size={13} aria-hidden /> relies on {addressLabel(address)}
              </p>
            ))}
            {link.changes.map((address) => (
              <p key={address} className="edge amended">
                <ArrowDown size={13} aria-hidden /> changes {addressLabel(address)}
              </p>
            ))}
            {link.changedBy.map((change) => (
              <p key={change.address} className="edge amended">
                <History size={13} aria-hidden /> changed by {addressLabel(change.address)}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
