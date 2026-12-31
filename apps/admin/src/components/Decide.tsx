'use client';
import { useActionState } from 'react';
import { Alert, Button, Input } from './ui';

type State = { error?: string };

/** «yes» without a word, «no» with a reason. */
export function Decide({
  action,
  about,
  yes,
  no,
  word = 'دلیل',
}: {
  action: (state: State, form: FormData) => Promise<State>;
  about: string;
  yes?: { value: string; label: string };
  no?: { value: string; label: string };
  /** what has to be written for «no» */
  word?: string;
}) {
  const [state, act, pending] = useActionState(action, {});
  return (
    <form action={act} className="space-y-2">
      {state.error && <Alert>{state.error}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        {yes && (
          <Button type="submit" name="decision" value={yes.value} disabled={pending}>
            {yes.label}
          </Button>
        )}
        {no && (
          <>
            <Input
              name="reason"
              aria-label={`${word} ${no.label}: ${about}`}
              placeholder={`${word} ${no.label}`}
              className="w-48! flex-1"
            />
            <Button
              type="submit"
              name="decision"
              value={no.value}
              variant="danger"
              disabled={pending}
            >
              {no.label}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
