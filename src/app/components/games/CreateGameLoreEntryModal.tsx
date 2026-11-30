"use client";

import { GameFormModal } from "@/app/components/games/shared/GameFormModal";
import { GameModalRichTextField } from "@/app/components/games/shared/GameModalRichTextField";
import { TextField } from "@/app/components/shared/TextField";
import { FieldLabel } from "@/app/components/shared/FieldLabel";
import { RadioGroup } from "@/app/components/shared/RadioGroup";
import { Button } from "@/app/components/shared/Button";
import { FilePicker } from "@/app/components/shared/FilePicker";
import { RichTextToolbar } from "@/app/components/shared/RichTextToolbar";
import {
  EMPTY_RICH_TEXT_DOC,
  sanitizeRichTextJsonDoc,
} from "@/app/lib/tiptap/richTextJsonDoc";
import { RICH_TEXT_EXTENSIONS } from "@/app/lib/tiptap/richText";
import {
  DOCUMENT_IMAGE_MAX_SIZE_BYTES,
  DOCUMENT_IMAGE_MAX_SIZE_LABEL,
  PDF_MAX_SIZE_BYTES,
  PDF_MAX_SIZE_LABEL,
} from "@/app/lib/constants/uploadLimits";
import {
  createReferenceEntry,
  updateReferenceEntry,
} from "@/lib/api/referenceEntries";
import {
  createReferenceEntryAttachment,
  deleteReferenceEntryAttachment,
  deleteUploadedLoreFile,
  getReferenceEntryAttachments,
  requestLoreAttachmentUploadUrl,
  uploadLoreFileToStorage,
} from "@/lib/api/loreAttachments";
import type {
  ReferenceAccess,
  ReferenceEntry,
} from "@/app/lib/types/reference";
import type { ReferenceEntryAttachment } from "@/app/lib/types/referenceEntryAttachment";
import { tryUploadPdfPage1Thumbnail } from "@/app/lib/pdfPage1Thumbnail";
import { isImageFileName, isPdfFileName } from "@/app/lib/r2UploadKeys";
import type { JSONContent } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import useSWR from "swr";

type CreateGameLoreEntryModalProps = {
  isOpen: boolean;
  gameId: string;
  gameName: string;
  mode?: "create" | "edit";
  entry?: ReferenceEntry | null;
  onClose: () => void;
  onSuccess?: () => void;
};

type PendingLoreAttachment = {
  fileKey: string;
  fileName: string;
  fileSizeBytes: number;
  thumbnailKey?: string;
};

function slugifyTitle(title: string): string {
  const base = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const fallback = "lore-entry";
  return `${base || fallback}-${Date.now().toString(36)}`;
}

export function CreateGameLoreEntryModal({
  isOpen,
  gameId,
  gameName,
  mode = "create",
  entry = null,
  onClose,
  onSuccess,
}: CreateGameLoreEntryModalProps) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [richTextSyncKey, setRichTextSyncKey] = useState(0);
  const [tagsInput, setTagsInput] = useState("");
  const [access, setAccess] = useState<ReferenceAccess>("PLAYER");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingLoreAttachment[]
  >([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<
    string | null
  >(null);

  const isEditMode = mode === "edit" && Boolean(entry);
  const draftKey = !isOpen
    ? "closed"
    : isEditMode && entry
      ? `edit:${entry.id}`
      : "create";
  const [seenDraftKey, setSeenDraftKey] = useState<string | null>(null);

  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: EMPTY_RICH_TEXT_DOC,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          "min-h-[11rem] outline-none text-sm text-white leading-relaxed focus:outline-none caret-white selection:bg-paleBlue/25 selection:text-black",
      },
    },
  });

  const { data: existingAttachments = [], mutate: mutateAttachments } = useSWR<
    ReferenceEntryAttachment[]
  >(
    isOpen && isEditMode && entry ? ["lore-attachments", entry.id] : null,
    ([, entryId]) => getReferenceEntryAttachments(entryId as string)
  );

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const editorContent =
      isOpen && isEditMode && entry
        ? entry.contentJson && typeof entry.contentJson === "object"
          ? entry.contentJson
          : (entry.contentHtml ?? EMPTY_RICH_TEXT_DOC)
        : EMPTY_RICH_TEXT_DOC;
    editor.commands.setContent(editorContent);
    // The body editor is a TipTap instance. Reload it when that instance
    // appears or the open draft changes, not when the form fields change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, draftKey]);

  const submitDisabled = useMemo(
    () => submitting || uploadingAttachment || title.trim().length === 0,
    [submitting, title, uploadingAttachment]
  );

  const cleanupPending = () => {
    for (const attachment of pendingAttachments) {
      void deleteUploadedLoreFile(attachment.fileKey);
      if (attachment.thumbnailKey) {
        void deleteUploadedLoreFile(attachment.thumbnailKey);
      }
    }
    setPendingAttachments([]);
  };

  const resetForm = () => {
    setError(null);
    setTitle("");
    setSummary("");
    setRichTextSyncKey((key) => key + 1);
    setTagsInput("");
    setAccess("PLAYER");
    editor?.commands.setContent(EMPTY_RICH_TEXT_DOC);
    setPendingAttachments([]);
  };

  const handleClose = () => {
    if (submitting || uploadingAttachment) return;
    cleanupPending();
    resetForm();
    onClose();
  };

  const addAttachmentFile = async (file: File | null) => {
    if (!file) return;
    const isPdf = file.type === "application/pdf" || isPdfFileName(file.name);
    if (isPdf) {
      if (file.size > PDF_MAX_SIZE_BYTES) {
        setError(`PDF must be ${PDF_MAX_SIZE_LABEL} or smaller.`);
        return;
      }
    } else if (isImageFileName(file.name)) {
      if (file.size > DOCUMENT_IMAGE_MAX_SIZE_BYTES) {
        setError(`Image must be ${DOCUMENT_IMAGE_MAX_SIZE_LABEL} or smaller.`);
        return;
      }
    } else {
      setError("Please choose an image (PNG, JPEG, GIF, WebP) or a PDF.");
      return;
    }

    setUploadingAttachment(true);
    setError(null);
    try {
      const { fileKey, uploadUrl, thumbnailFileKey, thumbnailUploadUrl } =
        await requestLoreAttachmentUploadUrl({
          gameId,
          referenceEntryId: isEditMode && entry ? entry.id : undefined,
          fileName: file.name,
          fileSizeBytes: file.size,
        });
      await uploadLoreFileToStorage(uploadUrl, file);
      const thumbnailKey = isPdf
        ? await tryUploadPdfPage1Thumbnail({
            pdf: file,
            thumbnailFileKey,
            thumbnailUploadUrl,
          })
        : undefined;
      const payload = {
        fileKey,
        fileName: file.name,
        fileSizeBytes: file.size,
        ...(thumbnailKey ? { thumbnailKey } : {}),
      };
      if (isEditMode && entry) {
        await createReferenceEntryAttachment(entry.id, payload);
        await mutateAttachments();
      } else {
        setPendingAttachments((current) => [...current, payload]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not upload attachment."
      );
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Title is required.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const contentJson: JSONContent = sanitizeRichTextJsonDoc(
        editor?.getJSON() ?? EMPTY_RICH_TEXT_DOC
      );
      const tags = tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (isEditMode && entry) {
        await updateReferenceEntry(entry.id, {
          title: trimmedTitle,
          summary: summary.trim() || null,
          access,
          tags,
          contentJson,
        });
      } else {
        const created = await createReferenceEntry({
          category: "CAMPAIGN_LORE",
          gameId,
          title: trimmedTitle,
          slug: slugifyTitle(trimmedTitle),
          summary: summary.trim() || null,
          access,
          tags,
          sortOrder: 0,
          contentJson,
        });
        for (const attachment of pendingAttachments) {
          await createReferenceEntryAttachment(created.id, attachment);
        }
      }
      resetForm();
      onClose();
      onSuccess?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEditMode
            ? "Could not update lore entry."
            : "Could not create lore entry."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (seenDraftKey !== draftKey) {
    setSeenDraftKey(draftKey);
    setTitle(isEditMode && entry ? entry.title : "");
    setSummary(isEditMode && entry ? (entry.summary ?? "") : "");
    setRichTextSyncKey((key) => key + 1);
    setTagsInput(isEditMode && entry ? entry.tags.join(", ") : "");
    setAccess(isEditMode && entry ? entry.access : "PLAYER");
  }

  return (
    <GameFormModal
      isOpen={isOpen}
      title={`${isEditMode ? "Edit" : "Create"} lore entry — ${gameName}`}
      subtitle={
        isEditMode
          ? "Update this campaign lore note linked to this game."
          : "Add a campaign lore note linked to this game."
      }
      titleId="create-game-lore-entry-title"
      error={error}
      onClose={handleClose}
      onSubmit={(e) => void handleSubmit(e)}
      submitting={submitting}
      submitLabel={isEditMode ? "Save lore entry" : "Create lore entry"}
      submittingLabel={isEditMode ? "Saving…" : "Creating…"}
      submitDisabled={submitDisabled}
    >
      <div>
        <FieldLabel id="game-lore-title" label="Title" required />
        <TextField
          id="game-lore-title"
          type="text"
          variant="dark"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. A history of the Northern Federation"
          disabled={submitting}
        />
      </div>

      <GameModalRichTextField
        id="game-lore-summary"
        label="Summary"
        value={summary}
        onChange={setSummary}
        disabled={submitting}
        syncKey={richTextSyncKey}
      />

      <div>
        <FieldLabel id="game-lore-tags" label="Tags" />
        <TextField
          id="game-lore-tags"
          type="text"
          variant="dark"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder="e.g. history, factions, economy"
          disabled={submitting}
        />
        <p className="mt-1 text-xs text-white/70">Separate tags with commas.</p>
      </div>

      <div>
        <p className="mb-2 text-sm font-bold text-white lg:text-center">
          Access
        </p>
        <RadioGroup
          name="game-lore-access"
          value={access}
          onChange={(value) => setAccess(value as ReferenceAccess)}
          options={[
            { value: "PLAYER", label: "Player" },
            { value: "GAME_MASTER", label: "Game master" },
          ]}
          tone="inverse"
          variant="boxed"
          disabled={submitting}
        />
      </div>

      <div>
        <FieldLabel id="game-lore-content" label="Content" />
        <div
          id="game-lore-content"
          className="rich-text-content rounded border-2 border-white/50 bg-transparent px-3 py-2 text-white shadow-sm [&_.ProseMirror]:min-h-[11rem] [&_.ProseMirror]:text-sm [&_.ProseMirror]:outline-none [&_.ProseMirror_a]:text-white [&_.ProseMirror_a]:underline"
        >
          {editor ? (
            <>
              <RichTextToolbar editor={editor} variant="dark" />
              <EditorContent editor={editor} />
            </>
          ) : (
            <p className="text-sm text-white/70">Loading editor…</p>
          )}
        </div>
      </div>

      <div>
        <FieldLabel id="game-lore-attachments" label="Attachments" />
        <p className="mb-2 text-xs text-white/70">
          Optional images (max {DOCUMENT_IMAGE_MAX_SIZE_LABEL}) or PDFs (max{" "}
          {PDF_MAX_SIZE_LABEL}) players can open or download with this lore
          entry.
        </p>
        {isEditMode && existingAttachments.length > 0 ? (
          <ul className="mb-2 space-y-1">
            {existingAttachments.map((attachment) => (
              <li
                key={attachment.id}
                className="flex items-center justify-between gap-2 text-xs text-white/80"
              >
                <span className="truncate">{attachment.fileName}</span>
                <Button
                  type="button"
                  variant="danger"
                  className="text-xs"
                  fullWidth={false}
                  disabled={
                    submitting || deletingAttachmentId === attachment.id
                  }
                  onClick={() => {
                    if (!entry) return;
                    setDeletingAttachmentId(attachment.id);
                    void deleteReferenceEntryAttachment(entry.id, attachment.id)
                      .then(async () => {
                        await mutateAttachments();
                      })
                      .finally(() => {
                        setDeletingAttachmentId(null);
                      });
                  }}
                >
                  {deletingAttachmentId === attachment.id
                    ? "Removing…"
                    : "Remove"}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {pendingAttachments.length > 0 ? (
          <ul className="mb-2 space-y-1">
            {pendingAttachments.map((attachment) => (
              <li
                key={attachment.fileKey}
                className="flex items-center justify-between gap-2 text-xs text-white/80"
              >
                <span className="truncate">{attachment.fileName}</span>
                <Button
                  type="button"
                  variant="danger"
                  className="text-xs"
                  fullWidth={false}
                  disabled={submitting}
                  onClick={() => {
                    void deleteUploadedLoreFile(attachment.fileKey);
                    setPendingAttachments((current) =>
                      current.filter(
                        (item) => item.fileKey !== attachment.fileKey
                      )
                    );
                  }}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <FilePicker
          id="game-lore-attachments"
          chrome="button"
          buttonLabel={uploadingAttachment ? "Uploading…" : "Add file"}
          accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,.pdf"
          disabled={submitting || uploadingAttachment}
          onFile={(nextFile) => {
            void addAttachmentFile(nextFile);
          }}
        />
      </div>
    </GameFormModal>
  );
}
