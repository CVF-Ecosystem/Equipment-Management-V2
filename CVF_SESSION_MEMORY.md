# Project Session Memory

Memory class: POINTER_RECORD

This is the project continuity front door. It is CVF-governed project state,
not provider-specific memory and not a chat transcript.

## Current Truth

- Contract: cvf.downstreamContinuityContract@1.0.0
- Current mode: REVIEW
- Active phase: REVIEW
- Active handoff: CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md

Update these four lines together with `CVF_SESSION/ACTIVE_SESSION_STATE.json`,
the active handoff and `IMPLEMENTATION_STATUS.json`. The portable gate runner
reports any disagreement with a field-specific locator.

## Startup Order

1. Read `.cvf/manifest.json` and `.cvf/policy.json`.
2. Read `CVF_SESSION/ACTIVE_SESSION_STATE.json`.
3. Read the active handoff named by that state file.
4. Read `IMPLEMENTATION_STATUS.json` and `docs/INDEX.md`.
5. Read matching records from `docs/reviews/learnings/README.md` before similar work; the home indexes shared findings and parent feedback.
   Before dependent dispatch assess `.cvf/workspace-activation.json` against the
   pinned profile and project policy; run the installed pre-dispatch gate with the
   explicit action packet. Core-only policy does not inspect supplemental packs.
6. State current mode, active handoff, next allowed move, parked checkpoint,
   and active role before material work.

## Mandatory Continuity Rehydration

Repeat the startup order before material work at every new or resumed
chat/session, after context loss or compaction, at the start of every new
tranche or work order, and whenever responsibility or the active handoff
changes. Read current files again; do not rely on chat history,
provider-local memory, or a declaration from a previous session.

Record a fresh `CVF Agent Declaration` in the active handoff, never in a
message to the owner, before the first material action. At a
tranche transition, also record the acknowledgment in the active handoff
before BUILD. If continuity surfaces disagree, stop and report
`BLOCKED_CONTINUITY_DRIFT`.

Active state: `CVF_SESSION/ACTIVE_SESSION_STATE.json`

Initial active handoff: `CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md`

Provider-local files may assist execution but are not project source authority.

2026-12-12 · B2_LOCAL · [Kết quả kiểm tra](docs/reviews/B2/RESULT.md). Prepare independent local B7-C1 source-window and versioned form checks K03-K05 and K09, synthetic only. B6 P01-P04 require separate device and private network permission. No B7 integration. Workspace update PARKED_BY_OPERATOR. No camera, real data or deployment.

Khi cần chủ dự án chọn, ghi rõ **KHUYẾN NGHỊ** ngay trong phương án đề xuất, nêu lý do, lựa chọn thay thế và tác động. [Chính sách lưu](docs/specs/B2_DATA_DICTIONARY.md) và [hướng B3](docs/reviews/B2/READINESS.md) đã được chọn ngày 12/12/2026.

12/12/2026 · Chủ dự án cho phép tự commit và push lên main của V2 sau mỗi đợt đã rà soát đạt trong phạm vi được giao. Không tự phát hành hoặc triển khai. Quyết định này thay việc giữ commit ở các đợt trước, không mở rộng quyền thực hiện công việc.

12/12/2026 · Được tải gói chính thức, dùng npm và Docker sẵn có để chạy thử V2 trên máy này. Chỉ dữ liệu giả, chỉ truy cập tại máy. Không cài toàn hệ thống, không phát hành hoặc triển khai.

16/12/2026 · B7-C1 K03–K05, K09 theo docs/work_orders/B7_SOURCES_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · B7-C1 đã thử riêng K03–K05, K09. Xem docs/reviews/B7/sources/REVIEW.md. Tiếp theo chuẩn bị K07, K08. Chưa tích hợp.

16/12/2026 · B7-C1 K07, K08 theo docs/work_orders/B7_HANDOVER_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · B7-C1 đã thử riêng K07, K08. Xem docs/reviews/B7/handover/REVIEW.md. Tiếp theo chuẩn bị K06, K06b. Chưa tích hợp.

16/12/2026 · B7-C1 K06, K06b theo docs/work_orders/B7_PERIODS_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · B7-C1 đã thử riêng K06, K06b. Xem docs/reviews/B7/periods/REVIEW.md. Rà phần còn thiếu K01 và K02 trên bằng chứng đã có. Chưa tích hợp.

16/12/2026 · B7-C1 K01, K02 theo docs/work_orders/B7_CONFLICTS_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · B7-C1 đã thử riêng K01, K02. Xem docs/reviews/B7/conflicts/REVIEW.md. Tiếp theo đối chiếu giữa các phần thử K01–K09, chưa ghép ứng dụng.

16/12/2026 · Đã đối chiếu K01–K09 tại c5590a4. Xem docs/reviews/B7/CROSS_CHECK.md. Trước tiên chuẩn bị phạm vi riêng cho chỉ số kèm lượt. Hai việc còn lại là chuyển quyết định xung đột và xác nhận thay đồng hồ đến kỳ. Không ghép ứng dụng.

16/12/2026 · B7-C1 K03–K05, K07, K09 theo docs/work_orders/B7_LINK_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · Đã thử riêng chỉ số kèm lượt Checklist. Xem docs/reviews/B7/link/REVIEW.md. Tiếp theo chuẩn bị chuyển quyết định xung đột sang kỳ. Chưa ghép ứng dụng.

16/12/2026 · B7-C1 K01, K02, K06, K06b theo docs/work_orders/B7_RESOLUTION_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · Đã thử riêng chuyển quyết định xử lý xung đột sang kỳ. Xem docs/reviews/B7/resolution/REVIEW.md. Tiếp theo chuẩn bị mốc sau thay đồng hồ và đối chiếu lịch sử. Chưa ghép ứng dụng.

16/12/2026 · B7-C1 K08, K01, K06 theo docs/work_orders/B7_METER_LOCAL.md. Chỉ dữ liệu mẫu trong bộ nhớ. Giữ mở B6 và B7.

16/12/2026 · Đã thử riêng mốc sau thay đồng hồ trong kỳ. Xem docs/reviews/B7/meter/REVIEW.md. Tiếp theo đối chiếu lại K01–K09 trên mẫu. Chưa ghép ứng dụng.

16/12/2026 · Đã đối chiếu lại K01–K09 tại 263fd24. Xem docs/reviews/B7/RECHECK.md. Hai đầu nhận có thể trùng mã. Tiếp theo đặc tả và rà một đầu nhận, kiểm nguồn và gửi lại sau gián đoạn. Chưa ghép ứng dụng.

16/12/2026 · Đã rà thiết kế docs/specs/B7_INTAKE.md. Tiếp theo chuẩn bị và rà phạm vi thử N1–N5. Chưa thực hiện.

16/12/2026 · Phạm vi B7_INTAKE_LOCAL đã rà theo thiết kế 7e73e6d. Chỉ thử N1–N5 trên mẫu sau khi kiểm trước giao đạt và ghi Git. Chưa thực hiện, cần rà độc lập kết quả.

17/12/2026 · Đã rà N1–N5 trên mẫu, 95/95 ca mỗi múi giờ. Xem docs/reviews/B7/intake/RESULT.md. Tiếp theo đối chiếu bằng chứng theo tiêu chí B7-C1. Chưa tích hợp.

17/12/2026 · Đối chiếu B7-C1 tại 0fe4d7b trong docs/reviews/B7/LOCAL_COVERAGE.md. Còn thiếu đường đưa sự kiện thay đồng hồ đã xác minh vào kỳ khi số tăng. Tiếp theo đối chiếu J12 và K08, thiết kế và rà độc lập. Chưa ghép ứng dụng.

23/12/2026 · Đã đồng bộ phiên bản CVF cho V2 theo quyền chủ dự án. Kiểm tra workspace đạt 29/29. Tiếp theo đối chiếu J12 và K08 để thiết kế cách tiếp nhận thông tin thay đồng hồ.

23/12/2026 · Chủ dự án đồng ý ưu tiên luồng báo hỏng theo docs/work_orders/B6_USABLE_LOCAL.md, quản lý được đổi người làm kèm lý do, lịch bảo dưỡng chuyển theo xe và nơi mới xác nhận giờ. Tạm gác thiết kế J12/K08. Mở lại B5-C2.

23/12/2026 · Chủ dự án cho người báo xem tiếp phiếu và ảnh của chính mình khi xe không còn giao cho họ, chỉ xem. Theo docs/decisions/B6_REPORTER_VIEW.md, áp dụng ở chặng 2.

23/12/2026 · Chủ dự án giao đội phát triển tự hoàn tất dự án thành bản MVP, tự chuyển từ chặng 1 sang 2 và 3 khi từng chặng rà đạt, không chờ xác nhận. Điện thoại thật, mạng riêng, dữ liệu thật, triển khai và phát hành vẫn cần quyền riêng.

24/12/2026 · Chặng 1 S01–S07 đạt sau rà độc lập. Xem docs/reviews/B6/usable/STAGE1_RESULT.md. Tiếp theo chặng 2 S08–S13 theo docs/work_orders/B6_USABLE_LOCAL.md.

24/12/2026 · Tạm dừng vì chủ dự án tắt máy. Chặng 2 đã viết mã, chưa commit, chưa rà. usable_lab lỗi trong lượt chạy song song, chưa rõ nguyên nhân. Cách làm tiếp ở mục Checkpoint cuối tệp bàn giao.

24/12/2026 · Chặng 2 S08–S13 đạt sau rà độc lập, lỗi usable_lab do cách viết bài thử đã sửa. Xem docs/reviews/B6/usable/STAGE2_RESULT.md. Tiếp theo chặng 3 S14–S16.

24/12/2026 · Chặng 3 S14–S16 đạt sau rà độc lập. Ứng dụng chạy bằng node scripts/app/app.mjs. Xem docs/reviews/B6/usable/STAGE3_RESULT.md. Tiếp theo xem lượt chạy trên GitHub, rồi chủ dự án dùng thử.

24/12/2026 · Toàn bộ bài thử đạt trên GitHub tại f35c0c5. Chủ dự án dùng thử tại máy. Tiếp theo sao lưu và giới hạn đăng nhập theo nguồn gửi, P01–P04 chờ quyền.

24/12/2026 · Chủ dự án đồng ý làm sao lưu, khôi phục và giới hạn đăng nhập theo nguồn gửi theo docs/work_orders/B6_SAFEGUARD_LOCAL.md, sau đó thử điện thoại thật qua kết nối riêng với dữ liệu mẫu. Loại máy và cách nối chưa chốt.

24/12/2026 · Chủ dự án xếp thử điện thoại là phần tùy chọn, làm sau. Ưu tiên việc cần để hoàn tất MVP, chủ dự án tự thử khi MVP xong. P01–P04 vẫn mở.

24/12/2026 · U01–U03 đạt sau rà độc lập, xem docs/reviews/B6/safeguard/RESULT.md. Chủ dự án yêu cầu tự nối phần 2 rồi phần 3 khi phần trước đạt. Tiếp theo: chọn theo tên và trang tổng quan, Checklist giờ máy, báo cáo và Excel.

24/12/2026 · V01–V04 đạt sau rà độc lập, xem docs/reviews/B6/guide/RESULT.md. Tiếp theo: Checklist giờ máy trong ứng dụng, rồi báo cáo và Excel.

24/12/2026 · Điểm dừng khi chủ dự án tắt máy: chặng 1 của Checklist trong ứng dụng đã viết, chưa rà soát, chưa commit, có bản lưu tại refs/backup/b7-stage1-wip. Việc tiếp theo ở cuối handoff.

24/12/2026 · Chặng 1 của Checklist trong ứng dụng đạt sau rà độc lập, xem docs/reviews/B7/app/STAGE1_RESULT.md. Tiếp theo: chặng 2 làm màn hình, rồi báo cáo và Excel.

24/12/2026 · W01–W06 đạt cả máy chủ và màn hình sau rà độc lập, xem docs/reviews/B7/app/STAGE2_RESULT.md. Tiếp theo: báo cáo cơ bản và xuất Excel, rồi giao chủ dự án dùng thử.

25/12/2026 · X01–X06 báo cáo và xuất Excel đạt sau rà độc lập, xem docs/reviews/B8/RESULT.md. Đủ bốn phần của MVP. Tiếp theo: thử lại cả ứng dụng rồi giao chủ dự án dùng thử.
