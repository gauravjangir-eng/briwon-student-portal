import { ActionForm, FormField, SubmitButton } from "@/components/ui/client";
import { Input, Select, Textarea } from "@/components/ui/input";
import { saveAsset } from "@/lib/actions/assets";
import { ASSET_CATEGORIES, ASSET_CONDITIONS } from "@/lib/erp-validation";
import { humanize } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

export function AssetForm({ a }: { a?: Tables<"assets"> }) {
  const free = !a || ["available", "lost", "retired"].includes(a.status);
  return (
    <ActionForm action={saveAsset} resetOnSuccess={!a}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Name" name="name" required><Input id="name" name="name" maxLength={150} defaultValue={a?.name} placeholder="e.g. Lab laptop 3" /></FormField>
        <FormField label="Category" name="category" required><Select id="category" name="category" defaultValue={a?.category ?? "laptop"}>{ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></FormField>
        <FormField label="Brand / model" name="brand_model"><Input id="brand_model" name="brand_model" maxLength={150} defaultValue={a?.brand_model ?? ""} /></FormField>
        <FormField label="Serial number" name="serial_number"><Input id="serial_number" name="serial_number" maxLength={100} defaultValue={a?.serial_number ?? ""} /></FormField>
        <FormField label="Location" name="location"><Input id="location" name="location" maxLength={150} defaultValue={a?.location ?? ""} placeholder="e.g. Lab 1" /></FormField>
        <FormField label="Condition" name="condition"><Select id="condition" name="condition" defaultValue={a?.condition ?? "good"}>{ASSET_CONDITIONS.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></FormField>
        {a && free && <FormField label="Status" name="status"><Select id="status" name="status" defaultValue={a.status}><option value="available">Available</option><option value="lost">Lost</option><option value="retired">Retired</option></Select></FormField>}
      </div>
      <fieldset className="rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-semibold">Purchase details (from the bill only)</legend>
        <p className="mb-3 text-xs text-muted">Leave empty if you do not have the bill or warranty card. Empty fields show as “Not recorded”; nothing is estimated.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Purchase date" name="purchase_date"><Input id="purchase_date" name="purchase_date" type="date" defaultValue={a?.purchase_date ?? ""} /></FormField>
          <FormField label="Price (₹)" name="purchase_price"><Input id="purchase_price" name="purchase_price" type="number" step="0.01" min={0} defaultValue={a?.purchase_price ?? ""} /></FormField>
          <FormField label="Warranty until" name="warranty_until"><Input id="warranty_until" name="warranty_until" type="date" defaultValue={a?.warranty_until ?? ""} /></FormField>
          <FormField label="Supplier" name="supplier"><Input id="supplier" name="supplier" maxLength={150} defaultValue={a?.supplier ?? ""} /></FormField>
          <FormField label="Invoice no." name="invoice_ref"><Input id="invoice_ref" name="invoice_ref" maxLength={100} defaultValue={a?.invoice_ref ?? ""} /></FormField>
        </div>
      </fieldset>
      <FormField label="Notes" name="notes"><Textarea id="notes" name="notes" maxLength={2000} defaultValue={a?.notes ?? ""} /></FormField>
      <div className="flex justify-end"><SubmitButton>{a ? "Save" : "Add asset"}</SubmitButton></div>
    </ActionForm>
  );
}
