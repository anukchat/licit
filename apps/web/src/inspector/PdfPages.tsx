import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { findPage, holds } from "../pdf.ts";

pdfjs.GlobalWorkerOptions.workerSrc = worker;

type Loaded = Parameters<NonNullable<Parameters<typeof Document>[0]["onLoadSuccess"]>>[0];

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function pageTexts(document: Loaded) {
  const texts: string[] = [];
  for (let number = 1; number <= document.numPages; number++) {
    const { items } = await (await document.getPage(number)).getTextContent();
    texts.push(items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return texts;
}

/** The publisher's PDF, opened at the page that holds the quoted words. */
export default function PdfPages({ file, quote }: { file: string; quote: string }) {
  const [texts, setTexts] = useState<string[]>();
  const [page, setPage] = useState(1);
  const [width, setWidth] = useState(0);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth - 32));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (texts) setPage(findPage(texts, quote));
  }, [texts, quote]);

  return (
    <div className="pdf" ref={frame}>
      <Document file={file} onLoadSuccess={async (loaded) => setTexts(await pageTexts(loaded))}>
        {texts && width > 0 && (
          <Page
            pageNumber={page}
            width={width}
            renderAnnotationLayer={false}
            customTextRenderer={({ str }) =>
              holds(quote, str) ? `<mark>${escapeHtml(str)}</mark>` : escapeHtml(str)
            }
            onRenderTextLayerSuccess={() =>
              frame.current?.querySelector("mark")?.scrollIntoView({ block: "center" })
            }
          />
        )}
      </Document>
      {texts && (
        <div className="pager">
          <button
            type="button"
            aria-label="Previous page"
            onClick={() => setPage(page - 1)}
            disabled={page <= 1}
          >
            <ChevronLeft size={16} />
          </button>
          Page {page} of {texts.length}
          <button
            type="button"
            aria-label="Next page"
            onClick={() => setPage(page + 1)}
            disabled={page >= texts.length}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
