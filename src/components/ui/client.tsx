"use client";
import * as React from "react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button, type ButtonProps } from "./button";
import { Field } from "./input";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions/result";
import { UPLOADED_PREFIX, uploadPath, validateFile } from "@/lib/file-rules";

type Action = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

const FormStateContext = React.createContext<ActionResult | null>(null);
/** True while a form's files are being uploaded or its action is running (submitted by code, not the browser). */
const BusyContext = React.createContext<"uploading" | "saving" | null>(null);

/**
 * Uploads the files chosen in a form straight from the browser to Supabase Storage, so large files
 * never pass through the web server (Vercel caps requests at 4.5 MB). It applies to file inputs with
 * `data-bucket` and `data-folder` (`{field}` in the folder is replaced by that form field's value).
 * Storage policies decide whether this user may write there, and the server action checks the
 * result again (`takeFile`). Returns the form data with each file replaced by a reference.
 */
export async function prepareUploads(form: HTMLFormElement): Promise<{ formData: FormData } | { error: string; field: string }> {
  const formData = new FormData(form);
  const inputs = Array.from(form.querySelectorAll<HTMLInputElement>("input[type=file][data-bucket][data-folder]"));
  // The Supabase browser library (~70 KB gzipped) is loaded only when a form actually uploads a file,
  // so the dozens of pages that use ActionForm don't download it on every visit.
  let supabase: ReturnType<typeof import("@/lib/supabase/client").createClient> | null = null;
  for (const input of inputs) {
    const file = input.files?.[0];
    if (!file || file.size === 0) continue;
    const problem = validateFile(file, input.dataset.allowed?.split(","));
    if (problem) return { error: problem, field: input.name };
    const folder = input.dataset.folder!.replace(/\{(\w+)\}/g, (_, k: string) => String(formData.get(k) ?? ""));
    if (!folder || folder.split("/").some((part) => !part)) return { error: "Fill in the form before adding the file.", field: input.name };
    const path = uploadPath(folder, file.name, file.type);
    supabase ??= (await import("@/lib/supabase/client")).createClient();
    const { error } = await supabase.storage.from(input.dataset.bucket!).upload(path, file, { contentType: file.type, upsert: false });
    if (error) return { error: "Upload failed. Check your connection, or you may not have permission to upload here.", field: input.name };
    formData.set(input.name, UPLOADED_PREFIX + JSON.stringify({ path, name: file.name }));
  }
  return { formData };
}

/** Submit handler for forms with direct uploads: uploads first, then runs the action with the references. */
export function useUploadingSubmit(formAction: (formData: FormData) => void, isPending: boolean, onError?: (message: string, field: string) => void) {
  const [uploading, setUploading] = useState(false);
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget;
    const hasFiles = Array.from(form.querySelectorAll<HTMLInputElement>("input[type=file][data-bucket][data-folder]")).some((i) => (i.files?.length ?? 0) > 0);
    if (!hasFiles) return; // no files: the browser submits the form normally
    e.preventDefault();
    if (uploading || isPending) return;
    setUploading(true);
    try {
      const result = await prepareUploads(form);
      if ("error" in result) { (onError ?? ((m: string) => toast.error(m)))(result.error, result.field); return; }
      startTransition(() => formAction(result.formData));
    } finally {
      setUploading(false);
    }
  };
  const busy: "uploading" | "saving" | null = uploading ? "uploading" : isPending ? "saving" : null;
  return { onSubmit, busy };
}
const DialogCloseContext = React.createContext<(() => void) | null>(null);

/**
 * React 19 resets a form after every action, which wipes what the user typed when the server
 * returns validation errors. This blocks that automatic reset; call `reset()` to clear on purpose.
 */
export function useKeepFormValues() {
  const ref = useRef<HTMLFormElement>(null);
  const allow = useRef(false);
  // A native listener is needed: React does not run its own onReset handler for the reset it triggers.
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    const block = (e: Event) => { if (!allow.current) e.preventDefault(); };
    form.addEventListener("reset", block);
    return () => form.removeEventListener("reset", block);
  }, []);
  const reset = () => { allow.current = true; ref.current?.reset(); allow.current = false; };
  return { ref, reset };
}

export function ActionForm({
  action, children, className, resetOnSuccess = false, redirectTo, onSuccessClose = true, successToast = true, onSuccess,
}: {
  action: Action; children: React.ReactNode; className?: string; resetOnSuccess?: boolean; redirectTo?: string; onSuccessClose?: boolean; successToast?: boolean;
  /** Called with the result after a successful submit (e.g. to show what the action returned) */
  onSuccess?: (state: ActionResult) => void;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const { ref, reset } = useKeepFormValues();
  const { onSubmit, busy } = useUploadingSubmit(formAction, isPending);
  const close = React.useContext(DialogCloseContext);
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      if (successToast && state.message) toast.success(state.message);
      if (resetOnSuccess) reset();
      onSuccess?.(state);
      if (onSuccessClose) close?.();
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    } else if (state.message) {
      toast.error(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <FormStateContext.Provider value={state}>
      <BusyContext.Provider value={busy}>
        <form ref={ref} action={formAction} onSubmit={onSubmit} className={cn("space-y-4", className)} noValidate>
          {children}
        </form>
      </BusyContext.Provider>
    </FormStateContext.Provider>
  );
}

/** Just the server-side error for one field of the surrounding ActionForm (for inputs laid out in a table). */
export function FieldError({ name }: { name: string }) {
  const state = React.useContext(FormStateContext);
  const msg = state?.errors?.[name]?.[0];
  return msg ? <p className="mt-1 text-xs text-red-600" role="alert">{msg}</p> : null;
}

/** Field that shows server-side validation errors from the surrounding ActionForm. */
export function FormField(props: Omit<React.ComponentProps<typeof Field>, "error">) {
  const state = React.useContext(FormStateContext);
  return <Field {...props} error={props.name ? state?.errors?.[props.name] : undefined} />;
}

export function SubmitButton({ children, pendingText, disabled, ...props }: ButtonProps & { pendingText?: string }) {
  const { pending: formPending } = useFormStatus();
  const busy = React.useContext(BusyContext);
  const pending = formPending || busy !== null;
  return (
    <Button type="submit" {...props} disabled={pending || disabled} aria-busy={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? (busy === "uploading" ? "Uploading…" : (pendingText ?? "Saving…")) : children}
    </Button>
  );
}

/** Lets a hand-written form (not ActionForm) show the uploading / saving state on its SubmitButton. */
export function BusyProvider({ value, children }: { value: "uploading" | "saving" | null; children: React.ReactNode }) {
  return <BusyContext.Provider value={value}>{children}</BusyContext.Provider>;
}

export function Dialog({ trigger, title, description, children, wide, defaultOpen = false }: { trigger: React.ReactNode; title: string; description?: string; children: React.ReactNode; wide?: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-brand-950/40 backdrop-blur-[2px] data-[state=open]:animate-in" />
        <DialogPrimitive.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100vw-1.5rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-white p-4 shadow-2xl sm:w-[calc(100vw-2rem)] sm:p-6",
            wide ? "max-w-2xl" : "max-w-lg",
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-lg font-semibold text-ink">{title}</DialogPrimitive.Title>
              {description ? <DialogPrimitive.Description className="mt-1 text-sm text-muted">{description}</DialogPrimitive.Description>
                : <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close className="-m-1 shrink-0 rounded-lg p-2 text-muted hover:bg-slate-100" aria-label="Close"><X className="size-5" /></DialogPrimitive.Close>
          </div>
          <DialogCloseContext.Provider value={() => setOpen(false)}>{children}</DialogCloseContext.Provider>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** A button that asks for confirmation, then runs a server action with hidden fields. */
export function ConfirmAction({
  action, fields, label, title, description, confirmLabel = "Confirm", variant = "outline", size = "sm", confirmVariant = "primary", reasonField,
}: {
  action: Action; fields: Record<string, string>; label: React.ReactNode; title: string; description?: string; confirmLabel?: string;
  variant?: ButtonProps["variant"]; size?: ButtonProps["size"]; confirmVariant?: ButtonProps["variant"]; reasonField?: { name: string; label: string };
}) {
  return (
    <Dialog trigger={<Button variant={variant} size={size} type="button">{label}</Button>} title={title} description={description}>
      <ActionForm action={action}>
        {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {reasonField && (
          <FormField label={reasonField.label} name={reasonField.name} required>
            <textarea id={reasonField.name} name={reasonField.name} required minLength={5}
              className="min-h-20 w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-100" />
          </FormField>
        )}
        <div className="flex justify-end gap-2">
          <DialogPrimitive.Close asChild><Button type="button" variant="outline">Cancel</Button></DialogPrimitive.Close>
          <SubmitButton variant={confirmVariant}>{confirmLabel}</SubmitButton>
        </div>
      </ActionForm>
    </Dialog>
  );
}
