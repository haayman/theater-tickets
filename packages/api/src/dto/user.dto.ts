import { Email, Optional, UserRole, RequiredText } from "./validators.js";
import type { IRole } from "../entities/User.js";

export class CreateUserDto {
  @RequiredText()
  username!: string;

  @RequiredText()
  name!: string;

  @Email()
  email!: string;

  @RequiredText()
  password!: string;

  @UserRole()
  role!: IRole;
}

/** alles optioneel; `role` mag alleen een admin wijzigen (zie UsersController) */
export class UpdateUserDto {
  @Optional()
  @RequiredText()
  username?: string;

  @Optional()
  @RequiredText()
  name?: string;

  @Optional()
  @Email()
  email?: string;

  @Optional()
  @RequiredText()
  password?: string;

  @Optional()
  @UserRole()
  role?: IRole;
}

export class ForgottenDto {
  @RequiredText()
  username!: string;
}
