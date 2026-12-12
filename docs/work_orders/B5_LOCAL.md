# B5-C1 · Tài khoản và phân công xe tại máy

Status: DISPATCH_READY
dispatchKind: INITIAL

[Phạm vi](../decisions/B5_SCOPE.md) · [Chính sách và I01–I10](../specs/B5_IDENTITY.md) · [Phiên quản trị](../reviews/B5/SESSION_COMPATIBILITY.md) · [B3](../reviews/B3/linux/REVIEW.md)

12/12/2026 · Core 0daaeb87, chuẩn phát triển dự án 2026-11-01. Chỉ thử cục bộ, R2. Duy trì bộ thử B3 và hợp đồng B2 nguyên trạng. Dùng NestJS, PostgreSQL, React hiện hữu trong platform/b3, thêm chế độ B5 riêng. Bộ thử mới trong tests/b5. Không đổi phụ thuộc, dữ liệu gốc, V1, workflow hoặc kiểm tra chung. Không phát hành. Điều phối quản lý hồ sơ, README, danh mục, bằng chứng docs/reviews/B5, trạng thái, bàn giao và Git.

## Thực hiện và kiểm tra

- Chỉ bắt đầu sau rà soát độc lập, kiểm tra trước giao và ghi nhận mã Git. Nhóm API triển khai liên kết nhân viên, mật khẩu băm có muối, phiên riêng từng thiết bị, đăng xuất và thu hồi, nhật ký tối thiểu, giao xe có hạn và kiểm tra quyền mỗi yêu cầu. Không chấp nhận phiên cố định B3 khi dùng chế độ B5. Thử chuyển đổi trên dữ liệu giả có lịch sử, đối chiếu và chặn quay về khi có dữ liệu không tương thích.
- Nhóm web tách màn hình quản trị, quản lý giao xe và luồng nghiệp vụ, xóa dữ liệu hiển thị khi đổi người. Nhóm kiểm tra chạy I01–I10 và G01–G09, ma trận quyền CS2, hai phiên riêng biệt, các lần từ chối không ghi dở, 24 giờ và T05c. Kiểm tra trình duyệt, API, PostgreSQL, chạy lại P01–P07 và H2 Python. Ghi giới hạn từng lớp.
- Dừng phần phụ thuộc khi sai quyền, thiếu điều kiện, ngoài phạm vi hoặc hết 150 phút. Giữ sai lệch và bằng chứng. Rà độc lập trước khi lưu đợt đạt. Không kết luận B5-C2, B6 hay sẵn sàng vận hành.

## Gate-To-Role Closeability Contract

closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B5 and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B5 and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| pre_implementation_autorun | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3 and tests/b5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| focused_checker_tests | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3 and tests/b5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity,pre_implementation_autorun |
| adif_integrity | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3 and tests/b5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| worker_return_fast | WORKER_RETURN | worker | WORKER_RETURN | platform/b3 and tests/b5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | docs/reviews/B5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | reviewer | PRE_MATERIAL_COMMIT | docs/reviews/B5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | POST_MATERIAL | docs/reviews/B5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | reviewer | POST_MATERIAL_CLOSURE | docs/reviews/B5 | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | continuity |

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
      "B5-C1"
    ],
    "owner": "Local",
    "output": "Isolated B5 identity, scoped API, temporary assignments, web and I01-I10 evidence",
    "budgetMinutes": 150,
    "stop": "Stop on scope change, failed prerequisite, missing permission, dependent failure or budget expiry",
    "next": "Independent source and end-to-end review. Keep unverified device and deployment limits explicit."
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
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "B3 local-only components enumerated. Distribution and other assets remain separate.",
      "owner": "Chủ sản phẩm",
      "destination": "Kiểm tra trước mỗi lần nhận H1, H2, H3 hoặc thư viện",
      "evidence": [
        {
          "path": "docs/reviews/B3/PACKAGES.md",
          "sha256": "1deb6bc4e2ab05d33c264c4ac569228b964155d4f3d81b02487978b5e534bbd7"
        },
        {
          "path": "docs/reviews/B3/NPM_INVENTORY.json",
          "sha256": "b9ae1f7528821cef0a9a2911088b999d03f661e5c46b0fed31f0106548e01d7f"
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
      "state": "VERIFIED",
      "gap": "",
      "owner": "Nền tảng",
      "destination": "Sau B2-C1/C2 và xác nhận quyền thử tại máy",
      "evidence": [
        {
          "path": "docs/reviews/B3/linux/REVIEW.md",
          "sha256": "48449bb4ad9b63b1762965768496a75be20ce902acf0f0f100b108dd3e877281"
        },
        {
          "path": "docs/reviews/B3/linux/run-48984304565.json",
          "sha256": "f41a2720f15043ae5f1e5fbe0e133c70437e7a1eb3d9daea0b36b76ff5afc3f1"
        }
      ]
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
      "state": "NOT_STARTED",
      "gap": "CS1–CS3 approved, implementation and I01–I10 pending.",
      "owner": "Chủ ứng dụng",
      "destination": "Sau B3-C1 và CS1–CS3",
      "evidence": []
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
    "trancheSummary": "B5-C1 synthetic trial pending.",
    "trancheEvidence": [],
    "product": "PENDING",
    "productSummary": "B3-C1 verified on Linux. B5 identity, catalog and further milestones still open.",
    "acceptance": [],
    "owner": "Orchestrator"
  }
}
```
