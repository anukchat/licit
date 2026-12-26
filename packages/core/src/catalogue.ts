import type { Source } from "@lecit/domain";

/** US federal information returns (Form 1099), the phase one topic. */
export const catalogue: Source[] = [
  {
    id: "pl-119-21",
    title: "Public Law 119-21 (enacted 2025)",
    url: "https://www.govinfo.gov/content/pkg/PLAW-119publ21/html/PLAW-119publ21.htm",
    layer: "statute",
  },
  {
    id: "cfr-1.6041-1",
    title: "26 CFR 1.6041-1, information returns",
    url: "https://www.ecfr.gov/api/renderer/v1/content/enhanced/current/title-26?part=1&section=1.6041-1",
    webUrl: "https://www.ecfr.gov/current/title-26/section-1.6041-1",
    layer: "regulation",
  },
  {
    id: "irs-i1099mec",
    title: "IRS Instructions for Forms 1099-MISC and 1099-NEC",
    url: "https://www.irs.gov/instructions/i1099mec",
    layer: "guidance",
  },
  {
    id: "irs-i1099gi",
    title: "IRS General Instructions for Certain Information Returns",
    url: "https://www.irs.gov/instructions/i1099gi",
    layer: "guidance",
  },
];
