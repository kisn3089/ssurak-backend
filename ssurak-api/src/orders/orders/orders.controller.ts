import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  createOrderPayloadSchema,
  storeIdParamsSchema,
  updateOrderPayloadSchema,
  tableIdParamsSchema,
  orderIdParamsSchema,
} from "@ssurak/schema";
import {
  DocsOwnerOrderCreate,
  DocsOwnerOrderGetActiveSession,
  DocsOwnerOrderGetList,
  DocsOwnerOrderGetListByStore,
  DocsOwnerOrderGetBoard,
  DocsOwnerOrderGetUnique,
  DocsOwnerOrderUpdate,
} from "src/docs/ownerOrder.docs";
import { OrderStatus } from "@ssurak/db";
import type {
  Owner,
  ActiveSessionResponse,
  OrderBoardByStore,
  PublicOrderWithItem,
  SyncNotice,
} from "@ssurak/db";
import { Client } from "src/decorators/client.decorator";
import { OrdersService } from "./orders.service";
import { OrderEventsService } from "src/realtime/order-events.service";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import {
  CreateOrderPayloadDto,
  UpdateOrderPayloadDto,
} from "src/dto/request/order.dto";
import { OrderAccessGuard } from "src/utils/guards/order-access.guard";
import { TableAccessGuard } from "src/utils/guards/table-access.guard";
import { ORDER_STATUS_MESSAGE_MAP } from "./orders-status-notice-message.const";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { Authorize } from "src/decorators/auth.decorator";
import { OwnerOrderErrors } from "src/docs/ownerOrder.docs";

@ApiTags("Order")
@Controller()
@JwtAuth()
export class OrdersController {
  constructor(
    private readonly orderService: OrdersService,
    private readonly orderEvents: OrderEventsService
  ) {}

  /** 매장 주문 보드 조회 */
  // store의 모든 테이블 + 활성 세션의 full 주문을 한 번에 조회 (주문 보드 부트스트랩)
  @Get("stores/:storeId/board")
  @Authorize(StoreAccessGuard)
  @Validate({ params: storeIdParamsSchema })
  @DocsOwnerOrderGetBoard()
  async getOrderBoard(
    @Client() client: Owner,
    @Param("storeId") storeId: string
  ): Promise<OrderBoardByStore<"Wide">> {
    return await this.orderService.getOrderBoard(client, storeId);
  }

  /** 매장 전체 주문 목록 조회 */
  @Get("stores/:storeId/orders")
  @Authorize(StoreAccessGuard)
  @Validate({ params: storeIdParamsSchema })
  @DocsOwnerOrderGetListByStore()
  async listByStore(
    @Client() client: Owner,
    @Param("storeId") storeId: string
  ): Promise<PublicOrderWithItem<"Wide">[]> {
    return await this.orderService.getOrdersByStore(storeId, client.id);
  }

  /** 특정 주문 조회 (점주) */
  @Get(":orderId")
  @Authorize(OrderAccessGuard)
  @Validate({ params: orderIdParamsSchema })
  @DocsOwnerOrderGetUnique()
  @OwnerOrderErrors(404)
  async unique(
    @Client() client: Owner,
    @Param("orderId") orderId: string
  ): Promise<PublicOrderWithItem<"Wide">> {
    return await this.orderService.getOrderForOwner(orderId, client.id);
  }

  /** 주문 수정 (점주) */
  @Patch(":orderId")
  @Authorize(OrderAccessGuard)
  @Validate({
    params: orderIdParamsSchema,
    body: updateOrderPayloadSchema,
  })
  @DocsOwnerOrderUpdate()
  @OwnerOrderErrors(404)
  async partialUpdate(
    @Client() client: Owner,
    @Param("orderId") orderId: string,
    @Body() updatePayload: UpdateOrderPayloadDto,
    @Headers("socket-id") socketId?: string
  ): Promise<PublicOrderWithItem<"Wide">> {
    const { order, subscriber, meta } =
      await this.orderService.partialUpdateOrder(
        orderId,
        client.id,
        updatePayload
      );

    const notice: SyncNotice = {
      level: "info",
      message: ORDER_STATUS_MESSAGE_MAP[meta.orderStatus],
    };

    this.orderEvents.emitOrderUpdated({
      subscriber,
      payload: { notice },
      excludeSocketId: socketId,
    });
    return order;
  }

  /** 주문 취소 (점주) */
  @Delete(":orderId")
  @Authorize(OrderAccessGuard)
  @Validate({ params: orderIdParamsSchema })
  @OwnerOrderErrors(404)
  async cancel(
    @Client() client: Owner,
    @Param("orderId") orderId: string,
    @Headers("socket-id") socketId?: string
  ): Promise<PublicOrderWithItem<"Wide">> {
    const { order, subscriber } = await this.orderService.cancelOrder({
      kind: "owner",
      orderId,
      ownerId: client.id,
    });

    const notice: SyncNotice = {
      level: "error",
      message: ORDER_STATUS_MESSAGE_MAP[OrderStatus.CANCELLED],
    };

    this.orderEvents.emitOrderCancelled({
      subscriber,
      payload: { notice },
      excludeSocketId: socketId,
    });
    return order;
  }

  /** 테이블 활성 세션 조회 (점주) */
  @Get("tables/:tableId/active-session")
  @Authorize(TableAccessGuard)
  @Validate({ params: tableIdParamsSchema })
  @DocsOwnerOrderGetActiveSession()
  async getActiveSession(
    @Param("tableId") tableId: string
  ): Promise<ActiveSessionResponse<"Wide">> {
    return await this.orderService.getActiveSessionWithOrders(tableId);
  }

  /** 주문 생성 (점주) */
  @Post("tables/:tableId/orders")
  @Authorize(TableAccessGuard)
  @Validate({
    params: tableIdParamsSchema,
    body: createOrderPayloadSchema,
  })
  @DocsOwnerOrderCreate()
  async create(
    @Param("tableId") tableId: string,
    @Body() createPayload: CreateOrderPayloadDto,
    @Headers("socket-id") socketId?: string
  ): Promise<PublicOrderWithItem<"Wide">> {
    const { order, subscriber, meta } =
      await this.orderService.createOrderByOwner(
        { publicId: tableId },
        createPayload
      );

    const notice: SyncNotice = {
      level: "success",
      message: {
        owner: `${meta?.tableNumber} 테이블에서 새 주문이 들어왔습니다.`,
        customer: "매장에서 주문을 생성하였습니다.",
      },
    };

    this.orderEvents.emitOrderCreated({
      subscriber,
      payload: { notice },
      excludeSocketId: socketId,
    });
    return order;
  }

  /** 주문 목록 조회 (점주) */
  @Get("tables/:tableId/orders")
  @Authorize(TableAccessGuard)
  @Validate({ params: tableIdParamsSchema })
  @DocsOwnerOrderGetList()
  async listByTable(
    @Client() client: Owner,
    @Param("tableId") tableId: string
  ): Promise<PublicOrderWithItem<"Wide">[]> {
    return await this.orderService.getOrdersByTable(tableId, client.id);
  }
}
