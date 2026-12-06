import { IRole, User } from "../src/entities/User.js";
import { generatePassword } from "../src/helpers/password.js";

export default function (role: IRole = "admin") {
  try {
    let user = User.fromJson({
      username: "username",
      name: "name",
      password: generatePassword(),
      email: "email@test.com",
      role,
    });
    const authToken = user.getAuthToken();
    return `Bearer ${authToken}`;
  } catch (ex) {
    console.log(ex);
    throw ex;
  }
}
