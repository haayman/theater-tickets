import "dotenv/config";
import config from "config";
import { bootstrap } from "@theater-tickets/api-nest";

const emailRoots = config.get<string[]>("email_roots");
console.log("\n📧 Email template directories:");
emailRoots.forEach((root, index) => console.log(`   ${index + 1}. ${root}`));

await bootstrap();
console.log("\n✓ Sempre Crescendo API gestart\n");
