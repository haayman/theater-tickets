import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { CurrentUserMiddleware } from "./current-user.middleware.js";
import { RolesGuard } from "./roles.guard.js";

@Module({
  controllers: [AuthController],
  providers: [RolesGuard],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CurrentUserMiddleware).forRoutes("*");
  }
}
