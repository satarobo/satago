'use client';
import { startTransition, useActionState, type FormEvent, type ReactNode } from 'react';
import type { State } from '@/app/admin/actions';

/** Gửi server action mà không để React xoá dữ liệu đã nhập khi có lỗi. */
export function ActionForm({ action, children, className }: { action: (s: State, f: FormData) => Promise<State>; children: ReactNode; className?: string }) {
  const [state, dispatch, pending] = useActionState(action, { ok: null } as State);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(data));
  }
  return (
    <form onSubmit={submit} className={className} aria-busy={pending}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {state.message && <p role="status" className={`col-span-full mt-2 text-sm ${state.ok ? 'text-primary' : 'text-danger'}`}>{state.message}</p>}
      {state.errors && <ul className="col-span-full text-sm text-danger">{Object.entries(state.errors).map(([k, v]) => <li key={k}>{v}</li>)}</ul>}
    </form>
  );
}
