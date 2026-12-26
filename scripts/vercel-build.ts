import { execFileSync } from 'node:child_process';

/** Chỉ bản chính thức mới được đổi cấu trúc cơ sở dữ liệu; bản xem thử thì không. */
const run = (args: string[]) => execFileSync(process.execPath, args, { stdio: 'inherit' });
if (process.env.VERCEL_ENV === 'production') run(['node_modules/tsx/dist/cli.mjs', 'scripts/migrate.ts']);
run(['node_modules/next/dist/bin/next', 'build']);
