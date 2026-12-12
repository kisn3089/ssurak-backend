import { Controller, Get, Param } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { storeIdAndSessionTokenSchema } from "@ssurak/schema";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { CartService } from "./carts.service";
import { SessionAuth } from "src/utils/guards/table-session-auth.guard";
import { DocsOwnerCartGet } from "src/docs/cart.docs";
import { Cart } from "@ssurak/db";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { CartErrors } from "src/docs/cart.docs";

@ApiTags("Owner Cart")
@Controller(":storeId/sessions/:sessionToken/carts")
@JwtAuth(StoreAccessGuard, SessionAuth)
export class CartOwnerController {
  constructor(private readonly cartService: CartService) {}

  /** 장바구니 조회 (점주) */
  @Get()
  @Validate({ params: storeIdAndSessionTokenSchema })
  @DocsOwnerCartGet()
  @CartErrors(404)
  async getCartByStore(
    @Param("storeId") storeId: string,
    @Param("sessionToken") sessionToken: string
  ): Promise<Cart> {
    return this.cartService.getCartByStore(storeId, sessionToken);
  }
}
