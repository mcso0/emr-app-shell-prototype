"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";

import { CloseIcon, DocumentIcon } from "@/components/icons";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/clinical/tabs";
import { cn } from "@/lib/utils";

import { FitStage } from "./site-interactions";
import { pillClassName } from "./site-parts";
import styles from "./site.module.css";

export type GalleryCategory = { value: string; label: string };

export type GalleryItem = {
  id: string;
  name: string;
  /** Optional Korean name shown small under the English name. */
  localName?: string;
  /** One of the category values. Every item also appears under the first category. */
  category: string;
  /** One sentence shown in the detail dialog. */
  summary: string;
  /** The live example on the card. */
  preview: ReactNode;
  /**
   * Width the card preview is laid out at before it is scaled to the stage. A narrow
   * width makes a small control larger; a wide one keeps a whole screen in view.
   */
  previewWidth?: number;
  /** A larger example for the detail dialog. The card preview is used when this is absent. */
  detail?: ReactNode;
  /** Short rules shown in the detail dialog. Longer guidance lives in the docs. */
  points?: string[];
  /** Repository path of the component. */
  source?: string;
  docsHref?: string;
};

const defaultPreviewWidth = 224;
const maxPreviewScale = 1.4;

/**
 * A filterable grid of live examples. The card shows the thing itself; its name opens a
 * dialog with a larger example and the short notes, and the document icon leads to the rules.
 */
export function Gallery({
  label,
  categories,
  items,
  wide = false,
}: {
  label: string;
  categories: GalleryCategory[];
  items: GalleryItem[];
  wide?: boolean;
}) {
  const allValue = categories[0].value;
  const [category, setCategory] = useState(allValue);
  const [selected, setSelected] = useState<GalleryItem | null>(null);
  const [open, setOpen] = useState(false);

  function show(item: GalleryItem) {
    setSelected(item);
    setOpen(true);
  }

  return (
    <>
      <Tabs value={category} onValueChange={(value) => setCategory(String(value))} className="gap-0">
        <div className={styles.filterBar}>
          <div className={styles.filterScroll}>
            <TabsList aria-label={label} className={cn(styles.tabList, styles.tabListStart)}>
              {categories.map((item) => (
                <TabsTab key={item.value} value={item.value} className={styles.tab}>
                  {item.label}
                </TabsTab>
              ))}
            </TabsList>
          </div>
        </div>
        <div className={styles.galleryBody}>
          {categories.map((entry) => (
            <TabsPanel
              key={entry.value}
              value={entry.value}
              className={cn(styles.galleryGrid, wide && styles.galleryGridWide)}
            >
              {items
                .filter((item) => entry.value === allValue || item.category === entry.value)
                .map((item, index) => (
                  <article
                    key={item.id}
                    id={entry.value === allValue ? item.id : undefined}
                    aria-label={item.name}
                    className={cn(styles.galleryCard, styles.galleryEnter)}
                    style={{ "--ds-enter-delay": `${Math.min(index, 11) * 40}ms` } as CSSProperties}
                  >
                    <div className={cn(styles.galleryPreview, wide && styles.galleryPreviewWide)}>
                      <FitStage contain width={item.previewWidth ?? defaultPreviewWidth} maxScale={maxPreviewScale}>
                        <div className="flex justify-center *:min-w-0">{item.preview}</div>
                      </FitStage>
                    </div>
                    <div className={styles.galleryMeta}>
                      <div className={styles.galleryNameStack}>
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          className={styles.galleryName}
                          onClick={() => show(item)}
                        >
                          {item.name}
                        </button>
                        {item.localName ? (
                          <span lang="ko" className={styles.galleryLocalName}>
                            {item.localName}
                          </span>
                        ) : null}
                      </div>
                      {item.docsHref ? (
                        <div className={styles.galleryActions}>
                          <Link
                            href={item.docsHref}
                            aria-label={`${item.name} 문서 보기`}
                            data-ds-ripple=""
                            className={pillClassName({ variant: "ghost", className: styles.pillIconSmall })}
                          >
                            <DocumentIcon aria-hidden="true" size={16} />
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  </article>
                ))}
            </TabsPanel>
          ))}
        </div>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className={cn(
            styles.tokens,
            "max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto rounded-[var(--ds-radius-panel)] p-6 text-base sm:max-w-[640px]",
            wide && "sm:max-w-[min(1120px,calc(100vw-2rem))]"
          )}
        >
          {selected ? (
            <div className={styles.detail}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <DialogTitle className={styles.detailTitle}>
                    {selected.name}
                    {selected.localName ? (
                      <span lang="ko" className={styles.detailLocalName}>
                        {selected.localName}
                      </span>
                    ) : null}
                  </DialogTitle>
                  <DialogDescription className={styles.detailLead}>{selected.summary}</DialogDescription>
                </div>
                <DialogClose
                  render={
                    <button
                      type="button"
                      aria-label="닫기"
                      data-ds-ripple=""
                      className={pillClassName({ variant: "ghost", className: styles.pillIconSmall })}
                    />
                  }
                >
                  <CloseIcon aria-hidden="true" size={16} />
                </DialogClose>
              </div>
              <div className={styles.detailPreview}>{selected.detail ?? selected.preview}</div>
              {selected.points ? (
                <ul className={styles.detailList}>
                  {selected.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              ) : null}
              {selected.source || selected.docsHref ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {selected.source ? <code className={styles.detailSource}>{selected.source}</code> : <span />}
                  {selected.docsHref ? (
                    <Link
                      href={selected.docsHref}
                      data-ds-ripple=""
                      className={pillClassName({ variant: "secondary", size: "medium" })}
                    >
                      문서에서 규칙 보기
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
