import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="wrap py-20 text-center">
      <h1 className="h1">Không tìm thấy trang</h1>
      <p className="mt-3 text-muted">Trang có thể đã đổi địa chỉ hoặc chưa được công bố.</p>
      <p className="mt-6 flex justify-center gap-3"><Link className="btn-primary" href="/">Về trang chủ</Link><Link className="btn-outline" href="/tim-kiem">Tìm kiếm</Link></p>
    </main>
  );
}
