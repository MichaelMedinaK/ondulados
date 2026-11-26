"use client";

import { useFormStatus } from "react-dom";
import { Spinner } from "./Spinner";

interface SubmitButtonProps {
  children: React.ReactNode;
  pendingLabel: string;
}

export function SubmitButton({ children, pendingLabel }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full">
      {pending && <Spinner />}
      {pending ? pendingLabel : children}
    </button>
  );
}
