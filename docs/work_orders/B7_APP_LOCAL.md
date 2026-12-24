# B7 · Checklist giờ máy trong ứng dụng

Status: DISPATCH_READY
dispatchKind: INITIAL

24/12/2026 · R2. [Quy tắc và ca thử](../specs/B7_APP.md). Sau rà độc lập, kiểm tra trước giao và ghi nhận mã Git. Không mở cổng ra mạng, thiết bị, dữ liệu thật, sửa V1, nâng workspace, cài gói mới, kết nối nguồn ngoài, phát hành hoặc triển khai.

- W01–W06, phần 3 của bốn phần hoàn tất MVP. Chủ dự án yêu cầu tự nối các phần ngày 24/12/2026. Chặng 1 là phần tính, bảng, máy chủ và bài thử PostgreSQL. Chặng 2 là màn hình và bài thử Chrome. Mỗi chặng tối đa 240 phút, rà độc lập và ghi Git riêng, chặng 2 chỉ bắt đầu khi chặng 1 đạt. Người thực hiện sửa trong platform/b3, platform/b7, tests, scripts/app, .github/workflows và .gitignore. Phần platform/b7 chỉ thêm theo đặc tả. Không sửa chín tệp thử đang có trong tests/b7, backend, docs/specs/B2_*, scripts/cvf_gates, tệp lược đồ đã dùng và các tệp đã ghim mã băm trong phần Coverage.
- Người thực hiện trả kết quả kèm lệnh và số bài đạt, người rà độc lập kiểm lại, sửa rồi mới ghi Git. Tối đa hai lượt sửa rồi ghi nhận REVIEW_COST_ESCALATION_REQUIRED.
- Đẩy lên main sau khi rà đạt theo quyền ngày 12/12/2026.
- Dừng phần phụ thuộc khi sai quyền, thiếu điều kiện, đổi phạm vi hoặc hết 240 phút của chặng. Hoàn nguyên bằng cách bỏ commit, không sửa dữ liệu. Điều phối giữ README, docs, hồ sơ, trạng thái, danh mục và Git. Không đóng B6 hay sản phẩm.

## Gate-To-Role Closeability Contract

closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B7/app and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | orchestrator | PRE_DISPATCH | docs/work_orders, docs/reviews/B7/app and .cvf/workspace-activation.json | BOUNDED_PATH_FAMILIES | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| pre_implementation_autorun | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3, platform/b7, tests, scripts/app, .github/workflows and .gitignore | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| focused_checker_tests | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3, platform/b7, tests, scripts/app, .github/workflows and .gitignore | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity,pre_implementation_autorun |
| adif_integrity | IMPLEMENTATION | worker | IMPLEMENTATION | platform/b3, platform/b7, tests, scripts/app, .github/workflows and .gitignore | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| worker_return_fast | WORKER_RETURN | worker | WORKER_RETURN | platform/b3, platform/b7, tests, scripts/app, .github/workflows and .gitignore | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | docs/reviews/B7/app | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | reviewer | PRE_MATERIAL_COMMIT | docs/reviews/B7/app | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | POST_MATERIAL | docs/reviews/B7/app | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md material-SHA marker | EXACT_PATHS | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | reviewer | POST_MATERIAL_CLOSURE | docs/reviews/B7/app | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | continuity |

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
      "B6-C2",
      "B7-C1"
    ],
    "owner": "Local",
    "output": "W01-W06 internal Checklist, saved machine hours, manager reconciliation and meter replacement in the app on synthetic local data. No external source, import, device, HTTPS, network exposure, real data, release or deployment",
    "budgetMinutes": 240,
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
      "state": "VERIFIED",
      "gap": "",
      "owner": "Chủ ứng dụng",
      "destination": "Sau B3-C1 và CS1–CS3",
      "evidence": [
        {
          "path": "docs/reviews/B5/RESULT.md",
          "sha256": "20b8b2ccb0cd4d9275110dfd170e94abcab21e62c7765314a8928160cc0cd636"
        },
        {
          "path": "docs/reviews/B5/REVIEW.md",
          "sha256": "5c89623ef1a5fb0be4a0d5dc20cd391f4fd1a451aed2ad4e2e7ee74ed2781f88"
        },
        {
          "path": "tests/b5/run.py",
          "sha256": "7c700120f2fc4c5e1cdd9f049d97e4199450690cd01ebb317389200d7b89ed69"
        }
      ]
    },
    {
      "id": "B5-C2",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "S11-S13 verified locally 2026-12-24: .xlsx read, follow-up imports, employee approval. Live camera QR stays open.",
      "owner": "Nhóm tài sản",
      "destination": "Sau B4 và B5-C1",
      "evidence": [
        {
          "path": "docs/reviews/B5/catalog/RESULT.md",
          "sha256": "8f910e4e84e3515e291a9c266a07658c9e77b1206c748195d6d6bb4e09544673"
        },
        {
          "path": "docs/reviews/B5/import/RESULT.md",
          "sha256": "6f7c433580c8ca47a79a3f349ec013c324a977402630b6a74d42647cc738a134"
        },
        {
          "path": "docs/reviews/B5/life/RESULT.md",
          "sha256": "778f4d54b805d997fe5f42485fac9d8d7e91dbf525b4dca113d64cc405aea003"
        },
        {
          "path": "docs/reviews/B5/life/REVIEW.md",
          "sha256": "7cb0e113b343a5fee97c162fbb07c6c9913f15af04b54d91c6efe33a942b122c"
        }
      ]
    },
    {
      "id": "B6-C1",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "F01-F13, G01-G04, S01-S10, S14-S16, U01-U03 and V01-V04 verified locally. Separate device checks pending.",
      "owner": "Nhóm sửa chữa",
      "destination": "Sau B5. Dừng mở rộng khi chuỗi này chưa chạy ổn định",
      "evidence": [
        {
          "path": "docs/reviews/B6/RESULT.md",
          "sha256": "3a88c1c8db566fb97c6470667911b3f4858a33197e631a9bd8b551d146a259a2"
        },
        {
          "path": "docs/reviews/B6/REVIEW.md",
          "sha256": "bc71abf952022009fb7a63a0f2475851987d731bd72055165912bef587eab36b"
        },
        {
          "path": "tests/b5/flow_lab.py",
          "sha256": "9b241288dabf477bf91c019e9388a2b44c2b6759bf6b159fd56399892e92dd95"
        }
      ]
    },
    {
      "id": "B6-C2",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "J01-J18, G05-G08 and S07 and V04 figures verified locally. W05 link from Checklist to hour schedules pending. Physical cross-device verification remains open.",
      "owner": "Nhóm bảo trì",
      "destination": "Sau B6-C1 và B1 tương ứng",
      "evidence": []
    },
    {
      "id": "B6-C3",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "D01-D24, G01-G12, S08 and U01-U02 photo backup verified locally. Physical devices pending.",
      "owner": "Frontend và API",
      "destination": "Sau B6-C1, xác định giới hạn offline từng thao tác",
      "evidence": []
    },
    {
      "id": "B7-C1",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "N1-N5 verified in one sequential in-memory intake. W01-W06 pending: internal Checklist, saved hours, reconciliation and J12/K08 replacement event in the app. Source selection per vehicle, external import, K03, K04 and N1 stay open.",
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
    "trancheSummary": "W01-W06 pending.",
    "trancheEvidence": [],
    "product": "PENDING",
    "productSummary": "Checklist integration, reports and physical checks pending. Product remains open.",
    "acceptance": [],
    "owner": "Orchestrator"
  }
}
```
