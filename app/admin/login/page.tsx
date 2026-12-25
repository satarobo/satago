import type { Metadata } from 'next';
import { loginAction } from '../actions';
import { ActionForm } from '@/components/action-form';

export const metadata: Metadata = { title: 'Đăng nhập quản trị', robots: { index: false } };
export default function Page() {
  return (
    <main className="wrap max-w-md py-16">
      <img src="/brand/logo.svg" alt="SataGo" className="mx-auto w-[180px]" />
      <h1 className="h2 mt-6 text-center">Đăng nhập quản trị</h1>
      <ActionForm action={loginAction} className="card mt-6 grid gap-4">
        <label><span className="label">Email</span><input name="email" type="email" required autoComplete="username" className="input" /></label>
        <label><span className="label">Mật khẩu</span><input name="password" type="password" required autoComplete="current-password" className="input" /></label>
        <button className="btn-primary">Đăng nhập</button>
      </ActionForm>
    </main>
  );
}
