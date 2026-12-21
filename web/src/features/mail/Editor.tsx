// The letter's body: TipTap, like the official app, so the HTML it stores is the same kind (<p>, <strong>, <em>, <u>,
// <a>, lists). Bold, italic, underline, links and lists; files dropped or pasted in go to the attachments instead.
import { EditorContent, useEditor, useEditorState, type Editor as TipTap } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Italic, Link2, List, ListOrdered, Underline, Unlink } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/utils";
import s from "../../ui/Rich.module.css";

export interface EditorHandle {
  focus: () => void;
}

interface Props {
  html: string;
  /** `text` is the plain text, for the length limit and the "is it empty" check. */
  onChange: (html: string, text: string) => void;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  ref?: Ref<EditorHandle>;
}

/** A bare address or domain gets https://; mailto:, tel: and full URLs stay as they are. */
function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`;
  return `https://${v.replace(/^\/+/, "")}`;
}

function ToolButton({ label, active, onClick, disabled, children }: { label: string; active?: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the selection in the editor.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50 aria-pressed:bg-accent aria-pressed:text-foreground pointer-coarse:size-11"
    >
      {children}
    </button>
  );
}

function LinkBar({ editor, onDone }: { editor: TipTap; onDone: () => void }) {
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const [url, setUrl] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const apply = () => {
    const href = normalizeUrl(url);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!href) chain.unsetLink().run();
    else if (editor.state.selection.empty && !editor.isActive("link")) {
      // Nothing selected: insert the address itself as the link text.
      chain.insertContent({ type: "text", text: url.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
    onDone();
  };

  return (
    <div className="flex items-center gap-2 border-b py-1.5">
      <input
        ref={input}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            editor.commands.focus();
            onDone();
          }
        }}
        placeholder="https://…"
        aria-label="Saites adrese"
        className="min-h-8 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-sm outline-none focus:border-ring pointer-coarse:min-h-11"
      />
      <button type="button" onClick={apply} className="h-8 rounded-md px-3 text-sm font-medium text-primary hover:bg-accent pointer-coarse:h-11">
        {current ? "Saglabāt" : "Pievienot"}
      </button>
      <button
        type="button"
        onClick={() => {
          editor.commands.focus();
          onDone();
        }}
        className="h-8 rounded-md px-3 text-sm text-muted-foreground hover:bg-accent pointer-coarse:h-11"
      >
        Atcelt
      </button>
    </div>
  );
}

export function Editor({ html, onChange, onFiles, disabled, invalid, describedBy, ref }: Props) {
  const [linking, setLinking] = useState(false);
  const filesRef = useRef(onFiles);
  filesRef.current = onFiles;
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow" } },
      }),
      Placeholder.configure({ placeholder: "Raksti vēstuli šeit" }),
    ],
    content: html,
    editable: !disabled,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Vēstules teksts",
        class: cn(s.rich, "min-h-56 flex-1 py-4 text-base leading-relaxed outline-none sm:min-h-72"),
      },
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return false;
        event.preventDefault();
        filesRef.current(files);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (!files.length) return false;
        filesRef.current(files);
        return true;
      },
    },
    onUpdate: ({ editor }) => changeRef.current(editor.isEmpty ? "<p></p>" : editor.getHTML(), editor.getText()),
  });

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    const el = editor.view.dom;
    el.setAttribute("aria-invalid", String(!!invalid));
    if (describedBy) el.setAttribute("aria-describedby", describedBy);
  }, [editor, invalid, describedBy]);

  useEffect(() => {
    if (!ref || !editor) return;
    const handle: EditorHandle = { focus: () => editor.commands.focus() };
    if (typeof ref === "function") ref(handle);
    else ref.current = handle;
  }, [ref, editor]);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: !!e?.isActive("bold"),
      italic: !!e?.isActive("italic"),
      underline: !!e?.isActive("underline"),
      link: !!e?.isActive("link"),
      bullet: !!e?.isActive("bulletList"),
      ordered: !!e?.isActive("orderedList"),
    }),
  });

  if (!editor) return null;
  const off = disabled;

  return (
    <div className="flex flex-1 flex-col">
      <div role="toolbar" aria-label="Noformējums" className="flex flex-wrap items-center gap-0.5 border-b py-1">
        <ToolButton label="Treknraksts (Ctrl+B)" active={state?.bold} disabled={off} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold aria-hidden size={16} />
        </ToolButton>
        <ToolButton label="Slīpraksts (Ctrl+I)" active={state?.italic} disabled={off} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic aria-hidden size={16} />
        </ToolButton>
        <ToolButton label="Pasvītrot (Ctrl+U)" active={state?.underline} disabled={off} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <Underline aria-hidden size={16} />
        </ToolButton>
        <span aria-hidden className="mx-1 h-5 w-px bg-border max-[359px]:hidden" />
        <ToolButton label="Saite" active={state?.link || linking} disabled={off} onClick={() => setLinking((v) => !v)}>
          <Link2 aria-hidden size={16} />
        </ToolButton>
        {state?.link && (
          <ToolButton label="Noņemt saiti" disabled={off} onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}>
            <Unlink aria-hidden size={16} />
          </ToolButton>
        )}
        <span aria-hidden className="mx-1 h-5 w-px bg-border max-[359px]:hidden" />
        <ToolButton label="Saraksts" active={state?.bullet} disabled={off} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List aria-hidden size={16} />
        </ToolButton>
        <ToolButton label="Numurēts saraksts" active={state?.ordered} disabled={off} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered aria-hidden size={16} />
        </ToolButton>
      </div>
      {linking && <LinkBar editor={editor} onDone={() => setLinking(false)} />}
      <EditorContent editor={editor} className="flex flex-1 flex-col" />
    </div>
  );
}
