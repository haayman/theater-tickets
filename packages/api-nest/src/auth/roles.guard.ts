import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  HttpException,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { IRole, User } from "../entities/User.js";

const ROLES = "roles";

/**
 * Vereist een ingelogde gebruiker, optioneel met een van de gegeven rollen.
 * Zelfde responses als de oude middleware/auth.ts: 401 en 403 als tekst.
 */
export function Auth(...roles: IRole[]) {
  return applyDecorators(SetMetadata(ROLES, roles), UseGuards(RolesGuard));
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.get<IRole[]>(ROLES, context.getHandler()) ?? [];
    const user = context.switchToHttp().getRequest<Request>().user;

    if (!user) {
      throw new HttpException("Authentication required", 401);
    }
    if (roles.length && !roles.includes(user.role)) {
      throw new HttpException("Access denied. Invalid role", 403);
    }
    return true;
  }
}

/** de ingelogde gebruiker (of undefined) */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User | undefined =>
    ctx.switchToHttp().getRequest<Request>().user,
);
