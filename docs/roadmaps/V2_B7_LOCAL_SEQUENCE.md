# Phụ lục lộ trình V2 · Thử độc lập Checklist tại máy

13/12/2026 · Bản 1.1 về thứ tự thử · Đọc cùng [lộ trình bản 1](V2_PRODUCT_MASTER_ROADMAP.md) và [tiến độ](../../CVF_SESSION/ROADMAP_PROGRESS.md).

Chủ dự án đồng ý cho tách thử nghiệm B7-C1 bằng dữ liệu tự tạo tại máy sau rà soát, không kết nối ngoài. Phụ lục này điều chỉnh thứ tự thử kể từ khi được rà độc lập và ghi Git. Bảng nghiệm thu V2-RELEASE, chủ sở hữu, các phụ thuộc tích hợp và các điều kiện hoàn thành sản phẩm giữ nguyên.

| Nội dung | Trước | Sau |
|---|---|---|
| B7-C1 · Nhóm tích hợp | Chờ B6 và đặc tả B1 trước khi xây dựng | Cho thử riêng phần độc lập với thiết bị sau khi kiểm tra B1 và H2. Bắt đầu bằng tính giờ từ dữ liệu mẫu. Các phần sau cần phạm vi và kiểm tra riêng. |
| B6-C1/C2/C3 | Chờ P01–P04 trên thiết bị riêng | Giữ mở cả ba. Chỉ thử điện thoại sau khi chốt thiết bị, mạng, thời gian, địa chỉ, HTTPS và thu hồi. |
| Nghiệm thu B7-C1 | Sau B6 và đặc tả B1, đối chiếu H2 khi nhận dữ liệu cũ | Giữ nguyên. Không dùng kết quả thử cục bộ để mở B7-C2, nghiệm thu, phát hành hay triển khai. |

**Căn cứ độc lập.** B1 đã có đáp án. Thành phần tính toán đầu tiên đọc dữ liệu được truyền vào bộ nhớ, không truy cập phiên, xe thật, nguồn ngoài, cơ sở dữ liệu, giao diện hay máy chủ thử B6. Không thay đổi ứng dụng B3–B6. Chưa xử lý quyền, nguồn hay nghiệp vụ duyệt thật. Dừng nếu cần thay các luật đã chốt, truy cập bên ngoài hoặc phụ thuộc vào đường dẫn V1. Chi phí tăng thêm là một lượt phát triển và rà tại máy, trần 150 phút cho lượt đầu, không cài thêm. Khi ghép phải kiểm lại luồng, quyền và giao dịch. Điều phối chịu trách nhiệm dừng, trả sửa hoặc tiếp tục. Hoàn nguyên bằng cách bỏ thành phần độc lập khỏi phạm vi dùng thử, không sửa dữ liệu.

**Giữ bằng chứng.** Tại ddbdaa0 tệp gốc có SHA-256 84cd9020a4abfa9743f9140551777d3f604210b0bb598cc50e0727e75bb8412d. Phần tiêu chí đã ghim 172a8d4010becdc02da8277763d1efd8ca5e6325cd89513b614f06ca01ebb5b5. Giữ nguyên tệp gốc để kiểm lại các đợt trước. Dùng phụ lục trong lệnh thử mới và ghi mã băm phụ lục riêng. Không thay H1–H3, T01–T06 hoặc V1.

## Kiểm tra bộ thử B6 tại ddbdaa0

Chạy nối tiếp ba lệnh trong [README](../../README.md) với Node 24.19.0, Docker 29.10.1 và PostgreSQL 16.14, Chrome tại 127.0.0.1. Dữ liệu tổng hợp, không kết nối thiết bị ngoài.

| Lượt | Kết quả | Còn thiếu |
|---|---|---|
| [device_lab.py](../../tests/b5/device_lab.py) · 6db2255efedf | G01–G04 đạt 7 lần mở. Một phiếu đóng, ảnh khớp và một nhật ký. | P01 cần thao tác và mất kết nối thật. |
| [linked_lab.py](../../tests/b5/linked_lab.py) · f0401d836fd7 | G05–G08 đạt 4 lần mở. Lịch đã gắn chuyển kỳ, đại tu giữ nguyên. | P03 cần hai máy và gửi lại sau mất phản hồi. |
| [conflict_lab.py](../../tests/b5/conflict_lab.py) · daabde0347a2 | G09–G12 đạt 7 lần mở. A-NV03 ghi “G10 Sửa dây”, một lần đóng, 45 phút và đối soát riêng. | P02 và P04 còn cần hai thiết bị. |

Bộ thử hiện chỉ sẵn sàng tại máy. Dịch vụ giới hạn địa chỉ nội bộ máy, bài thử tạo tệp điều khiển tạm trong thư mục web và tự dọn khi kết thúc. Không dùng trực tiếp thư mục thử cho điện thoại. Cần bản chạy tách khỏi mã điều khiển và tài khoản thử tự động, chỉ phục vụ tệp ứng dụng được phép. Chưa mở cổng hay cài chứng thư. Sau thử không còn hồ sơ Chrome tạm, tệp điều khiển ở web-dist hoặc container có tên chứa mã lượt. Nhật ký và dữ liệu mẫu còn trong platform/b3/.runtime. Xem [điều kiện P01–P04](../reviews/B6/LOCAL_COVERAGE.md).

## Đối chiếu tiêu chí trước khi giao

<details>
<summary>Bảng kiểm kế hoạch thử riêng</summary>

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
    "kind": "VERIFY",
    "selected": [
      "B7-C1"
    ],
    "owner": "Orchestrator",
    "output": "Rà phụ lục, kiểm chứng tính độc lập và giới hạn của B7-C1",
    "budgetMinutes": 30,
    "stop": "Dừng khi thiếu bằng chứng hoặc quá 30 phút",
    "next": "Independent review before local calculation trial",
    "sourceBoundary": "V2 ddbdaa0, B1, H2 draft.2 local copy, G01-G12 local evidence and approved B7-C1 design only",
    "question": "Có thể thử riêng phép tính giờ máy khi P01–P04 chờ thiết bị mà vẫn giữ điều kiện nghiệm thu không?"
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
      "state": "VERIFIED",
      "gap": "",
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
      "gap": "F01-F13 verified locally through 51e8199. G01-G04 local profiles reviewed at 2dc1b67. Separate device checks pending.",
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
      "gap": "J01-J18 local samples reviewed at ecb4480. G03-G04 journal verified at 2dc1b67. G05-G08 local linked schedule verified at 3fbbea8. Physical cross-device verification remains open.",
      "owner": "Nhóm bảo trì",
      "destination": "Sau B6-C1 và B1 tương ứng",
      "evidence": []
    },
    {
      "id": "B6-C3",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "G09-G12 reviewed at 111041f. D01-D24 reviewed through 7b678f7. G01-G04 reviewed at 2dc1b67. Physical devices pending.",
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
    "trancheSummary": "Local sequencing review pending.",
    "trancheEvidence": [],
    "product": "PENDING",
    "productSummary": "B6 physical checks and B7 integration pending. Product remains open.",
    "acceptance": [],
    "owner": "Orchestrator"
  }
}
```

</details>
