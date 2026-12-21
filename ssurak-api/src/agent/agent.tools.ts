import { HttpException } from "@nestjs/common";
import {
  OrderStatus,
  Prisma,
  type AgentProposal,
  type AgentProposalClosure,
  type AgentProposalMenu,
  type Owner,
  type PublicMenu,
} from "@ssurak/db";
import {
  closureRangeQuerySchema,
  createClosureArgsSchema,
  createClosurePayloadSchema,
  getActiveOrdersArgsSchema,
  getBusinessHoursArgsSchema,
  listClosuresArgsSchema,
  searchMenusArgsSchema,
  setMenuAvailabilityArgsSchema,
  storeIdAndMenuIdParamsSchema,
  updateMenuPayloadSchema,
} from "@ssurak/schema";
import { zodResponsesFunction } from "openai/helpers/zod";
import type { FunctionTool } from "openai/resources/responses/responses";
import type { z } from "zod";
import { dayOfWeekOf, getBusinessDate } from "src/common/business-hours";
import { exceptionContentsIs } from "src/common/constants/exceptionContents";
import { GlobalExceptionFilter } from "src/common/filters/exception.filter";
import { MENU_ORDER_BY } from "src/common/query/session-query.const";
import { PrismaService } from "src/prisma/prisma.service";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import { MenuService } from "src/stores/menu/menu.service";
import { parseWithSchema } from "src/utils/guards/zod-validation.guard";
import { dayOfWeekLabel, formatMinute } from "src/utils/helper/format-minute";

export const SEARCH_LIMIT = 50;
const ACTIVE_ORDER_STATUSES = [
  OrderStatus.PENDING,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
];

const READ_TOOLS = {
  search_menus: {
    schema: searchMenusArgsSchema,
    label: "메뉴를 찾는 중",
    description:
      "이 매장의 메뉴를 이름·카테고리·판매 여부로 찾는다. 변경안에 넣을 메뉴 id는 반드시 이 결과에서 가져온다.",
  },
  get_active_orders: {
    schema: getActiveOrdersArgsSchema,
    label: "진행 중 주문 확인 중",
    description:
      "접수·조리 중인 주문에 메뉴가 몇 건 들어 있는지 센다. 품절 전에 영향을 확인할 때 쓴다.",
  },
  list_closures: {
    schema: listClosuresArgsSchema,
    label: "휴무 일정 확인 중",
    description: "등록된 임시 휴무와 특별 영업일을 날짜순으로 본다.",
  },
  get_business_hours: {
    schema: getBusinessHoursArgsSchema,
    label: "영업시간 확인 중",
    description:
      "요일별 정기 영업시간과 지금 주문을 받는지, 오늘 영업일을 본다.",
  },
} as const;

const WRITE_TOOLS = {
  set_menu_availability: {
    schema: setMenuAvailabilityArgsSchema,
    label: "품절 변경안 작성 중",
    description:
      "메뉴를 품절하거나 판매 재개하도록 변경안에 담는다. 바로 저장하지 않으며 점주가 [적용]을 눌러야 반영된다. " +
      "같은 메뉴를 다시 호출하면 마지막 값으로 바뀐다.",
  },
  create_closure: {
    schema: createClosureArgsSchema,
    label: "휴무 변경안 작성 중",
    description:
      "종일 임시 휴무를 변경안에 담는다. 바로 저장하지 않으며 점주가 [적용]을 눌러야 반영된다.",
  },
} as const;

type ReadToolName = keyof typeof READ_TOOLS;
type WriteToolName = keyof typeof WRITE_TOOLS;

export const isReadTool = (name: string): name is ReadToolName =>
  Object.hasOwn(READ_TOOLS, name);
export const isWriteTool = (name: string): name is WriteToolName =>
  Object.hasOwn(WRITE_TOOLS, name);

export const toolLabel = (name: string): string =>
  isReadTool(name)
    ? READ_TOOLS[name].label
    : isWriteTool(name)
      ? WRITE_TOOLS[name].label
      : "알 수 없는 도구";

export const AGENT_TOOLS: FunctionTool[] = Object.entries({
  ...READ_TOOLS,
  ...WRITE_TOOLS,
}).map(([name, tool]) =>
  zodResponsesFunction({
    name,
    description: tool.description,
    parameters: tool.schema,
  })
);

export type ToolResult = { ok: boolean; summary: string; output: unknown };

export type ToolboxStore = {
  id: bigint;
  publicId: string;
  timezone: string;
  businessDayCutoff: number;
};

/**
 * 한 번의 실행에 쓰는 도구 모음. 매장과 점주는 생성할 때 고정되며 모델 인자로 바꿀 수 없다.
 * 쓰기 도구는 DB를 바꾸지 않고 변경안(menus·closures)에 담기만 한다. 대상 확인과 값 검증은
 * 콘솔이 쓰는 기존 API의 서비스·스키마로 하고, 실패하면 그 API의 오류 문장을 모델에 돌려준다.
 */
export class AgentToolbox {
  private readonly menus = new Map<string, AgentProposalMenu>();
  private readonly closures = new Map<string, AgentProposalClosure>();
  private readonly skipped = new Map<string, string>();
  /** 이번 실행에서 이미 한 메뉴 검색 조건. 빈 결과에 같은 검색을 되풀이하다 호출 한도에 걸리는 것을 막는다. */
  private readonly searched = new Set<string>();
  private readonly errors = new GlobalExceptionFilter();
  readonly today: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly businessHours: BusinessHoursService,
    private readonly menuService: MenuService,
    private readonly client: Owner,
    private readonly store: ToolboxStore,
    now: Date
  ) {
    this.today = getBusinessDate(now, store);
  }

  async run(name: ReadToolName, rawArgs: string): Promise<ToolResult> {
    switch (name) {
      case "search_menus": {
        const args = parseArgs(searchMenusArgsSchema, rawArgs);
        return args.ok ? this.searchMenus(args.data) : args.failure;
      }
      case "get_active_orders": {
        const args = parseArgs(getActiveOrdersArgsSchema, rawArgs);
        return args.ok ? this.activeOrders(args.data.menuIds) : args.failure;
      }
      case "list_closures": {
        const args = parseArgs(listClosuresArgsSchema, rawArgs);
        return args.ok ? this.listClosures(args.data) : args.failure;
      }
      case "get_business_hours":
        return this.businessHoursState();
      default:
        return name satisfies never;
    }
  }

  private async searchMenus(
    args: z.infer<typeof searchMenusArgsSchema>
  ): Promise<ToolResult> {
    const query = searchTerm(args.query);
    const categoryName = searchTerm(args.categoryName);
    const key = JSON.stringify([query, categoryName, args.isAvailable]);
    if (this.searched.has(key)) {
      return {
        ok: false,
        summary: "같은 검색 반복",
        output: {
          error:
            "같은 조건으로 이미 검색했고 결과는 그대로다. 다시 검색하지 말고 앞 결과로 답한다.",
        },
      };
    }
    this.searched.add(key);
    const where = {
      deletedAt: null,
      category: {
        storeId: this.store.id,
        ...(categoryName && { name: { contains: categoryName } }),
      },
      ...(query && { name: { contains: query } }),
      ...(args.isAvailable !== null && { isAvailable: args.isAvailable }),
    };

    const [total, menus] = await Promise.all([
      this.prisma.menu.count({ where }),
      this.prisma.menu.findMany({
        where,
        orderBy: [{ category: { sortOrder: "asc" } }, ...MENU_ORDER_BY],
        take: SEARCH_LIMIT,
        // 설명은 점주가 쓴 자유 문구라 넘기지 않는다(프롬프트 인젝션 경로)
        select: {
          publicId: true,
          name: true,
          isAvailable: true,
          category: { select: { name: true } },
        },
      }),
    ]);

    return {
      ok: true,
      summary: total === 0 ? "일치하는 메뉴 없음" : `메뉴 ${total}개 확인`,
      output: {
        total,
        ...(total === 0 && {
          note: "이 조건에 맞는 메뉴가 없다. 다른 이름이 확실하지 않으면 찾지 못했다고 답한다.",
        }),
        truncated: total > menus.length,
        menus: menus.map((menu) => ({
          id: menu.publicId,
          name: menu.name,
          category: menu.category.name,
          isAvailable: menu.isAvailable,
        })),
      },
    };
  }

  private async activeOrders(menuIds: string[] | null): Promise<ToolResult> {
    const counts = await this.activeOrderCounts(menuIds);
    const totalOrders = new Set(
      [...counts.values()].flatMap((entry) => [...entry.orderIds])
    ).size;

    return {
      ok: true,
      summary:
        totalOrders === 0
          ? "진행 중 주문 없음"
          : `진행 중 주문 ${totalOrders}건 확인`,
      output: [...counts.entries()].map(([menuId, entry]) => ({
        menuId,
        name: entry.name,
        orderCount: entry.orderIds.size,
        quantity: entry.quantity,
      })),
    };
  }

  /** 주문 메모·취소 사유는 고객이 쓴 문구라 읽지 않는다. 메뉴·수량만 센다. */
  private async activeOrderCounts(menuIds: string[] | null) {
    const items = await this.prisma.orderItem.findMany({
      where: {
        order: {
          storeId: this.store.id,
          status: { in: ACTIVE_ORDER_STATUSES },
        },
        ...(menuIds && { menu: { publicId: { in: menuIds } } }),
      },
      select: {
        orderId: true,
        quantity: true,
        menu: { select: { publicId: true, name: true } },
      },
    });

    const counts = new Map<
      string,
      { name: string; orderIds: Set<bigint>; quantity: number }
    >();
    for (const item of items) {
      const entry = counts.get(item.menu.publicId) ?? {
        name: item.menu.name,
        orderIds: new Set<bigint>(),
        quantity: 0,
      };
      entry.orderIds.add(item.orderId);
      entry.quantity += item.quantity;
      counts.set(item.menu.publicId, entry);
    }
    return counts;
  }

  private async listClosures(
    args: z.infer<typeof listClosuresArgsSchema>
  ): Promise<ToolResult> {
    // 휴무 목록 API(GET .../closures)의 query 스키마
    let range;
    try {
      range = parseWithSchema(
        closureRangeQuerySchema,
        { from: args.from ?? undefined, to: args.to ?? undefined },
        "ZOD_QUERY_FAILED"
      );
    } catch (error) {
      return invalid(this.describe(error, "GET", null));
    }

    const closures = await this.businessHours.getClosures(
      this.client,
      this.store.publicId,
      range
    );

    return {
      ok: true,
      summary:
        closures.length === 0
          ? "등록된 휴무 없음"
          : `휴무 ${closures.length}건 확인`,
      output: closures.map((closure) => ({
        date: closure.date,
        weekday: weekdayOf(closure.date),
        reason: closure.reason,
        hours:
          closure.openMinute === null || closure.closeMinute === null
            ? "종일 휴무"
            : `${formatMinute(closure.openMinute)}~${formatMinute(closure.closeMinute)} 특별 영업`,
      })),
    };
  }

  private async businessHoursState(): Promise<ToolResult> {
    const [hours, openState] = await Promise.all([
      this.businessHours.getBusinessHours(this.client, this.store.publicId),
      this.businessHours.getOpenState(this.client, this.store.publicId),
    ]);

    return {
      ok: true,
      summary: openState.isOpen ? "지금 영업 중" : "지금 영업하지 않음",
      output: {
        today: this.today,
        weekday: weekdayOf(this.today),
        isOpen: openState.isOpen,
        reason: openState.reason,
        hours:
          hours.length === 0
            ? "영업시간 미설정(항상 영업)"
            : hours.map((day) => ({
                day: dayOfWeekLabel(day.dayOfWeek),
                hours: day.isClosed
                  ? "정기 휴무"
                  : `${formatMinute(day.openMinute)}~${formatMinute(day.closeMinute)}`,
                breakTime:
                  day.breakStartMinute === null || day.breakEndMinute === null
                    ? null
                    : `${formatMinute(day.breakStartMinute)}~${formatMinute(day.breakEndMinute)}`,
              })),
      },
    };
  }

  async write(name: WriteToolName, rawArgs: string): Promise<ToolResult> {
    switch (name) {
      case "set_menu_availability": {
        const args = parseArgs(setMenuAvailabilityArgsSchema, rawArgs);
        return args.ok ? this.setMenuAvailability(args.data) : args.failure;
      }
      case "create_closure": {
        const args = parseArgs(createClosureArgsSchema, rawArgs);
        return args.ok ? this.createClosure(args.data) : args.failure;
      }
      default:
        return name satisfies never;
    }
  }

  /** 지금까지 담긴 변경안. 담긴 항목이 없으면 null */
  proposal(): AgentProposal | null {
    if (this.menus.size === 0 && this.closures.size === 0) return null;
    return {
      menus: [...this.menus.values()],
      closures: [...this.closures.values()],
      skipped: [...this.skipped.values()],
    };
  }

  private async setMenuAvailability({
    menuIds,
    isAvailable,
  }: z.infer<typeof setMenuAvailabilityArgsSchema>): Promise<ToolResult> {
    const ids = [...new Set(menuIds)];
    if (ids.length === 0) return invalid("menuIds가 비어 있습니다.");
    // 루프 한도와 같은 성격의 상한. 한 번의 도구 호출이 DB를 오래 붙잡지 않게 한다.
    if (ids.length > SEARCH_LIMIT) {
      return invalid(`한 번에 ${SEARCH_LIMIT}개까지 담을 수 있습니다.`);
    }

    const found: PublicMenu[] = [];
    const failed: string[] = [];
    for (const menuId of ids) {
      try {
        // 적용할 때와 같은 검증: 메뉴 수정 API(PATCH .../menus/:menuId)의 params·본문 스키마
        const params = parseWithSchema(
          storeIdAndMenuIdParamsSchema,
          { storeId: this.store.publicId, menuId },
          "ZOD_PARAMS_FAILED"
        );
        parseWithSchema(
          updateMenuPayloadSchema,
          { isAvailable },
          "ZOD_PAYLOAD_FAILED"
        );
        // 메뉴 조회 API(GET .../menus/:menuId)와 같은 범위: 이 점주의 이 매장 메뉴만
        found.push(
          await this.menuService.getMenuUnique(
            this.client,
            params.storeId,
            params.menuId
          )
        );
      } catch (error) {
        // 요청 오류(검증 실패·없는 메뉴)만 모델에 돌려준다. DB 장애 같은 내부 오류는 실행 실패로 올린다.
        if (!isRequestError(error)) throw error;
        failed.push(`${menuId}: ${this.describe(error, "GET", menuId)}`);
      }
    }

    const [orderCounts, categories] = await Promise.all([
      this.activeOrderCounts(found.map((menu) => menu.publicId)),
      this.prisma.category.findMany({
        where: { id: { in: [...new Set(found.map((m) => m.categoryId))] } },
        select: { id: true, name: true },
      }),
    ]);
    const categoryName = new Map(categories.map((c) => [c.id, c.name]));

    const added: string[] = [];
    for (const menu of found) {
      this.menus.delete(menu.publicId);
      this.skipped.delete(menu.publicId);
      if (menu.deletedAt !== null) {
        failed.push(`${menu.name}: 삭제된 메뉴입니다.`);
        continue;
      }
      if (menu.isAvailable === isAvailable) {
        this.skipped.set(
          menu.publicId,
          `${menu.name}: 이미 ${isAvailable ? "판매 중" : "품절"}`
        );
        continue;
      }
      this.menus.set(menu.publicId, {
        menuId: menu.publicId,
        name: menu.name,
        categoryName: categoryName.get(menu.categoryId) ?? "",
        from: menu.isAvailable,
        to: isAvailable,
        activeOrderCount: orderCounts.get(menu.publicId)?.orderIds.size ?? 0,
      });
      added.push(menu.name);
    }

    const skippedNow = [...this.skipped.values()];
    return {
      ok: failed.length === 0,
      summary:
        added.length > 0
          ? `${added.length}개 메뉴를 변경안에 담음`
          : failed.length > 0
            ? "메뉴를 찾지 못함"
            : "바꿀 메뉴 없음",
      output: {
        result: "저장하지 않았습니다. 점주가 [적용]을 눌러야 반영됩니다.",
        added,
        failed,
        skipped: skippedNow,
      },
    };
  }

  private async createClosure({
    date,
    reason,
  }: z.infer<typeof createClosureArgsSchema>): Promise<ToolResult> {
    // 휴무 등록 API(POST .../closures)의 본문 스키마. 적용할 때도 같은 검증을 다시 한다.
    let body;
    try {
      body = parseWithSchema(
        createClosurePayloadSchema,
        { date, reason },
        "ZOD_PAYLOAD_FAILED"
      );
    } catch (error) {
      return invalid(this.describe(error, "POST", null));
    }

    // 휴무 등록 API는 같은 날짜가 있으면 409로 거절한다. 적용 전에 알려 준다.
    const existing = await this.businessHours.getClosures(
      this.client,
      this.store.publicId,
      { from: body.date, to: body.date }
    );
    if (existing.length > 0) {
      const special =
        existing[0].openMinute !== null && existing[0].closeMinute !== null;
      const message = special
        ? "특별 영업이 등록되어 있어 휴무로 바꿀 수 없습니다(영업시간 설정에서 수정)."
        : exceptionContentsIs("CLOSURE_ALREADY_EXISTS").message;
      this.closures.delete(body.date);
      this.skipped.set(
        body.date,
        `${body.date}(${weekdayOf(body.date)}): ${message}`
      );
      return invalid(message);
    }

    this.closures.set(body.date, {
      date: body.date,
      reason: body.reason ?? null,
    });
    return {
      ok: true,
      summary: `${body.date} 휴무를 변경안에 담음`,
      output: {
        result: "저장하지 않았습니다. 점주가 [적용]을 눌러야 반영됩니다.",
        date: body.date,
        weekday: weekdayOf(body.date),
      },
    };
  }

  /** 기존 API가 던진 예외를 콘솔이 받는 문장으로 */
  private describe(
    error: unknown,
    method: string,
    menuId: string | null
  ): string {
    const path = menuId
      ? `/stores/${this.store.publicId}/menus/${menuId}`
      : `/stores/${this.store.publicId}/closures`;
    const { message } = this.errors.describe(error, path, method);
    return Array.isArray(message) ? message[0] : message;
  }
}

/** 콘솔이라면 4xx로 받았을 오류. 그 밖의 예외는 서버 장애로 본다. */
function isRequestError(error: unknown): boolean {
  if (error instanceof HttpException) return error.getStatus() < 500;
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

function parseArgs<S extends z.ZodTypeAny>(
  schema: S,
  rawArgs: string
): { ok: true; data: z.infer<S> } | { ok: false; failure: ToolResult } {
  let json: unknown;
  try {
    json = JSON.parse(rawArgs);
  } catch {
    return { ok: false, failure: invalid("도구 인자가 JSON이 아닙니다.") };
  }
  const result = schema.safeParse(json);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    failure: invalid(
      `도구 인자가 올바르지 않습니다: ${result.error.issues
        .map((issue) => `${issue.path.join(".") || "(전체)"} ${issue.message}`)
        .join(", ")}`
    ),
  };
}

const invalid = (message: string): ToolResult => ({
  ok: false,
  summary: message,
  output: { error: message },
});

export const weekdayOf = (dateKey: string): string =>
  dayOfWeekLabel(dayOfWeekOf(dateKey));

/**
 * 모델이 "전체"를 null 대신 ".*"·"."·""·"null" 같은 문자열로 채우는 일이 잦다.
 * 기호를 빼고 남는 글자가 없거나 "null"이면 조건을 뺀다. 메뉴 이름에는 "아메리카노(ICE)"처럼
 * 기호가 들어갈 수 있으므로, 검색어에서는 앞뒤에 붙은 와일드카드만 걷어 낸다.
 */
export function searchTerm(value: string | null): string | null {
  const letters = value?.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
  if (!value || !letters || letters === "null") return null;
  return value.replace(/^[\s.*%^]+|[\s.*%$]+$/g, "");
}
