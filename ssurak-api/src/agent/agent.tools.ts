import { OrderStatus, type AgentProposal, type Owner } from "@ssurak/db";
import {
  getActiveOrdersArgsSchema,
  getBusinessHoursArgsSchema,
  listClosuresArgsSchema,
  proposeChangesArgsSchema,
  searchMenusArgsSchema,
} from "@ssurak/schema";
import { zodResponsesFunction } from "openai/helpers/zod";
import type { FunctionTool } from "openai/resources/responses/responses";
import type { z } from "zod";
import {
  dayOfWeekOf,
  getBusinessDate,
  shiftBusinessDate,
} from "src/common/business-hours";
import { MENU_ORDER_BY } from "src/common/query/session-query.const";
import { PrismaService } from "src/prisma/prisma.service";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import { dayOfWeekLabel, formatMinute } from "src/utils/helper/format-minute";

export const SEARCH_LIMIT = 50;
export const MAX_OPERATIONS = 5;
export const MAX_PROPOSAL_MENUS = 50;
export const CLOSURE_HORIZON_DAYS = 90;
const CLOSURE_REASON_MAX = 100;
const ACTIVE_ORDER_STATUSES = [
  OrderStatus.PENDING,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
];

export const PROPOSE_TOOL = "propose_changes";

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

type ReadToolName = keyof typeof READ_TOOLS;

export const isReadTool = (name: string): name is ReadToolName =>
  Object.hasOwn(READ_TOOLS, name);

export const toolLabel = (name: string): string =>
  isReadTool(name)
    ? READ_TOOLS[name].label
    : name === PROPOSE_TOOL
      ? "변경안 검증 중"
      : "알 수 없는 도구";

export const AGENT_TOOLS: FunctionTool[] = [
  ...Object.entries(READ_TOOLS).map(([name, tool]) =>
    zodResponsesFunction({
      name,
      description: tool.description,
      parameters: tool.schema,
    })
  ),
  zodResponsesFunction({
    name: PROPOSE_TOOL,
    description:
      "메뉴 품절·판매 재개, 종일 임시 휴무 등록을 점주에게 제안한다. 저장하지 않으며 점주가 승인해야 적용된다. " +
      "변경 내용은 서버가 카드로 보여 주므로 답변 문장에 다시 쓰지 않는다.",
    parameters: proposeChangesArgsSchema,
  }),
];

export type ToolResult = { ok: boolean; summary: string; output: unknown };

export type ProposalResult =
  | { kind: "invalid"; errors: string[] }
  | { kind: "empty"; skipped: string[] }
  | { kind: "ok"; proposal: AgentProposal };

export type ToolboxStore = {
  id: bigint;
  publicId: string;
  timezone: string;
  businessDayCutoff: number;
};

/**
 * 한 번의 실행에 쓰는 도구 모음. 매장과 점주는 생성할 때 고정되며 모델 인자로 바꿀 수 없다.
 * `seenMenuIds`에 이번 실행의 search_menus 결과를 모아, 지어낸 id가 변경안에 들어오지 못하게 한다.
 */
export class AgentToolbox {
  private readonly seenMenuIds = new Set<string>();
  readonly today: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly businessHours: BusinessHoursService,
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
    const where = {
      deletedAt: null,
      category: {
        storeId: this.store.id,
        ...(args.categoryName && { name: { contains: args.categoryName } }),
      },
      ...(args.query && { name: { contains: args.query } }),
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

    for (const menu of menus) this.seenMenuIds.add(menu.publicId);

    return {
      ok: true,
      summary: total === 0 ? "일치하는 메뉴 없음" : `메뉴 ${total}개 확인`,
      output: {
        total,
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
    for (const date of [args.from, args.to]) {
      if (date !== null && !isDateKey(date)) {
        return invalid(`날짜 형식이 올바르지 않습니다: ${date}`);
      }
    }

    const closures = await this.businessHours.getClosures(
      this.client,
      this.store.publicId,
      { from: args.from ?? undefined, to: args.to ?? undefined }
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

  /**
   * propose_changes 인자를 검증하고 서버가 변경안을 계산한다.
   * 모델 실수(형식·지어낸 id·범위 밖 날짜)는 invalid로 돌려 모델이 고치게 하고,
   * 이미 원하는 상태인 항목은 오류가 아니라 skipped로 뺀다.
   */
  async propose(rawArgs: string): Promise<ProposalResult> {
    const parsed = parseArgs(proposeChangesArgsSchema, rawArgs);
    if (!parsed.ok)
      return { kind: "invalid", errors: [parsed.failure.summary] };
    const { operations } = parsed.data;

    const errors: string[] = [];
    if (operations.length < 1 || operations.length > MAX_OPERATIONS) {
      errors.push(`작업은 1~${MAX_OPERATIONS}개여야 합니다.`);
    }

    const menuTargets = new Map<string, boolean>();
    const closureTargets = new Map<string, string | null>();
    const lastDate = shiftBusinessDate(this.today, CLOSURE_HORIZON_DAYS);

    for (const operation of operations) {
      if (operation.type === "menu.set_availability") {
        if (operation.menuIds.length === 0) {
          errors.push("menuIds가 비어 있습니다.");
        }
        for (const menuId of operation.menuIds) {
          if (menuTargets.has(menuId)) {
            errors.push(`같은 메뉴가 두 번 들어 있습니다: ${menuId}`);
          } else if (!this.seenMenuIds.has(menuId)) {
            errors.push(
              `search_menus 결과에 없는 메뉴 id입니다: ${menuId}. 먼저 search_menus로 찾으세요.`
            );
          }
          menuTargets.set(menuId, operation.isAvailable);
        }
        continue;
      }

      const { date } = operation;
      const reason = operation.reason?.trim() || null;
      if (!isDateKey(date)) {
        errors.push(`날짜 형식이 올바르지 않습니다(YYYY-MM-DD): ${date}`);
      } else if (date < this.today || date > lastDate) {
        errors.push(
          `휴무 날짜는 ${this.today}부터 ${lastDate} 사이여야 합니다: ${date}`
        );
      } else if (closureTargets.has(date)) {
        errors.push(`같은 날짜가 두 번 들어 있습니다: ${date}`);
      }
      if (reason && reason.length > CLOSURE_REASON_MAX) {
        errors.push(`휴무 사유는 ${CLOSURE_REASON_MAX}자 이하여야 합니다.`);
      }
      closureTargets.set(date, reason);
    }

    if (menuTargets.size > MAX_PROPOSAL_MENUS) {
      errors.push(
        `메뉴는 한 번에 ${MAX_PROPOSAL_MENUS}개까지 바꿀 수 있습니다.`
      );
    }
    if (errors.length > 0) return { kind: "invalid", errors };

    const [menus, orderCounts, existingClosures] = await Promise.all([
      this.prisma.menu.findMany({
        where: {
          publicId: { in: [...menuTargets.keys()] },
          deletedAt: null,
          category: { storeId: this.store.id },
        },
        select: {
          publicId: true,
          name: true,
          isAvailable: true,
          category: { select: { name: true } },
        },
      }),
      this.activeOrderCounts([...menuTargets.keys()]),
      this.prisma.storeClosure.findMany({
        where: {
          storeId: this.store.id,
          date: { in: [...closureTargets.keys()] },
        },
        select: { date: true, openMinute: true, closeMinute: true },
      }),
    ]);

    if (menus.length !== menuTargets.size) {
      return {
        kind: "invalid",
        errors: [
          "그 사이 삭제된 메뉴가 있습니다. search_menus로 다시 찾으세요.",
        ],
      };
    }

    const skipped: string[] = [];
    const proposal: AgentProposal = { menus: [], closures: [], skipped };

    for (const menu of menus) {
      const to = menuTargets.get(menu.publicId) ?? menu.isAvailable;
      if (menu.isAvailable === to) {
        skipped.push(`${menu.name}: 이미 ${to ? "판매 중" : "품절"}`);
        continue;
      }
      proposal.menus.push({
        menuId: menu.publicId,
        name: menu.name,
        categoryName: menu.category.name,
        from: menu.isAvailable,
        to,
        activeOrderCount: orderCounts.get(menu.publicId)?.orderIds.size ?? 0,
      });
    }

    // 시간이 있는 행은 휴무가 아니라 특별 영업이다. 기존 일정 수정은 지원하지 않는다.
    const existing = new Map(
      existingClosures.map((closure) => [
        closure.date,
        closure.openMinute === null || closure.closeMinute === null,
      ])
    );
    for (const [date, reason] of closureTargets) {
      const fullDay = existing.get(date);
      if (fullDay !== undefined) {
        skipped.push(
          `${date}(${weekdayOf(date)}): ${fullDay ? "이미 휴무로 등록됨" : "특별 영업이 등록되어 있어 휴무로 바꿀 수 없음(영업시간 설정에서 수정)"}`
        );
        continue;
      }
      proposal.closures.push({ date, reason });
    }

    if (proposal.menus.length === 0 && proposal.closures.length === 0) {
      return { kind: "empty", skipped };
    }
    return { kind: "ok", proposal };
  }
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

/** "YYYY-MM-DD"이면서 달력에 실재하는 날짜 */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const weekdayOf = (dateKey: string): string =>
  dayOfWeekLabel(dayOfWeekOf(dateKey));
