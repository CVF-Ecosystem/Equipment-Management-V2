# B3-C1 · Dự thảo kiểm tra nền tảng nội bộ

Status: DRAFT
dispatchKind: INITIAL

[Thiết kế và ca P01–P07](../specs/B3_PLATFORM.md) · [Rà soát trước B3](../reviews/B2/READINESS.md)

Phạm vi hiện tại chỉ lập kế hoạch trong 30 phút. Chưa giao thực hiện. Không thuộc danh sách công việc đang chạy. Không kế thừa quyền hoặc kết luận độc lập từ B2.

## Trước khi giao

- Orchestrator phải có kết luận nghiệm thu B2-C1 và B2-C2 trước khi giao B3. Rà B0-C1/C2 và toàn bộ tiêu chí theo roadmap. Xử lý các dòng UNKNOWN, gồm quyền dùng thư viện và giới hạn phiên mẫu B5-C1, với đánh giá độc lập riêng.
- Nhóm nền tảng xác minh máy đích, quyền tải và chạy gói, nơi ghi dữ liệu, phiên bản, giấy phép và mã băm. Cần nguồn Git đã lưu và quyền tạo môi trường cô lập. Chủ dự án cho phép lưu và đẩy các đợt đã rà soát đạt lên main của V2. Chưa được tải gói, cài phần mềm, tạo tài khoản, kết nối dịch vụ hoặc chạy container theo bản này.
- Áp dụng CVF_PROJECT_DEVELOPMENT_APPLICATION_STANDARD, bản 2026-11-01 tại Core 0daaeb87f48f6599177a0a0b7b35ae61cf378623. Dùng công cụ nền tảng sẵn có sau kiểm kê. Kiểm tra trước giao, ghi xác nhận chuyển việc và đối chiếu lại mã băm khi thay đổi hồ sơ.

## Sau khi đủ điều kiện và được giao riêng

Nhóm nền tảng chỉ tạo mã, cấu hình mẫu và tệp khóa trong platform/b3, bài thử trong tests/b3. Dữ liệu tạm dưới platform/b3/.runtime phải được loại khỏi Git trước khi ghi. Không thay đổi mã B2, hồ sơ điều khiển, V1 hoặc Original. Chỉ dữ liệu giả và PNG tự tạo trên máy thử. Không lấy bí mật, không nhập thật, không mở mạng nội bộ, không triển khai.

Dự kiến một lượt thử tối đa 120 phút từ khi giao. Thực hiện P01–P07 theo thứ tự. Ghi từng lệnh, mã thoát, phiên bản, kết quả mong đợi và thực tế, sai lệch cùng bước chưa chạy. Nếu thiếu quyền, quá giờ, hỏng điều kiện đầu vào hoặc thử sai thì dừng phần phụ thuộc, giữ bằng chứng, báo Orchestrator. Không tự mở lượt mới hay xóa dữ liệu. Người rà soát độc lập tái hiện trên bản sạch và lưu kết quả ở docs/reviews/B3. Chỉ đánh giá B3-C1 sau khi đủ bảy ca. Việc ghi Git vẫn do người phụ trách riêng quyết định theo quyền được giao.

## Gate-To-Role Closeability Contract

closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B3 and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B3 and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| pre_implementation_autorun | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3 and tests/b3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| focused_checker_tests | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3 and tests/b3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity,pre_implementation_autorun |
| adif_integrity | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3 and tests/b3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| worker_return_fast | WORKER_RETURN | worker | WORKER_RETURN | platform/b3 and tests/b3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | docs/reviews/B3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | reviewer | PRE_MATERIAL_COMMIT | docs/reviews/B3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | POST_MATERIAL | docs/reviews/B3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | reviewer | POST_MATERIAL_CLOSURE | docs/reviews/B3 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | continuity |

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
  "phase": "PLAN",
  "action": {
    "kind": "PLAN",
    "selected": [
      "B3-C1"
    ],
    "owner": "Local",
    "output": "Draft design, prerequisites and P01-P07 acceptance plan only",
    "budgetMinutes": 30,
    "stop": "Stop on scope change, failed prerequisite, missing permission, dependent failure or budget expiry",
    "next": "Review draft and pending prerequisites before separate authorization"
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
      "state": "VERIFIED",
      "gap": "",
      "owner": "Nền tảng",
      "destination": "Rà soát lại trước nhập mã hoặc cấu hình",
      "evidence": [
        {
          "path": "docs/reviews/B3/PREFLIGHT.md",
          "sha256": "b5e35d5d39015c4e613e9e36693cbc819b3a011c65263519d0e2673d94b847c8"
        },
        {
          "path": "docs/reviews/B3/SOURCE_TREE.txt",
          "sha256": "5d92be08e8193c59ffaab3a4f35815826cf462e00ac28cc5ddaa045dc8228a4a"
        }
      ]
    },
    {
      "id": "B0-C2",
      "state": "UNKNOWN",
      "gap": "Đã kiểm kê tại c910d39. Còn phiên bản và quyền dùng từng gói B3, kể cả phụ thuộc.",
      "owner": "Chủ sản phẩm",
      "destination": "Kiểm tra trước mỗi lần nhận H1, H2, H3 hoặc thư viện",
      "evidence": [
        {
          "path": "docs/reviews/B3/COMPONENTS.md",
          "sha256": "cd4e48eed3f250443764b9a6c305eeb7e90cbffc19151ec27d8673a0334a7084"
        }
      ]
    },
    {
      "id": "B0-C3",
      "state": "VERIFIED",
      "gap": "",
      "owner": "Kiến trúc sư",
      "destination": "Sau B0-C1, độc lập tài sản cũ nếu tự tạo ví dụ",
      "evidence": [
        {
          "path": "docs/reviews/B0_B1_CHECK.md",
          "sha256": "f952981763f2d9460c6b101f93b3c43ac350cc60b793e9ca39e85fbca12101c1"
        },
        {
          "path": "docs/reviews/B4/BOUNDARIES.md",
          "sha256": "06641f57bae575349fa57e1e0abda9187f9a17ac140fecc69dfb7979f84e6892"
        }
      ]
    },
    {
      "id": "B1-C1",
      "state": "VERIFIED",
      "gap": "",
      "owner": "Phân tích nghiệp vụ",
      "destination": "Sau B0-C3. Đối chiếu H1 trước tuyên bố tương thích V1",
      "evidence": [
        {
          "path": "docs/reviews/B0_B1_CHECK.md",
          "sha256": "f952981763f2d9460c6b101f93b3c43ac350cc60b793e9ca39e85fbca12101c1"
        },
        {
          "path": "docs/reviews/B4/BOUNDARIES.md",
          "sha256": "06641f57bae575349fa57e1e0abda9187f9a17ac140fecc69dfb7979f84e6892"
        }
      ]
    },
    {
      "id": "B2-C1",
      "state": "VERIFIED",
      "gap": "",
      "owner": "Kiến trúc dữ liệu",
      "destination": "Đối chứng trên nền tảng B3 khi được giao",
      "evidence": [
        {
          "path": "docs/reviews/B2/READINESS.md",
          "sha256": "3764f492acba9ce7b1bca3926ad8888c18bd681136f2a5eb514fdd57639a9e86"
        },
        {
          "path": "docs/reviews/B2/RESULT.md",
          "sha256": "b78ad1db8e252cb8fc7b4ecb3a01d6371ed4c0bbdd1ddfee045c33337b5efc89"
        },
        {
          "path": "tests/test_b2.py",
          "sha256": "cc2d51fce1841f2d24873c2d38f043cc94fd2884a2e0343d653db2537304bf3f"
        }
      ]
    },
    {
      "id": "B2-C2",
      "state": "VERIFIED",
      "gap": "",
      "owner": "Backend",
      "destination": "Đối chứng trên nền tảng B3 khi được giao",
      "evidence": [
        {
          "path": "docs/specs/B2_OPENAPI.json",
          "sha256": "17133cdefe69ce77a3e82867439d4182286fdbe976b98e9af6269f7cd254494b"
        },
        {
          "path": "docs/reviews/B2/RESULT.md",
          "sha256": "b78ad1db8e252cb8fc7b4ecb3a01d6371ed4c0bbdd1ddfee045c33337b5efc89"
        },
        {
          "path": "tests/test_b2.py",
          "sha256": "cc2d51fce1841f2d24873c2d38f043cc94fd2884a2e0343d653db2537304bf3f"
        }
      ]
    },
    {
      "id": "B3-C1",
      "state": "NOT_STARTED",
      "gap": "Đã chọn React, NestJS, PostgreSQL. Chưa dựng máy sạch.",
      "owner": "Nền tảng",
      "destination": "Sau B2-C1/C2 và xác nhận quyền thử tại máy",
      "evidence": []
    },
    {
      "id": "B4-C1",
      "state": "VERIFIED",
      "gap": "",
      "owner": "UX",
      "destination": "Mẫu độc lập. Nối API sau B3.",
      "evidence": [
        {
          "path": "docs/specs/B4_PREVIEW.html",
          "sha256": "8032bc40ced8d99bdfba53159b56828dc0ed7d96ab0e767f53d3363c9516edf8"
        },
        {
          "path": "tests/b4/check_ui.py",
          "sha256": "ee60a6bec92d754fbf434c23e1674948e0048f9ef48b8fa87bdf511a6ed250a1"
        },
        {
          "path": "docs/reviews/B4/RESULT.md",
          "sha256": "0ca496d14d24c271f69716fbd4226b8ce07446110854c53979e340e17cff9a75"
        }
      ]
    },
    {
      "id": "B5-C1",
      "state": "UNKNOWN",
      "gap": "Cần chốt phương thức định danh, vai trò bổ sung và phân công tạm.",
      "owner": "Chủ ứng dụng",
      "destination": "Sau B3 và chốt chính sách",
      "evidence": [],
      "independence": {
        "reviewer": "Astra independent reviewer",
        "reason": "Isolated synthetic sessions only. Server-side role checks. No real identity, device or account integration.",
        "evidence": [
          {
            "path": "docs/reviews/B3/PREFLIGHT.md",
            "sha256": "b5e35d5d39015c4e613e9e36693cbc819b3a011c65263519d0e2673d94b847c8"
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
    "trancheSummary": "Dự thảo. Chưa giao B3.",
    "trancheEvidence": [],
    "product": "PENDING",
    "productSummary": "B2 đã thử trên mẫu. Chưa có kết quả B3.",
    "acceptance": [],
    "owner": "Orchestrator"
  }
}
```
