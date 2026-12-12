# football-web

Web một người dùng để theo dõi và phân tích trận bóng: Next.js trên Vercel, Supabase (Postgres, Auth, Cron), dữ liệu iSportsAPI, phân tích bằng Claude hoặc Gemini. Đặc tả gốc: `../docs/Ý tưởng web theo dõi và phân tích trận bóng.md`.

> **Giai đoạn thử nghiệm: đã bỏ đăng nhập.** Mọi trang và API mở cho bất kỳ ai có địa chỉ web (chỉ `/api/cron` còn kiểm tra `CRON_SECRET`). Người khác có địa chỉ có thể xem khóa đã lưu (4 ký tự cuối), đổi cài đặt và bấm Phân tích tốn tiền AI của bạn. Nên bật **Vercel Deployment Protection** hoặc thêm lại đăng nhập trước khi dùng lâu dài.

## Cài đặt lần đầu

### 1. Supabase (vùng Singapore)

1. Tạo dự án, vùng **Southeast Asia (Singapore)**.
2. **SQL Editor**: chạy `supabase/migrations/20261212000001_init.sql` (tạo bảng, bật RLS, prompt mặc định).
   Tiếp theo chạy `supabase/migrations/20261212000003_api_keys.sql` (bảng nhiều khóa API; tự chuyển khóa cũ sang).
   Hoặc đặt `SUPABASE_DB_URL` (Supabase → Connect → Session pooler) trong `.env.local` rồi chạy `npm run db:migrate`: lệnh tự chạy các file chưa chạy (trừ file cron) và ghi nhận vào bảng `_migrations`.
3. Lấy ở **Project Settings → API Keys**: URL dự án và *secret key*.

### 2. Vercel

1. Đẩy thư mục này lên GitHub, rồi **Import** vào Vercel (Root Directory: `football-web` nếu repo chứa cả `docs`).
2. Vùng chạy hàm đã đặt sẵn `sin1` (Singapore) trong `vercel.json`.
3. Thêm biến môi trường (xem `.env.example`):

| Tên | Giá trị |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL dự án Supabase |
| `SUPABASE_SECRET_KEY` | secret key |
| `APP_SECRET` | chuỗi ngẫu nhiên dài (`openssl rand -base64 48`). Đổi giá trị này thì phải dán lại các khóa API |
| `CRON_SECRET` | chuỗi ngẫu nhiên khác |

4. Deploy. Ghi lại địa chỉ, ví dụ `https://ten-du-an.vercel.app`.

### 3. Lịch việc nền (Supabase Cron)

Trong SQL Editor của Supabase:

```sql
select vault.create_secret('https://ten-du-an.vercel.app', 'app_url');
select vault.create_secret('<giá trị CRON_SECRET>', 'cron_secret');
```

Rồi chạy `supabase/migrations/20261212000002_cron.sql`. Kiểm tra: `select * from cron.job;` và sau vài phút `select * from net._http_response order by created desc limit 5;`.

### 4. Trong web

1. Vào **Cài đặt → Khóa API**: dán khóa iSports, Claude, Gemini, bấm **Kiểm tra**.
   *Nên đổi khóa iSports hiện tại trước khi đưa web lên mạng.*
2. **Cài đặt → Việc nền → Nạp bù 30 ngày** (mỗi 2 phút nạp một ngày, khoảng 1 giờ là xong). Khóa dùng thử iSports hết hạn khoảng 19/12, nên làm ngay.
3. Gắn sao các giải hay xem, điền tên model Gemini nếu dùng.

## Chạy ở máy

```bash
npm install
cp .env.example .env.local   # điền giá trị
npm run dev                  # http://localhost:3000
npm test                     # kiểm thử phần tính toán (calc)
npm run build                # phải chạy được trước khi gộp vào main
```

## Cấu trúc

Theo mục 2 của đặc tả: `src/app` chỉ khai báo đường dẫn; `src/frontend` chạy ở trình duyệt; `src/backend` chỉ chạy ở máy chủ (`isports`, `ai`, `calc`, `db`, `services`, `jobs`, `security`); `src/shared` là kiểu và schema dùng chung. Mọi `route.ts` chỉ import từ `src/backend/api.ts`.

| Việc nền | Lịch | File |
| --- | --- | --- |
| schedule | 5 phút | `src/backend/jobs/schedule.ts` |
| stats | 30 phút | `src/backend/jobs/stats.ts` |
| odds | 5 phút | `src/backend/jobs/odds.ts` |
| settle | 10 phút | `src/backend/jobs/settle.ts` |
| cleanup | 03:30 giờ VN | `src/backend/jobs/cleanup.ts` |
| backfill | 2 phút, chỉ khi có hàng đợi | `src/backend/jobs/backfill.ts` |

## Giả định cần xác nhận với dữ liệu thật (mục 11)

Code đọc dữ liệu iSports theo kiểu "chịu lỗi": thiếu trường thì ghi KHÔNG CÓ chứ không điền 0. Các điểm sau đang là giả định, chỉnh trong `src/backend/isports/parse.ts` khi có phản hồi thật:

- **Mã trạng thái `schedule`**: 0 chưa đá, 1–5 đang đá, -1 kết thúc, -10/-12/-14 hủy, dừng, hoãn (`src/shared/constants.ts`).
- **Tham số `date`** tính theo GMT+0 (tài liệu `stats` và `events` ghi vậy). Việc schedule lấy từ hôm kia đến 6 ngày tới theo GMT+0 để phủ đủ ngày giờ Việt Nam.
- **Số không nhãn trong `analysis`**: hai số đầu sau mã đội khách được đọc là tỷ số chủ – khách.
- **Kèo góc**: trường `odds` đọc là `mốc,giá chủ/tài,giá khách/xỉu`.
- **`standing/league`, `injury`**: chưa rõ cấu trúc, hiển thị dạng bảng chung. **`lineups`** theo tài liệu (`homeLineup`, `awayLineup`, `isPreview=true`, giới hạn 60 giây/lần).
- **Mã nhà cái** 3, 8, 47 (Crown, Bet365, Pinnacle).
- **Supabase Cron chờ đủ lâu**: `pg_net` đặt `timeout_milliseconds = 300000`; hàm Vercel đặt `maxDuration = 300`.
- **`updateTime` của `schedule`**: nếu iSports không trả trường này thì việc schedule ghi lại toàn bộ trận của ngày đó (vẫn chạy được, chỉ tốn ghi hơn).

## AI

- Claude: gọi bằng `@anthropic-ai/sdk` với structured outputs (`output_config.format`), model mặc định `claude-sonnet-5-5`. Đã bật **dự phòng phía máy chủ** (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`): nếu model từ chối vì bộ lọc an toàn, API tự chạy lại trên model dự phòng; bỏ trong `src/backend/ai/claude.ts` nếu không muốn.
- Gemini: `@google/genai`, ép JSON bằng `responseJsonSchema`.
- Kết quả được kiểm tra đủ bốn loại kèo, mốc và giá phải khớp dữ liệu đã gửi; sai thì gọi lại một lần, vẫn sai thì báo lỗi. Cùng dữ liệu + prompt + model thì trả kết quả cũ (nút "Chạy lại mới" để bỏ qua).
