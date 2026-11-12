import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { OrderItemService } from "./orderItem.service";
import {
  createOrderItemPayloadSchema,
  orderIdParamsSchema,
  orderItemIdParamsSchema,
  updateOrderItemPayloadSchema,
} from "@ssurak/schema";
import type { PublicOrderItem, SyncNotice } from "@ssurak/db";
import {
  DocsOrderItemCreate,
  DocsOrderItemGetList,
  DocsOrderItemGetUnique,
  DocsOrderItemUpdate,
} from "src/docs/orderItem.docs";
import {
  CreateOrderItemPayloadDto,
  UpdateOrderItemPayloadDto,
} from "src/dto/request/order-item.dto";
import { OrderAccessGuard } from "src/utils/guards/order-access.guard";
import { OrderItemAccessGuard } from "src/utils/guards/order-item-access.guard";
import { Client } from "src/decorators/client.decorator";
import type { Owner } from "@ssurak/db";
import { OrderEventsService } from "src/realtime/order-events.service";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { Authorize } from "src/decorators/auth.decorator";
import { OrderItemErrors } from "src/docs/orderItem.docs";

@ApiTags("Order Item")
@Controller()
@JwtAuth()
export class OrderItemController {
  constructor(
    private readonly orderItemService: OrderItemService,
    private readonly orderEvents: OrderEventsService
  ) {}

  /** 주문 항목 생성 */
  @Post(":orderId/order-items")
  @Authorize(OrderAccessGuard)
  @Validate({
    params: orderIdParamsSchema,
    body: createOrderItemPayloadSchema,
  })
  @DocsOrderItemCreate()
  async create(
    @Client() client: Owner,
    @Param("orderId") orderId: string,
    @Body() createOrderItemPayload: CreateOrderItemPayloadDto
  ): Promise<PublicOrderItem<"Wide">> {
    return await this.orderItemService.createOrderItem(
      orderId,
      client.id,
      createOrderItemPayload
    );
  }

  /** 주문 항목 목록 조회 */
  @Get(":orderId/order-items")
  @Authorize(OrderAccessGuard)
  @Validate({ params: orderIdParamsSchema })
  @DocsOrderItemGetList()
  async list(
    @Client() client: Owner,
    @Param("orderId") orderId: string
  ): Promise<PublicOrderItem<"Wide">[]> {
    return await this.orderItemService.getOrderItemsByOrder(orderId, client.id);
  }

  /** 특정 주문 항목 조회 */
  @Get("order-items/:orderItemId")
  @Authorize(OrderItemAccessGuard)
  @Validate({ params: orderItemIdParamsSchema })
  @DocsOrderItemGetUnique()
  @OrderItemErrors(404)
  async getUnique(
    @Client() client: Owner,
    @Param("orderItemId") orderItemId: string
  ): Promise<PublicOrderItem<"Wide">> {
    return await this.orderItemService.getOrderItemForOwner(
      orderItemId,
      client.id
    );
  }

  /** 주문 항목 수정 */
  @Patch("order-items/:orderItemId")
  @Authorize(OrderItemAccessGuard)
  @Validate({
    params: orderItemIdParamsSchema,
    body: updateOrderItemPayloadSchema,
  })
  @DocsOrderItemUpdate()
  @OrderItemErrors(404)
  async partialUpdate(
    @Client() client: Owner,
    @Param("orderItemId") orderItemId: string,
    @Body() updateOrderItemDto: UpdateOrderItemPayloadDto,
    @Headers("socket-id") socketId?: string
  ): Promise<PublicOrderItem<"Wide">> {
    const { orderItem, subscriber, meta } =
      await this.orderItemService.partialUpdateOrderItem(
        orderItemId,
        client.id,
        updateOrderItemDto
      );

    const notice: SyncNotice = {
      level: "info",
      message: {
        owner: `${meta.tableNumber} 테이블 ${orderItem.menuName} 수량을 ${orderItem.quantity}개로 변경했습니다.`,
        customer: `매장에서 ${orderItem.menuName} 수량을 ${orderItem.quantity}개로 변경했습니다.`,
      },
    };

    this.orderEvents.emitOrderItemUpdated({
      subscriber,
      payload: { notice },
      excludeSocketId: socketId,
    });

    return orderItem;
  }

  /** 주문 항목 삭제 */
  @Delete("order-items/:orderItemId")
  @Authorize(OrderItemAccessGuard)
  @Validate({ params: orderItemIdParamsSchema })
  @HttpCode(204)
  @OrderItemErrors(404)
  async delete(
    @Client() client: Owner,
    @Param("orderItemId") orderItemId: string,
    @Headers("socket-id") socketId?: string
  ): Promise<void> {
    const { subscriber, meta } = await this.orderItemService.deleteOrderItem(
      orderItemId,
      client.id
    );

    const emitOrderItem = { subscriber, excludeSocketId: socketId };

    if (meta.orderAutoCancelled) {
      const notice: SyncNotice = {
        level: "info",
        message: {
          owner: `${meta.tableNumber} 테이블 ${meta.menuName} 메뉴 제외로 주문이 자동 취소되었습니다.`,
          customer: `매장에서 ${meta.menuName} 메뉴 제외로 주문이 자동 취소되었습니다.`,
        },
      };
      this.orderEvents.emitOrderCancelled({
        ...emitOrderItem,
        payload: { notice },
      });
      return;
    }

    const notice: SyncNotice = {
      level: "info",
      message: {
        owner: `${meta.tableNumber} 테이블 ${meta.menuName} 메뉴가 주문에서 제외되었습니다.`,
        customer: `매장에서 ${meta.menuName} 메뉴를 주문에서 제외하였습니다.`,
      },
    };

    this.orderEvents.emitOrderItemRemoved({
      ...emitOrderItem,
      payload: { notice },
    });
  }
}
