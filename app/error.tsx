'use client';
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="wrap py-20 text-center">
      <h1 className="h2">Có lỗi xảy ra</h1>
      <p className="mt-3 text-muted">Vui lòng thử lại. Nếu vẫn lỗi, kiểm tra cơ sở dữ liệu đang chạy.</p>
      <button className="btn-primary mt-6" onClick={reset}>Thử lại</button>
    </main>
  );
}
