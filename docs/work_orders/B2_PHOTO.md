# B2_PHOTO synthetic file verification

Status: DISPATCH_READY
dispatchKind: INITIAL

Separate local test authorized by owner 2026-12-12. B2-C1 and B2-C2.
[Design, specification and limits](../decisions/B2_PHOTO_SCOPE.md).
Python standard library only for synthetic PNG HTTP loopback and SQLite. No external calls,
real images, accounts, credentials, production service, migration, deployment or commits.
Use backend/*.py, tests/*.py, docs/specs/B2*, docs/specs/B1_B2_CONTRACT.md and docs/specs/check_examples.py.
Orchestrator owns continuity, catalog, decisions, work orders and review paths. Independent
reviewer assesses activation and return. B2_LOCAL remains unchanged. Preserve history.

## Gate-To-Role Closeability Contract

closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B2/photo and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B2/photo and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| pre_implementation_autorun | IMPLEMENTATION | worker | IMPLEMENTATION | backend, tests and docs/specs | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| focused_checker_tests | IMPLEMENTATION | worker | IMPLEMENTATION | backend, tests and docs/specs | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity,pre_implementation_autorun |
| adif_integrity | IMPLEMENTATION | worker | IMPLEMENTATION | backend, tests and docs/specs | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| worker_return_fast | WORKER_RETURN | worker | WORKER_RETURN | backend, tests and docs/specs | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | docs/reviews/B2 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | reviewer | PRE_MATERIAL_COMMIT | docs/reviews/B2 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | POST_MATERIAL | docs/reviews/B2 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | reviewer | POST_MATERIAL_CLOSURE | docs/reviews/B2 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | continuity |

## Coverage

```cvf-milestone-coverage-json
{
  "schemaVersion": "cvf.milestoneCoverage@1.0.0",
  "authority": {
    "path": "docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md",
    "heading": "## V2-RELEASE — Bảng tiêu chí nghiệm thu",
    "sha256": "172a8d4010becdc02da8277763d1efd8ca5e6325cd89513b614f06ca01ebb5b5"
  },
  "milestone": {
    "id": "V2-RELEASE",
    "consumer": "Người hiện trường, quản lý và đơn vị nhận cài đặt",
    "outcome": "V2 độc lập, dùng được, cài lại và chuyển đổi có đối soát",
    "checkpoint": {
      "trigger": "Khi có gói bàn giao hoặc hết trần kiểm tra",
      "owner": "Orchestrator",
      "decision": "Review bằng chứng, tiếp tục, sửa trong quyền hoặc giữ phần phụ thuộc"
    }
  },
  "phase": "DISPATCH",
  "action": {
    "kind": "IMPLEMENT",
    "selected": [
      "B2-C1",
      "B2-C2"
    ],
    "owner": "Local",
    "output": "Local generated PNG multipart, retry and SQLite restoration tests",
    "budgetMinutes": 60,
    "stop": "Stop on any nonlocal access, expired budget or admission failure",
    "next": "Independent review before B3, no deployment"
  },
  "rows": [
    {
      "id": "V2-P0",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Có README và bộ quy tắc. Chờ đối chiếu bản 1.",
      "owner": "Orchestrator",
      "destination": "Lượt PLAN-V2 tại máy",
      "evidence": []
    },
    {
      "id": "B0-C1",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Đã tạo kho riêng và README. Chưa có ứng dụng.",
      "owner": "Nền tảng",
      "destination": "Rà soát lại trước nhập mã hoặc cấu hình",
      "evidence": []
    },
    {
      "id": "B0-C2",
      "state": "UNKNOWN",
      "gap": "Tiền xác nhận tự viết mã cũ. Chưa kiểm kê từng tài sản.",
      "owner": "Chủ sản phẩm",
      "destination": "Kiểm tra trước mỗi lần nhận H1, H2, H3 hoặc thư viện",
      "evidence": [],
      "independence": {
        "reviewer": "Sol independent reviewer",
        "reason": "No inherited assets, real accounts or external dependencies in local synthetic checks.",
        "evidence": [
          {
            "path": "docs/reviews/B2/DESIGN.md",
            "sha256": "cfea0ad3ceac968b890b31d7afea98d7cef922429fcf899aafd39ea780159be0"
          }
        ]
      }
    },
    {
      "id": "B0-C3",
      "state": "NOT_STARTED",
      "gap": "Đã chốt kiến trúc tách ba lớp, công nghệ cụ thể đang đề xuất.",
      "owner": "Kiến trúc sư",
      "destination": "Sau B0-C1, độc lập tài sản cũ nếu tự tạo ví dụ",
      "evidence": []
    },
    {
      "id": "B1-C1",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Đã thử tại máy. Còn đối chiếu ảnh, thời hạn và phạm vi vận hành.",
      "owner": "Phân tích nghiệp vụ",
      "destination": "Sau B0-C3. Đối chiếu H1 trước tuyên bố tương thích V1",
      "evidence": []
    },
    {
      "id": "B2-C1",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Đã thử tại máy. Còn đối chiếu ảnh, thời hạn và phạm vi vận hành.",
      "owner": "Kiến trúc dữ liệu",
      "destination": "Sau B1 cho từng nhóm dữ liệu",
      "evidence": []
    },
    {
      "id": "B2-C2",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Đã thử tại máy. Còn đối chiếu ảnh, thời hạn và phạm vi vận hành.",
      "owner": "Backend",
      "destination": "Sau B0-C3 và luật B1 liên quan",
      "evidence": []
    },
    {
      "id": "B3-C1",
      "state": "NOT_STARTED",
      "gap": "Kho đang ở bước tài liệu.",
      "owner": "Nền tảng",
      "destination": "Sau B2-C1/C2. Chốt stack trước cài phụ thuộc",
      "evidence": []
    },
    {
      "id": "B4-C1",
      "state": "NOT_STARTED",
      "gap": "Ưu tiên thao tác tại hiện trường.",
      "owner": "UX",
      "destination": "Có thể dựng mẫu sau B0-C3, nối API sau B3",
      "evidence": []
    },
    {
      "id": "B5-C1",
      "state": "UNKNOWN",
      "gap": "Cần chốt phương thức định danh, vai trò bổ sung và phân công tạm.",
      "owner": "Chủ ứng dụng",
      "destination": "Sau B3 và chốt chính sách",
      "evidence": [],
      "independence": {
        "reviewer": "Sol independent reviewer",
        "reason": "No inherited assets, real accounts or external dependencies in local synthetic checks.",
        "evidence": [
          {
            "path": "docs/reviews/B2/DESIGN.md",
            "sha256": "cfea0ad3ceac968b890b31d7afea98d7cef922429fcf899aafd39ea780159be0"
          }
        ]
      }
    },
    {
      "id": "B5-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa có danh mục chạy được.",
      "owner": "Nhóm tài sản",
      "destination": "Sau B4 và B5-C1",
      "evidence": []
    },
    {
      "id": "B6-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có bản dùng thử.",
      "owner": "Nhóm sửa chữa",
      "destination": "Sau B5. Dừng mở rộng khi chuỗi này chưa chạy ổn định",
      "evidence": []
    },
    {
      "id": "B6-C2",
      "state": "NOT_STARTED",
      "gap": "Cần luật theo nhóm PT và phân hệ.",
      "owner": "Nhóm bảo trì",
      "destination": "Sau B6-C1 và B1 tương ứng",
      "evidence": []
    },
    {
      "id": "B6-C3",
      "state": "NOT_STARTED",
      "gap": "PWA và IndexedDB là lựa chọn cần thử.",
      "owner": "Frontend và API",
      "destination": "Sau B6-C1, xác định giới hạn offline từng thao tác",
      "evidence": []
    },
    {
      "id": "B7-C1",
      "state": "NOT_STARTED",
      "gap": "Nguồn Checklist bên ngoài chưa kết nối.",
      "owner": "Tích hợp",
      "destination": "Sau B6 và đặc tả B1, đối chiếu H2 khi nhập định dạng cũ",
      "evidence": []
    },
    {
      "id": "B7-C2",
      "state": "NOT_STARTED",
      "gap": "Cần xác định lịch và kênh được phép.",
      "owner": "Dịch vụ nền",
      "destination": "Sau B7-C1 và ma trận B5",
      "evidence": []
    },
    {
      "id": "B8-C1",
      "state": "NOT_STARTED",
      "gap": "Phải phân loại mọi báo cáo V1 trước tuyên bố tương đương.",
      "owner": "Nhóm báo cáo",
      "destination": "Sau B1, B6 và B7",
      "evidence": []
    },
    {
      "id": "B9-C1",
      "state": "NOT_STARTED",
      "gap": "Máy đích, tài nguyên tối thiểu và cách đóng gói cần quyết định.",
      "owner": "Phát hành",
      "destination": "Thử khung sau B3. Chốt gói sau B8",
      "evidence": []
    },
    {
      "id": "B9-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa chốt thời gian dừng và phục hồi cho đơn vị đầu tiên.",
      "owner": "Vận hành",
      "destination": "Sau B9-C1, chốt mục tiêu trước đánh giá",
      "evidence": []
    },
    {
      "id": "B10-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa nhận H3.",
      "owner": "Kỹ sư dữ liệu",
      "destination": "Sau B8, B9-C2 và bộ xuất H3 được phép",
      "evidence": []
    },
    {
      "id": "B10-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa có dữ liệu đối chứng.",
      "owner": "QA tích hợp",
      "destination": "Sau B10-C1, cơ chế đồng bộ và thẩm quyền nguồn được xác định",
      "evidence": []
    },
    {
      "id": "B11-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có ứng viên.",
      "owner": "QA độc lập",
      "destination": "Sau B10. Tách ý kiến người dùng khỏi QA nội bộ",
      "evidence": []
    },
    {
      "id": "B12-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có diễn tập.",
      "owner": "Chủ chuyển đổi",
      "destination": "Sau B11, trước mọi đề nghị chuyển thật",
      "evidence": []
    },
    {
      "id": "B12-C2",
      "state": "BLOCKED",
      "gap": "Chưa có quyết định chuyển thật.",
      "owner": "Chủ phát hành",
      "destination": "Sau B12-C1. Tác động vận hành giữ riêng",
      "evidence": []
    }
  ],
  "supportingWork": [],
  "conclusions": {
    "tranche": "PENDING",
    "trancheSummary": "Bản đầu vào để kiểm tra kế hoạch",
    "trancheEvidence": [],
    "product": "PENDING",
    "productSummary": "B2 synthetic trials only, no release.",
    "acceptance": [],
    "owner": "Orchestrator"
  }
}
```
