// 자동 생성 파일 — 직접 수정하지 말고 `pnpm docs:generate`로 다시 만든다. (scripts/swagger-metadata.ts)
export default async () => {
  const t = {
    ["./dto/response/store.dto.js"]:
      await import("./dto/response/store.dto.js"),
    ["./dto/response/businessHour.dto.js"]:
      await import("./dto/response/businessHour.dto.js"),
    ["./dto/response/menu.dto.js"]: await import("./dto/response/menu.dto.js"),
    ["./dto/response/session.dto.js"]:
      await import("./dto/response/session.dto.js"),
    ["./dto/response/table.dto.js"]:
      await import("./dto/response/table.dto.js"),
    ["./dto/response/category.dto.js"]:
      await import("./dto/response/category.dto.js"),
    ["./dto/response/menuOption.dto.js"]:
      await import("./dto/response/menuOption.dto.js"),
    ["./dto/response/menuDraft.dto.js"]:
      await import("./dto/response/menuDraft.dto.js"),
    ["./dto/response/access-token.dto.js"]:
      await import("./dto/response/access-token.dto.js"),
    ["./dto/response/admin.dto.js"]:
      await import("./dto/response/admin.dto.js"),
    ["./dto/response/owner.dto.js"]:
      await import("./dto/response/owner.dto.js"),
    ["./dto/response/agent.dto.js"]:
      await import("./dto/response/agent.dto.js"),
  };
  return {
    "@nestjs/swagger": {
      models: [],
      controllers: [
        [
          import("./app/app.controller.js"),
          {
            AppController: {
              healthCheck: {},
            },
          },
        ],
        [
          import("./stores/stores/stores.controller.js"),
          {
            StoresController: {
              create: {
                summary: "매장 생성",
                type: t["./dto/response/store.dto.js"].PublicStoreDto,
              },
              list: {
                summary: "매장 목록 조회",
                type: [t["./dto/response/store.dto.js"].PublicStoreDto],
              },
              unique: {
                summary: "특정 매장 조회",
                type: t["./dto/response/store.dto.js"].PublicStoreDto,
              },
              partialUpdate: {
                summary: "매장 수정",
                type: t["./dto/response/store.dto.js"].PublicStoreDto,
              },
              delete: { summary: "매장 삭제" },
            },
          },
        ],
        [
          import("./stores/business-hours/business-hours.controller.js"),
          {
            BusinessHoursController: {
              listHours: {
                type: [
                  t["./dto/response/businessHour.dto.js"].PublicBusinessHourDto,
                ],
              },
              replaceHours: {
                type: [
                  t["./dto/response/businessHour.dto.js"].PublicBusinessHourDto,
                ],
              },
              status: {
                type: t["./dto/response/businessHour.dto.js"].StoreOpenStateDto,
              },
              listClosures: {
                summary: "휴무일 목록 조회",
                type: [
                  t["./dto/response/businessHour.dto.js"].PublicClosureDto,
                ],
              },
              createClosure: {
                type: t["./dto/response/businessHour.dto.js"].PublicClosureDto,
              },
              partialUpdateClosure: {
                type: t["./dto/response/businessHour.dto.js"].PublicClosureDto,
              },
              deleteClosure: { summary: "휴무일 삭제" },
            },
          },
        ],
        [
          import("./stores/menu/menu.controller.js"),
          {
            MenuController: {
              create: {
                summary: "메뉴 생성",
                type: t["./dto/response/menu.dto.js"].PublicMenuDto,
              },
              bulkCreate: {
                type: [t["./dto/response/menu.dto.js"].PublicMenuDto],
              },
              list: { summary: "메뉴 목록 조회" },
              reorder: {
                type: [t["./dto/response/menu.dto.js"].PublicMenuDto],
              },
              deletedList: {
                type: [t["./dto/response/menu.dto.js"].PublicRestorableMenuDto],
              },
              unique: {
                summary: "특정 메뉴 조회",
                type: t["./dto/response/menu.dto.js"].PublicMenuDto,
              },
              partialUpdate: {
                summary: "메뉴 수정",
                type: t["./dto/response/menu.dto.js"].PublicMenuDto,
              },
              restore: { type: t["./dto/response/menu.dto.js"].PublicMenuDto },
              delete: { summary: "메뉴 삭제 (소프트 삭제)" },
            },
          },
        ],
        [
          import("./stores/table/table.controller.js"),
          {
            TableController: {
              create: { summary: "테이블 생성", type: Object },
              list: { summary: "테이블 목록 조회", type: [Object] },
              unique: { summary: "특정 테이블 조회", type: Object },
              partialUpdate: { summary: "테이블 정보 수정", type: Object },
              delete: { summary: "테이블 삭제" },
            },
          },
        ],
        [
          import("./stores/session/session.controller.js"),
          {
            SessionController: {
              list: {
                summary: "세션 목록 조회 (매장 소유자)",
                type: [
                  t["./dto/response/session.dto.js"].PublicSessionWithTableDto,
                ],
              },
              unique: {
                summary: "특정 세션 조회 (매장 소유자)",
                type: t["./dto/response/session.dto.js"]
                  .PublicSessionWithTableDto,
              },
              partialUpdate: {
                summary: "세션 수정 (만료 연장 등)",
                type: t["./dto/response/table.dto.js"].PublicTableSessionDto,
              },
            },
          },
        ],
        [
          import("./stores/session/customer-session.controller.js"),
          {
            CustomerSessionController: {
              findActivatedSessionOrCreate: {
                summary:
                  "활성화된 세션 조회 또는 생성 후 매장 페이지로 리다이렉트",
              },
              getAliveSession: {
                summary: "활성 세션 조회 (고객)",
                type: t["./dto/response/table.dto.js"].PublicTableSessionDto,
              },
              partialUpdateByCustomer: {
                summary: "세션 수정 (만료 연장 등)",
                type: t["./dto/response/table.dto.js"].PublicTableSessionDto,
              },
              getStoreContext: {
                summary: "세션의 매장 컨텍스트 조회",
                type: t["./dto/response/table.dto.js"].TableWithStoreContextDto,
              },
            },
          },
        ],
        [
          import("./storage/storage.controller.js"),
          {
            StorageController: {
              upload: { summary: "이미지 업로드", type: Object },
            },
          },
        ],
        [
          import("./stores/menu/category.controller.js"),
          {
            CategoryController: {
              create: {
                summary: "카테고리 생성",
                type: t["./dto/response/category.dto.js"].PublicCategoryDto,
              },
              list: {
                summary: "카테고리 목록 조회",
                type: [t["./dto/response/category.dto.js"].PublicCategoryDto],
              },
              reorder: {
                type: [t["./dto/response/category.dto.js"].PublicCategoryDto],
              },
              unique: {
                summary: "특정 카테고리 조회",
                type: t["./dto/response/category.dto.js"].PublicCategoryDto,
              },
              partialUpdate: {
                summary: "카테고리 수정",
                type: t["./dto/response/category.dto.js"].PublicCategoryDto,
              },
              delete: { summary: "카테고리 삭제" },
            },
          },
        ],
        [
          import("./stores/menu/menu-option.controller.js"),
          {
            MenuOptionController: {
              optionList: {
                type: [
                  t["./dto/response/menuOption.dto.js"].PublicMenuOptionDto,
                ],
              },
              createOption: {
                type: t["./dto/response/menuOption.dto.js"].PublicMenuOptionDto,
              },
              reorderOptions: {
                type: [
                  t["./dto/response/menuOption.dto.js"].PublicMenuOptionDto,
                ],
              },
              optionUnique: {
                type: t["./dto/response/menuOption.dto.js"].PublicMenuOptionDto,
              },
              updateOption: {
                type: t["./dto/response/menuOption.dto.js"].PublicMenuOptionDto,
              },
              deleteOption: {},
              choiceList: {
                type: [
                  t["./dto/response/menuOption.dto.js"].PublicOptionChoiceDto,
                ],
              },
              reorderChoices: {
                type: [
                  t["./dto/response/menuOption.dto.js"].PublicOptionChoiceDto,
                ],
              },
              createChoice: {
                summary: "옵션 선택지 추가",
                type: t["./dto/response/menuOption.dto.js"]
                  .PublicOptionChoiceDto,
              },
              choiceUnique: {
                summary: "옵션 선택지 단건 조회",
                type: t["./dto/response/menuOption.dto.js"]
                  .PublicOptionChoiceDto,
              },
              updateChoice: {
                type: t["./dto/response/menuOption.dto.js"]
                  .PublicOptionChoiceDto,
              },
              deleteChoice: {},
            },
          },
        ],
        [
          import("./stores/menu/menu-draft.controller.js"),
          {
            MenuDraftController: {
              create: {
                type: t["./dto/response/menuDraft.dto.js"].MenuDraftResponseDto,
              },
              list: {
                type: t["./dto/response/menuDraft.dto.js"]
                  .MenuDraftListResponseDto,
              },
              unique: {
                type: t["./dto/response/menuDraft.dto.js"].MenuDraftResponseDto,
              },
              updateItems: {
                type: t["./dto/response/menuDraft.dto.js"].MenuDraftResponseDto,
              },
            },
          },
        ],
        [
          import("./orders/order-item/orderItem.controller.js"),
          {
            OrderItemController: {
              create: { summary: "주문 항목 생성", type: Object },
              list: { summary: "주문 항목 목록 조회", type: [Object] },
              getUnique: { summary: "특정 주문 항목 조회", type: Object },
              partialUpdate: { summary: "주문 항목 수정", type: Object },
              delete: { summary: "주문 항목 삭제" },
            },
          },
        ],
        [
          import("./orders/orders/orders.controller.js"),
          {
            OrdersController: {
              getOrderBoard: { summary: "매장 주문 보드 조회", type: [Object] },
              listByStore: {
                summary: "매장 전체 주문 목록 조회",
                type: [Object],
              },
              unique: { summary: "특정 주문 조회 (점주)", type: Object },
              partialUpdate: { summary: "주문 수정 (점주)", type: Object },
              cancel: { summary: "주문 취소 (점주)", type: Object },
              getActiveSession: {
                summary: "테이블 활성 세션 조회 (점주)",
                type: Object,
              },
              create: { summary: "주문 생성 (점주)", type: Object },
              listByTable: { summary: "주문 목록 조회 (점주)", type: [Object] },
            },
          },
        ],
        [
          import("./orders/orders/customer-orders.controller.js"),
          {
            CustomerOrdersController: {
              create: { summary: "주문 생성", type: Object },
              list: { summary: "주문 목록 조회", type: [Object] },
              unique: { summary: "특정 주문 조회", type: Object },
              delete: { summary: "주문 취소", type: Object },
            },
          },
        ],
        [
          import("./auth/auth.controller.js"),
          {
            AuthController: {
              ownerSignIn: {
                summary: "로그인을 수행하여 토큰을 발급",
                type: t["./dto/response/access-token.dto.js"].AccessTokenDto,
              },
              adminSignIn: {
                summary: "로그인을 수행하여 토큰을 발급",
                type: t["./dto/response/access-token.dto.js"].AccessTokenDto,
              },
              createTokenByRefreshToken: {
                summary: "쿠키의 리프레시 토큰으로 액세스 토큰 재발급",
                type: t["./dto/response/access-token.dto.js"].AccessTokenDto,
              },
            },
          },
        ],
        [
          import("./identity/admin/admin.controller.js"),
          {
            AdminController: {
              create: {
                summary: "새 관리자 생성",
                type: t["./dto/response/admin.dto.js"].PublicAdminDto,
              },
              getList: {
                summary: "관리자 목록 조회",
                type: [t["./dto/response/admin.dto.js"].PublicAdminDto],
              },
              getUnique: {
                summary: "특정 관리자 조회",
                type: t["./dto/response/admin.dto.js"].PublicAdminDto,
              },
              partialUpdate: {
                summary: "관리자 정보 수정",
                type: t["./dto/response/admin.dto.js"].PublicAdminDto,
              },
              delete: { summary: "관리자 삭제" },
            },
          },
        ],
        [
          import("./identity/owner/owner.controller.js"),
          {
            OwnerController: {
              create: { type: t["./dto/response/owner.dto.js"].PublicOwnerDto },
              list: {
                summary: "매장 소유자 목록 조회",
                type: [t["./dto/response/owner.dto.js"].PublicOwnerDto],
              },
              unique: {
                summary: "특정 매장 소유자 조회",
                type: t["./dto/response/owner.dto.js"].PublicOwnerDto,
              },
              partialUpdate: {
                summary: "매장 소유자 정보 수정",
                type: t["./dto/response/owner.dto.js"].PublicOwnerDto,
              },
              delete: { summary: "매장 소유자 삭제" },
            },
          },
        ],
        [
          import("./identity/me/me.controller.js"),
          {
            MeController: {
              findMe: {
                summary: "현재 로그인한 사용자 정보 조회",
                type: Object,
              },
            },
          },
        ],
        [
          import("./carts/carts.controller.js"),
          {
            CartController: {
              getCartList: { summary: "장바구니 조회", type: Object },
              addItem: { summary: "장바구니 항목 추가", type: Object },
              updateItem: { summary: "장바구니 항목 수정", type: Object },
              removeItem: { summary: "장바구니 항목 삭제", type: Object },
              clearCart: { summary: "장바구니 전체 비우기" },
            },
          },
        ],
        [
          import("./carts/carts-owner.controller.js"),
          {
            CartOwnerController: {
              getCartByStore: { summary: "장바구니 조회 (점주)", type: Object },
            },
          },
        ],
        [
          import("./agent/agent.controller.js"),
          {
            AgentController: {
              messages: {
                summary:
                  "운영 도우미에게 메시지 보내기\n\n응답은 text/event-stream이다. `@Sse()`는 GET만 지원해 `@Res()`로 직접 쓴다.\nprepare의 예외(404·429·503)는 헤더를 보내기 전이라 일반 JSON 오류가 되고, 그 뒤의 오류는 error 이벤트다.",
              },
              apply: {
                summary:
                  "운영 도우미 변경안 적용\n\n본문이 없다. 서버에 저장된 변경안만 적용한다. 항목마다 기존 메뉴 수정·휴무 등록 API를 호출하므로 일부만 성공할 수 있다.\n이미 적용한 변경안은 저장된 결과를 돌려주며, 적용 중이거나 중단됐으면 `complete: false`다.",
                type: t["./dto/response/agent.dto.js"].AgentApplyResultDto,
              },
            },
          },
        ],
      ],
    },
  };
};
