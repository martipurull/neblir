import { StoredRichTextHtml } from "@/app/components/shared/StoredRichTextHtml";

export function BotStoredProse({
  content,
  className,
}: {
  content: string | null | undefined;
  className: string;
}) {
  if (!content?.trim()) {
    return <p className={className}>—</p>;
  }
  return <StoredRichTextHtml content={content} className={className} />;
}
