// Shown after a required field's label. Screen readers get aria-required on the input instead.
export function RequiredMark() {
  return (
    <span aria-hidden className="-ml-1 text-destructive">
      *
    </span>
  );
}

export function FieldError({ id, message }: { id: string; message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}
