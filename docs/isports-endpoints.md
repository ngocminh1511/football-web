# Các endpoint iSports và cách tính lượt gọi

Tài liệu này dùng để chuẩn bị cho việc giảm lượt gọi iSports. Nội dung đã đối chiếu với tài liệu chính thức iSports (`https://www.isportsapi.com/en/docs.html?id=N`, đọc ngày 16/12/2026) và với code hiện tại (`src/backend/isports/`).

Ký hiệu cột "Nguồn": **TL** là tài liệu iSports nói rõ; **Code** là code hoặc phản hồi thật cho thấy; **Chưa rõ** là chưa xác nhận được.

## 1. Cách iSports tính lượt

| Điểm | Nội dung | Nguồn |
|---|---|---|
| Đơn vị tính | Mỗi request là 1 lượt, bất kể phản hồi chứa 1 trận hay hàng nghìn trận | Code (cách app đếm) |
| 200 lượt/ngày cho khóa dùng thử | Tài liệu bóng đá không ghi. Chỉ trang bóng rổ (id=18) ghi "200 calls per day for free trial". App dùng con số này theo thông báo lỗi iSports trả về khi hết lượt | Chưa rõ với bóng đá |
| Cấp lại lượt | 0h GMT (7h sáng giờ Việt Nam), theo cách app xử lý | Code |
| Request lỗi có bị tính lượt không | Tài liệu không nói. App đang coi là có | Chưa rõ |
| Khoảng cách gọi | Mỗi endpoint có một khoảng cách tối thiểu ("Calls: limited to N seconds/call") và một tần suất khuyến nghị ("Recommend Calls") | TL |

## 2. Từng endpoint theo tài liệu

### 2.1 `schedule` (id=21)

- **Tham số:** cần **một trong** `date`, `leagueId`, `matchId`, **không dùng chung** với nhau.
  - `date` (GMT+0): trả **mọi trận** trong ngày. Lấy lại được tối đa 1 tháng.
  - `leagueId`: các trận của một giải (mùa hiện tại). Có thêm `season`, `subLeagueId`, `stageId`.
  - `matchId`: **"one or more matches... Maximum 100 IDs per request"**, tối đa **100 trận một lượt**.
- **Khoảng cách:** 60 giây. **Khuyến nghị:** 12 giờ một lần.
- Có thêm `schedule/basic` (id=41), cùng tham số nhưng ít trường hơn, và `schedule/modify` (id=33), ghi lại các trận bị xóa hoặc đổi giờ trong 12 giờ qua (khuyến nghị 90 giây).

### 2.2 `livescores` (id=20)

- **Tham số:** không có.
- **Phạm vi:** **mọi trận trong ngày hiện tại (GMT)**: tỷ số, trạng thái, góc, thẻ.
- **Khoảng cách: 10 giây** (app đang dùng 3 giây, **sai**). **Khuyến nghị:** 1 phút.
- Có thêm `livescores/changes` (id=14): chỉ các trận vừa đổi trong 20 giây qua, khoảng cách 1 giây.

### 2.3 `stats` (id=16)

- **Tham số:** `date` (bỏ trống thì lấy hôm nay, lấy lại tối đa 1 tháng); `matchId` (một trận, **chỉ trận trong ngày hôm nay**).
- **Phạm vi khi gọi theo `date`:** mọi trận trong ngày.
- **Khoảng cách:** 10 giây. **Khuyến nghị:** 1 phút.

### 2.4 `odds/all` (id=71)

- **Tham số:**
  - `matchId`: **nhiều mã, ngăn bằng dấu phẩy, tối đa 100 trận một lượt.**
  - `companyId`: lọc nhà cái, nhiều mã ngăn bằng dấu phẩy (ví dụ `companyId=3,8`).
- **Phạm vi:** các trận sắp đá trong **14 ngày tới** (nếu có kèo) và trận đang đá. Tài liệu không nói rõ bỏ trống `matchId` sẽ trả gì.
- **Trả về:** `handicap` (chấp châu Á, mọi mốc; `handicapIndex` 1 là mốc chính), `europeOdds` (1X2), `overUnder`, `handicapHalf`, `overUnderHalf`.
- **Khoảng cách:** 10 giây. **Khuyến nghị:** 1 phút.
- **Quy ước dấu** (ghi ở trang `odds/main`, id=24, cùng định dạng): "Positive = home team gives goals... Negative = away team gives goals", tức dương là đội chủ chấp.

### 2.5 `odds/cornershandicap/prematch` và `odds/cornerstotal/prematch`

- **Không có trong tài liệu công khai** (đã quét id 1–92). Có thể endpoint thuộc gói riêng hoặc không được công bố.
- Gọi thử ngày 16/12: **không truyền `matchId`** thì trả kèo góc mọi trận có kèo (211 dòng, 128 trận, khoảng 26 KB) trong 1 lượt. Truyền nhiều mã ngăn bằng dấu phẩy cũng được chấp nhận.
- Định dạng thật: chấp góc `{ handicapCorners, home, away }`, tài xỉu góc `{ totalCorners, over, under }`.
- Quy ước dấu chấp góc: tài liệu không có. Đặc tả gốc ghi "iSports ghi số dương khi chủ nhà chấp, cả bàn và góc". So giá giữa các nhà cái trong phản hồi thật cũng khớp với quy ước này (Code).
- Trang duy nhất về phạt góc là `events/corner` (id=63): sự kiện phạt góc trực tiếp, **không phải kèo**.

### 2.6 `analysis`

- **Không có trong tài liệu công khai** (đã quét id 1–92). App đang gọi theo `matchId`, mỗi trận 1 lượt. Giới hạn thật **Chưa rõ**.

### 2.7 `standing/league` (id=43)

- **Tham số:** `leagueId` (một giải), `subLeagueId` (bỏ trống thì lấy nhóm đầu tiên).
- **Bỏ trống mọi tham số:** trả **mọi giải và cúp có bảng xếp hạng thay đổi trong 24 giờ qua**, tức 1 lượt cho tất cả.
- **Khoảng cách:** 3 giây. **Khuyến nghị:** 1 ngày.
- Cúp dùng `standing/cup` (id=45).

### 2.8 `lineups` (id=17)

- **Tham số:** `matchId` (một trận); `isPreview=true` (lấy đội hình mới nhất, dự kiến hoặc chính thức).
- **Bỏ trống `matchId`, có `isPreview=true`:** trả đội hình **mọi trận trong 24 giờ qua và 12 giờ tới**, tức 1 lượt cho tất cả.
- **Có `matchId`:** đội hình một trận, trong khoảng ±3 ngày.
- Với `isPreview=true`: lúc đầu là đội hình **dự kiến**, tự chuyển sang **chính thức** khi được công bố (thường khoảng 60 phút trước trận).
- **Khoảng cách:** 60 giây. **Khuyến nghị:** 90 giây.

### 2.9 `injury` (id=64)

- **Tham số:** tài liệu **không ghi tham số nào**, kể cả `matchId`.
- **Phạm vi:** chấn thương, treo giò của **mọi trận sắp đá, từ 8 giờ trước tới 3 ngày tới**, tức 1 lượt cho tất cả.
- **Khoảng cách: 60 giây** (app đang dùng 3 giây, **sai**). **Khuyến nghị:** 90 giây.
- App đang gọi `injury?matchId=...` cho từng trận, rồi lọc theo mã trận khi đọc. Nhiều khả năng iSports bỏ qua `matchId` và trả về toàn bộ, nghĩa là mỗi trận đang tốn 1 lượt cho cùng một dữ liệu.

## 3. Bảng tổng hợp theo phạm vi một lượt

| Phạm vi | Endpoint | Nguồn |
|---|---|---|
| **Mọi trận** | `schedule?date`, `livescores`, `stats?date`, `injury`, `lineups?isPreview=true` (không `matchId`), `standing/league` (không tham số) | TL |
| **Tối đa 100 trận** | `schedule?matchId=a,b,...`, `odds/all?matchId=a,b,...` | TL |
| **Mọi trận có kèo góc** | `odds/cornershandicap/prematch`, `odds/cornerstotal/prematch` (không `matchId`) | Gọi thử |
| **Một trận** | `analysis`, `lineups?matchId`, `stats?matchId` (chỉ hôm nay) | TL / Chưa rõ với `analysis` |
| **Một giải** | `standing/league?leagueId`, `schedule?leagueId` | TL |

## 4. Khoảng cách gọi: tài liệu và app

| Endpoint | Tài liệu (tối thiểu / khuyến nghị) | App đang dùng | Cache trong app |
|---|---|---|---|
| `schedule` | 60 giây / 12 giờ | 65 giây | 60 giây (theo ngày), 30 giây (theo mã) |
| `livescores` | 10 giây / 1 phút | 10 giây (đã sửa, trước là 3) | 50 giây |
| `stats` | 10 giây / 1 phút | 10 giây | 60 giây |
| `odds/all` | 10 giây / 1 phút | 10 giây | 60 giây |
| Kèo góc (2 endpoint) | Không có trong tài liệu | 10 giây | 60 giây |
| `analysis` | Không có trong tài liệu | 3 giây | 12 giờ |
| `standing/league` | 3 giây / 1 ngày | 3 giây | 12 giờ |
| `lineups` | 60 giây / 90 giây | 60 giây | 10 phút |
| `injury` | 60 giây / 90 giây | 60 giây (đã sửa, trước là 3) | 1 giờ, một bản chung cho mọi trận |

## 5. Cơ chế gom (từ 16/12/2026)

Mã nguồn: `src/backend/services/batch-refresh.ts`, hàm thuần ở `src/backend/calc/batch.ts`.

### 5.1 Chọn trận cho một request gom (tối đa 100)

1. Trận đang mở.
2. Trận của mình chưa xong, từ 3 giờ trước tới 7 ngày tới: ghim, có nhận định, có lịch hẹn.
3. Trận giải gắn sao sắp đá trong 12 giờ tới, sớm nhất trước.
4. Trận giải khác sắp đá trong 12 giờ tới, sớm nhất trước, cho đủ 100.

### 5.2 Từng loại dữ liệu

| Dữ liệu | Một lượt lấy | Lưu theo | Dùng lại bao lâu |
|---|---|---|---|
| Trạng thái, tỷ số | `schedule?matchId=` 100 trận | Bảng `matches` + dấu `fresh:match:<id>` | Theo giờ đá: >24 giờ 30 phút, 2–24 giờ 10 phút, <2 giờ hoặc đang đá 1 phút |
| Kèo bàn | `odds/all?matchId=` 100 trận, `companyId=8,47,3` | `odds:match:<id>` | Theo giờ đá như trên |
| Kèo góc | `odds/cornershandicap/prematch`, `odds/cornerstotal/prematch` **không truyền `matchId`**: mọi trận có kèo góc (khoảng 130 trận) | Cùng `odds:match:<id>` | Theo giờ đá như trên |
| Đội hình | `lineups?isPreview=true` không `matchId`: mọi trận 24 giờ qua tới 12 giờ tới | `lineup:match:<id>` + dấu `lineup:all` | 5 phút. Trận ngoài khoảng đó gọi riêng, giữ 3 giờ |
| Chấn thương | `injury`: mọi trận 3 ngày tới | Một khóa chung | 1 giờ |
| Phong độ, bảng xếp hạng | Như cũ (từng trận, từng giải) | Như cũ | 12 giờ |

Lịch sử kèo (bảng `odds_snapshots`) chỉ ghi cho trận đang mở, trận của mình, và trận giải gắn sao sắp đá trong 2 giờ nếu bật cài đặt "kèo góc cho giải gắn sao".

### 5.3 Khi mở trận

- Trạng thái lấy song song, không chặn trang. Đang bị giới hạn gọi thì dùng dữ liệu đã lưu.
- Kèo còn hạn thì không gọi. Hết hạn thì gom lại. Nếu lỗi hoặc đang bị giới hạn mà có bản cũ, hiện bản cũ.
- Nút "Làm mới" bỏ qua thời hạn và gom lại (vẫn theo khoảng cách gọi).

### 5.4 Đo thật (16/12, 2 trận cùng giờ đá)

| | Request iSports |
|---|---|
| Mở trận 1 | `schedule` ×100 (0,3 giây), `odds/all` ×100 (**3,9 giây**, 144 KB), 2 kèo góc (0,2 giây), cộng `analysis`, `standing`, `lineups`, `injury` nếu chưa có |
| Mở trận 2 ngay sau đó | Chỉ `analysis`, `standing/league` (và `lineups` gom một lần nếu chưa có dấu) |

`odds/all` với 100 trận chậm hơn hẳn các request khác. Nếu muốn mở trận đầu nhanh hơn, có thể giảm số trận gom khi mở trang.

## 6. Việc nền và trang khác

### 6.1 Việc nền

| Việc | Chu kỳ | Endpoint | Lượt |
|---|---|---|---|
| schedule | Phút 7 mỗi giờ; mỗi ngày GMT chỉ lấy 1 lần mỗi ngày Việt Nam | `schedule?date` | 9/ngày, dồn vào 0h–9h sáng |
| stats | 1h20 GMT mỗi ngày | `stats?date` (hôm qua, hôm kia) | 2/ngày |
| odds | Mỗi 30 phút, chỉ khi có trận ghim hoặc có nhận định đá trong 2 giờ tới | Một lần gom (mục 5) | **3 lượt mỗi lần chạy**, dù bao nhiêu trận |
| settle | Mỗi 15 phút | `schedule?matchId` (tối đa 100) | 1 lượt mỗi 100 trận; 0 nếu không có trận nào |
| analyze | Mỗi 5 phút | Đội hình gom (mục 5) | Tối đa 1 lượt mỗi 5 phút cho mọi trận hẹn |
| backfill | Mỗi 2 phút, chỉ khi bấm "Nạp bù" | `schedule?date` + `stats?date` | 2 lượt mỗi ngày nạp |

### 6.2 Trang khác

| Thao tác | Endpoint | Lượt |
|---|---|---|
| Trang Dự đoán, Hiệu quả, Theo dõi | `schedule?matchId` (≤ 100 trận của mình) | Tối đa 1 lượt mỗi phút |
| Trang Đang đá | `livescores` | 1 lượt mỗi 50 giây khi có người xem |
| Kiểm tra khóa ở Cài đặt | `schedule?date` | 1 |

## 7. Đã kiểm tra

- [x] `injury?matchId=` bị bỏ qua tham số: phản hồi đã lưu có 405 dòng của 77 trận (khoảng 52 KB).
- [x] Kèo góc không truyền `matchId`: 211 dòng của 128 trận trong một lượt (khoảng 26 KB). Truyền 2 mã thì được chấp nhận.
- [x] `odds/all` và `schedule` với 100 `matchId`: chạy được (đo ở mục 5.4).
- [ ] `odds/all` khi bỏ trống `matchId` trả về gì (không dùng tới).
- [ ] `analysis`: giới hạn khoảng cách gọi thật (không có trong tài liệu).
- [ ] Request lỗi (gọi quá dày, sai tham số) có bị tính lượt không.
